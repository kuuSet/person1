(function(root){
  'use strict';

  // Three cells per placement step align every wall face with a grid edge.
  const scale=12, step=1/scale, radius=1.35, max=3.5;
  // Fixed color stops in density units, shared with the legend at every zoom.
  const palette=[
    [0,'#98deff'],[.38,'#219fff'],[.85,'#00d9ee'],[1.28,'#00e7b2'],
    [1.95,'#fff599'],[2.6,'#ffae52'],[max,'#ff604c']
  ];
  const colors=Object.freeze(palette.map(([,hex])=>hex));
  const gradient='linear-gradient(90deg,'+palette.map(([value,hex])=>hex+' '+100*value/max+'%').join(',')+')';
  const levels=[.12,.36,.7,1.02,1.38,1.78,2.25,2.85,3.25];
  const range=radius*scale, squared=range*range;

  // The same transfer function is used for every scene, zoom and instant.
  // A smooth alpha ramp lets low weights fade into the underlying floor.
  const stops=palette.map(([,s])=>s.slice(1).match(/../g).map(v=>parseInt(v,16)));
  const ramp=Array.from({length:1025},(_,i)=>{
    const value=max*i/1024;
    const k=palette.findIndex(([v],j)=>j>0&&v>=value)-1;
    const f=(value-palette[k][0])/(palette[k+1][0]-palette[k][0]);
    const rgb=stops[k].map((v,c)=>v+(stops[k+1][c]-v)*f);
    return new Uint8ClampedArray([...rgb,228*(1-Math.exp(-4.3*value))]);
  });

  // A half-metre tile is anchored to the floor. Composite only inside
  // the density field so the pattern cannot fill empty space or walls.
  function gridTexture(ctx,unit){
    const size=Math.max(60,Math.round(unit/2));
    const pitch=size/3;
    const tile=document.createElement('canvas');
    tile.width=tile.height=size;
    const g=tile.getContext('2d');
    g.fillStyle='#e4ffff73';
    for(let y=pitch/2;y<size;y+=pitch)for(let x=pitch/2;x<size;x+=pitch){
      g.beginPath();g.arc(x,y,1.3,0,Math.PI*2);g.fill();
    }
    g.fillRect(size/2-5,size/2-1,10,2);g.fillRect(size/2-1,size/2-5,2,10);
    const pattern=ctx.createPattern(tile,'repeat');
    pattern.setTransform(new DOMMatrix().scale(scale/2/size));
    return pattern;
  }

  // Intersect the open source-to-sample segment with each nearby closed
  // rectangle. Touching the source face alone is allowed, crossing a shared
  // corner between obstacles is not. All geometry below is in grid units.
  function occluded(rects,x,y,u,v){
    const dx=u-x,dy=v-y;
    for(let i=0;i<rects.length;i++){
      const {left,top,right,bottom}=rects[i];
      if((x<left&&u<left)||(x>right&&u>right)||(y<top&&v<top)||(y>bottom&&v>bottom))continue;
      const nearX=dx===0?-Infinity:((dx>0?left:right)-x)/dx;
      const farX=dx===0?Infinity:((dx>0?right:left)-x)/dx;
      const nearY=dy===0?-Infinity:((dy>0?top:bottom)-y)/dy;
      const farY=dy===0?Infinity:((dy>0?bottom:top)-y)/dy;
      const a=Math.max(nearX,nearY), b=Math.min(farX,farY);
      if(a<=b && b>0 && a<1)return true;
    }
    return false;
  }

  function create({width,height,items}){
    const cols=Math.round(width*scale), rows=Math.round(height*scale);
    const solid=new Uint8Array(cols*rows);
    const obstacles=[];
    const binsX=Math.floor(width)+1, binsY=Math.floor(height)+1;
    const nearby=Array.from({length:binsX*binsY},()=>[]);
    for(const item of items){
      if(item.type==='entry'||item.type==='exit')continue;
      const left=item.x*scale,top=item.y*scale;
      const right=(item.x+item.w)*scale,bottom=(item.y+item.h)*scale;
      const rect={left,top,right,bottom};
      obstacles.push(rect);
      for(let j=Math.round(top);j<Math.round(bottom);j++){
        solid.fill(1,j*cols+Math.round(left),j*cols+Math.round(right));
      }
      // Index rectangles by all 1 m tiles that could contain a source
      // within reach. This index is static, independent of the people.
      const x0=Math.max(0,Math.floor(item.x-radius)),x1=Math.min(binsX-1,Math.floor(item.x+item.w+radius));
      const y0=Math.max(0,Math.floor(item.y-radius)),y1=Math.min(binsY-1,Math.floor(item.y+item.h+radius));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)nearby[y*binsX+x].push(rect);
    }

    function add(grid,{x,y,count}){
      const candidates=nearby[Math.floor(y)*binsX+Math.floor(x)];
      x*=scale;
      y*=scale;
      const rects=candidates.filter(({left,top,right,bottom})=>{
        const dx=Math.max(0,left-x,x-right),dy=Math.max(0,top-y,y-bottom);
        return dx*dx+dy*dy<squared;
      });
      const top=Math.max(0,Math.ceil(y-range-.5)), bottom=Math.min(rows-1,Math.floor(y+range-.5));
      for(let j=top;j<=bottom;j++){
        const dy=j+.5-y, spanSquared=squared-dy*dy;
        const span=Math.sqrt(Math.max(0,spanSquared));
        const left=Math.max(0,Math.ceil(x-span-.5)),right=Math.min(cols-1,Math.floor(x+span-.5));
        for(let i=left;i<=right;i++){
          const index=j*cols+i;
          if(solid[index] || (rects.length && occluded(rects,x,y,i+.5,j+.5)))continue;
          const dx=i+.5-x;
          // Compact radial kernel with zero slope at the center and rim.
          const w=Math.max(0,(spanSquared-dx*dx)/squared);
          grid[index]+=count*w*w*w;
        }
      }
    }

    function compute(people){
      const grid=new Float32Array(cols*rows), sources=new Map();
      let included=0,overflow=0;
      for(const {status,x,y,overflow:unplaced} of people){
        if(status!=='walking' && status!=='waiting' && status!=='serving')continue;
        if(status==='waiting' && unplaced){overflow++;continue;}
        if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>width||y>height)continue;
        included++;
        // Exactly coincident customers share one kernel, never a rounded
        // position. Keep the actual sum even above the display maximum.
        const key=x+','+y;
        const prior=sources.get(key);
        if(prior)prior.count++;
        else sources.set(key,{x,y,count:1});
      }
      for(const source of sources.values())add(grid,source);
      return {included,overflow,grid,cols,rows,step,max,radius};
    }

    // Reuse drawing buffers only. The entire scalar field and its contour
    // geometry are recomputed from the supplied frame, including on rewind.
    let canvas,paint,image,clip,texture,textureUnit;
    function render(ctx,people,unit){
      const stats=compute(people);
      if(!stats.included)return stats;
      if(!canvas){
        canvas=document.createElement('canvas');
        canvas.width=cols;
        canvas.height=rows;
        paint=canvas.getContext('2d');
        image=paint.createImageData(cols,rows);
        clip=new Path2D();
        clip.rect(0,0,cols,rows);
        for(const {left,top,right,bottom} of obstacles)clip.rect(left,top,right-left,bottom-top);
      }
      image.data.fill(0);
      const {grid}=stats;
      for(let i=0;i<grid.length;i++){
        if(grid[i]>0)image.data.set(ramp[Math.min(1024,Math.round(grid[i]*1024/max))],4*i);
      }
      paint.putImageData(image,0,0);
      const paths=contours(grid,solid,cols,rows);
      ctx.save();
      try{
        const pixel=unit*step;
        ctx.scale(pixel,pixel);
        ctx.clip(clip,'evenodd');
        ctx.imageSmoothingEnabled=true;
        ctx.imageSmoothingQuality='low'; // Bilinear, without ringing across walls.
        ctx.drawImage(canvas,0,0);
        if(unit>=40){
          if(unit!==textureUnit){
            texture=gridTexture(ctx,unit);
            textureUnit=unit;
          }
          ctx.globalCompositeOperation='source-atop';
          ctx.fillStyle=texture;
          ctx.fillRect(0,0,cols,rows);
          ctx.globalCompositeOperation='source-over';
        }
        ctx.lineCap='round';
        ctx.lineWidth=Math.min(1.3,pixel*.4)/pixel;
        ctx.strokeStyle='rgba(1,111,197,.68)';
        ctx.stroke(paths.rim);
        ctx.lineWidth=Math.min(2.5,pixel*.56)/pixel;
        ctx.strokeStyle='rgba(1,88,128,.16)';
        ctx.stroke(paths.inner);
        ctx.lineWidth=Math.min(1.05,pixel*.35)/pixel;
        ctx.strokeStyle='rgba(243,255,255,.91)';
        ctx.stroke(paths.inner);
      }finally{
        ctx.restore();
      }
      return stats;
    }
    return {compute,render};
  }

  // Marching squares over cell centers. Linear interpolation keeps isolines
  // smooth as a person moves. Never use masked samples as artificial zeros.
  function contours(grid,solid,cols,rows){
    const rim=new Path2D(),inner=new Path2D();
    const xs=[],ys=[];
    for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
      const k=j*cols+i;
      const a=grid[k],b=grid[k+1],c=grid[k+cols+1],d=grid[k+cols];
      const high=Math.max(a,b,c,d);
      if(high<levels[0]||solid[k]||solid[k+1]||solid[k+cols]||solid[k+cols+1])continue;
      const low=Math.min(a,b,c,d),x=i+.5,y=j+.5;
      for(const t of levels){
        if(t>high)break;
        if(t<=low)continue;
        const path=t===levels[0]?rim:inner;
        let n=0;
        if((a<t)!==(b<t)){xs[n]=x+(t-a)/(b-a);ys[n++]=y;}
        if((b<t)!==(c<t)){xs[n]=x+1;ys[n++]=y+(t-b)/(c-b);}
        if((c<t)!==(d<t)){xs[n]=x+(t-d)/(c-d);ys[n++]=y+1;}
        if((d<t)!==(a<t)){xs[n]=x;ys[n++]=y+(t-a)/(d-a);}
        // For a saddle, connect across the dominant diagonal.
        const reverse=n===4 && (a-t)*(c-t)<(b-t)*(d-t);
        path.moveTo(xs[0],ys[0]);
        path.lineTo(xs[reverse?3:1],ys[reverse?3:1]);
        if(n===4){
          path.moveTo(xs[2],ys[2]);
          path.lineTo(xs[reverse?1:3],ys[reverse?1:3]);
        }
      }
    }
    return {rim,inner};
  }

  root.Density={create,radius,step,max,colors,gradient};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.Density;
})(globalThis);
