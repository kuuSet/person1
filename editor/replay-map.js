(function(root){
  'use strict';
  const $=s=>document.querySelector(s);
  const tau=2*Math.PI;
  // Keep the midrange distinct from the cyan/green density underneath.
  const ramp=['#145fff','#239bff','#8871ff','#ff8b59','#ff570d'];
  const clamp=(value,a,b)=>Math.max(a,Math.min(value,b));
  const number=id=>'V'+String(id).padStart(4,'0');
  function color(seconds,alpha=1){
    const t=clamp(seconds/30,0,4),i=Math.min(Math.floor(t),3);
    const channel=j=>{
      const v=index=>parseInt(ramp[index].slice(j,j+2),16);
      return Math.round(v(i)+(v(i+1)-v(i))*(t-i));
    };
    return 'rgba('+[1,3,5].map(channel).join(',')+','+alpha+')';
  }
  function disc(ctx,x,y,r,fill,edge,size=1.5){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(edge){ctx.lineWidth=size;ctx.strokeStyle=edge;ctx.stroke();}
  }
  function pill(ctx,x,y,label,fill,ink,border,size=12,max=144,corner=12){
    ctx.font=`600 ${size}px Inter,"Microsoft YaHei",sans-serif`;
    const w=Math.min(max,ctx.measureText(label).width+size*1.55),h=size+10;
    const limit=ctx.canvas.width/ctx.getTransform().a;
    const cx=clamp(x,w/2+1,limit-w/2-1);
    const cy=clamp(y,h/2+1,ctx.canvas.height/ctx.getTransform().d-h/2-1);
    ctx.fillStyle=fill;
    ctx.beginPath();ctx.roundRect(cx-w/2,cy-h/2,w,h,Math.min(corner,h*.48));
    ctx.fill();
    if(border){ctx.lineWidth=1;ctx.strokeStyle=border;ctx.stroke();}
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(label,cx,cy+.5,w-size);
    return {x:cx,y:cy,w,h};
  }
  function routeLines(ctx,paths,unit){
    ctx.save();
    ctx.lineCap='round';ctx.lineJoin='round';
    const width=clamp(unit*.041,1.6,3);
    for(const path of Object.values(paths)){
      let span=0,pos;
      ctx.beginPath();
      for(let j=0;j<path.points.length;j++){
        const p=path.points[j],a=path.points[j-1];
        if(j===0){ctx.moveTo(p.x*unit,p.y*unit);continue;}
        ctx.lineTo(p.x*unit,p.y*unit);
        const dx=p.x-a.x,dy=p.y-a.y;
        const len=Math.hypot(dx,dy);
        if(len>span){
          span=len;pos={x:(a.x+.64*dx)*unit,y:(a.y+.64*dy)*unit,angle:Math.atan2(dy,dx)};
        }
      }
      ctx.lineWidth=width+2;
      ctx.strokeStyle='rgba(255,255,255,.78)';ctx.stroke();
      ctx.lineWidth=width;
      ctx.strokeStyle='#168d85';ctx.setLineDash([width*2.3,width*2.1]);ctx.stroke();
      ctx.setLineDash([]);
      if(!pos)continue;
      ctx.save();
      ctx.translate(pos.x,pos.y);ctx.rotate(pos.angle);
      const arrow=Math.min(span*unit*.2,Math.min(11,width*4.2));
      ctx.beginPath();ctx.moveTo(-arrow,-arrow*.68);ctx.lineTo(0,0);ctx.lineTo(-arrow,arrow*.68);
      ctx.strokeStyle='#fff';ctx.lineWidth=width+3;ctx.stroke();
      ctx.strokeStyle='#007e75';ctx.lineWidth=width+1;ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  function stationNames(ctx,d,unit){
    const labels=[];
    const size=clamp(unit*.2,11,15);
    for(const o of d.items.filter(Plan.isNode)){
      const cx=(o.x+o.w/2)*unit,cy=(o.y+o.h/2)*unit;
      const door=Plan.isDoor(o),text=o.name.length>10?o.name.slice(0,9)+'…':o.name;
      let x=cx,y=cy;
      if(door){
        // Put the label beside the opening, leaving the door/anchor visible.
        if(o.angle%180)y-=o.h*unit/2+17;
        else x+=cx>d.width*unit/2?-o.w*unit/2-35:o.w*unit/2+35;
      }else{
        const offset=o.angle%180?o.w:o.h;
        const shift=Math.max(0,offset*unit*.5-size*.85);
        const angle=o.angle*Math.PI/180;
        x+=Math.sin(angle)*shift;
        y-=Math.cos(angle)*shift;
      }
      labels.push(pill(ctx,x,y,text,'#ffffffef','#056960','#b1dad3',size,Math.max(63,Math.min(165,o.w*unit-2))));
    }
    return labels;
  }
  // Prefer a clear spot beside the visitor over covering the next person in line.
  function marker(ctx,p,unit,width,height,hits,labels,human){
    const x=p.x*unit,y=p.y*unit,r=Math.max(unit*.27,8);
    const text=number(p.id);
    ctx.font='600 12px Inter,"Microsoft YaHei",sans-serif';
    const w=ctx.measureText(text).width/2+10,h=11;
    const spots=[[0,-1],[1,0],[-1,0],[0,1]].map(([dx,dy])=>{
      const tx=x+dx*(r+w+15),ty=y+dy*(r+h+15);
      let cost=(tx<w||tx>width-w||ty<h||ty>height-h)?50:0;
      for(const a of hits){
        if(Math.abs(tx-a.x)<w+(a.radius||a.w/2)&&Math.abs(ty-a.y)<h+(a.radius||a.h/2))cost+=5;
      }
      for(const a of labels){
        if(Math.abs(tx-a.x)<w+a.w/2&&Math.abs(ty-a.y)<h+a.h/2)cost++;
      }
      return {tx,ty,dx,dy,cost};
    });
    const {tx,ty,dx,dy}=spots.sort((a,b)=>a.cost-b.cost)[0];
    const tag=human?pill(ctx,tx,ty,text,'#173849','white','#fff'):
      pill(ctx,tx,ty,text,'#092439','#edffff','#5ef4ff',12,144,5);
    const ax=tag.x-dx*(tag.w/2-1),ay=tag.y-dy*(tag.h/2-1);
    ctx.beginPath();ctx.moveTo(ax-dy*4,ay+dx*4);ctx.lineTo(ax-dx*5,ay-dy*5);
    ctx.lineTo(ax+dy*4,ay-dx*4);ctx.fillStyle=human?'#173849':'#092439';ctx.fill();
    hits.push({...tag,ids:[p.id]});
  }
  function bracket(ctx,r){
    ctx.beginPath();
    for(let i=0;i<4;i++){
      ctx.moveTo(-r,-r*.54);ctx.lineTo(-r,-r);ctx.lineTo(-r*.54,-r);
      ctx.rotate(tau/4);
    }
    ctx.lineJoin='round';
    ctx.lineWidth=4;ctx.strokeStyle='#062d48';ctx.stroke();
    ctx.lineWidth=1.7;ctx.strokeStyle='#54faff';ctx.stroke();
  }
  function particle(ctx,p,r,ink,chosen){
    // Local coordinates keep direction tied to the path, even when paused.
    const moving=p.status==='walking',busy=p.status==='serving';
    const shell='#08243c';
    if(r>7){
      const halo=ctx.createRadialGradient(0,0,r*.94,0,0,r*1.65);
      halo.addColorStop(0,ink);halo.addColorStop(1,color(p.wait,0));
      ctx.globalAlpha=chosen ? .6 : .38;
      disc(ctx,0,0,r*1.65,halo);
      ctx.globalAlpha=1;
    }
    disc(ctx,0,0,r,shell,'#f8ffff',1.5);
    disc(ctx,0,0,r*.76,moving?shell:ink,ink,r*.14);
    if(moving){
      ctx.save();
      ctx.rotate(p.angle);
      ctx.scale(r,r);
      ctx.beginPath();
      ctx.moveTo(.6,0);ctx.lineTo(-.45,.48);ctx.lineTo(-.22,0);ctx.lineTo(-.45,-.48);
      ctx.closePath();ctx.fillStyle='#ffffff';ctx.fill();
      ctx.restore();
    }else{
      const light=ctx.createRadialGradient(0,0,0,0,0,r*.78);
      light.addColorStop(0,'#fff');light.addColorStop(.22,'#ffffff8c');
      light.addColorStop(.62,'#ffffff00');light.addColorStop(1,'#001d534d');
      disc(ctx,0,0,r*.78,light);
      if(r>=12)disc(ctx,0,0,r*.73,null,'#ffffff8c',.9);
      disc(ctx,0,0,r*.22,'#fff');
    }
    if(busy){
      const a=(p.progress-.25)*tau,track=r+3.2;
      disc(ctx,0,0,track,null,shell,4.2);
      ctx.beginPath();ctx.arc(0,0,track,-tau/4,a);
      ctx.lineWidth=2.35;ctx.strokeStyle='#42fff0';ctx.stroke();
      disc(ctx,track*Math.cos(a),track*Math.sin(a),1.55,'white');
    }
    if(chosen)bracket(ctx,r+(busy?7:4));
  }
  function symbol(ctx,p,unit,human,chosen){
    const x=p.x*unit,y=p.y*unit;
    const r=human?Math.max(7,unit*.253):clamp(unit*.18,5.5,25);
    const ink=color(p.wait);
    if(!human){
      ctx.save();
      ctx.translate(x,y);
      particle(ctx,p,r,ink,chosen);
      ctx.restore();
      return;
    }
    if(chosen){
      disc(ctx,x,y,r+7,'#087b7924','white',4);
      disc(ctx,x,y,r+7,null,'#15384e',2.4);
    }
    Figures.draw(ctx,p,x,y,unit);
    disc(ctx,x,y,r,null,'#ffffffbf',3.8);
    disc(ctx,x,y,r,null,ink,2.15);
    if(p.status==='serving'){
      disc(ctx,x,y,r+3.2,null,'#fff',3.7);
      ctx.beginPath();ctx.arc(x,y,r+3.2,-tau/4,(p.progress-.25)*tau);
      ctx.strokeStyle='#174f4d';ctx.lineWidth=3.2;ctx.stroke();
    }
  }
  function canvas(canvas,w,h){
    const ratio=Math.min(2,Math.max(window.devicePixelRatio||1,1.5),Math.sqrt(7200000/(w*h)),6500/Math.max(w,h));
    canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio);
    const ctx=canvas.getContext('2d');
    ctx.scale(canvas.width/w,canvas.height/h);
    return ctx;
  }
  function create(draft){
    const stage=$('#stage'),camera=$('#camera'),model=$('#model');
    const field=Density.create(draft),{paths}=Routing.solve(draft);
    let ctx,heat,unit,width,height,fit,zoom=1,left=0,top=0,hits=[];
    function pan(x,y){
      const w=stage.clientWidth,h=stage.clientHeight;
      left=clamp(x,Math.min(w-width-36,(w-width)/2),Math.max(36,(w-width)/2));
      top=clamp(y,Math.min(h-height-36,(h-height)/2),Math.max(36,(h-height)/2));
      camera.style.left=left+'px';camera.style.top=top+'px';
    }
    function scale(value,x,y){
      const w=stage.clientWidth,h=stage.clientHeight;
      x=x??w/2;y=y??h/2;
      const centerX=unit?(x-left)/unit:draft.width/2;
      const centerY=unit?(y-top)/unit:draft.height/2;
      fit=Math.min((w-94)/(draft.width+.8),(h-72)/(draft.height+.85),142);
      zoom=clamp(value,1,5);
      unit=fit*zoom;
      width=draft.width*unit;height=draft.height*unit;
      camera.style.width=width+'px';camera.style.height=height+'px';
      if(zoom===1)pan((w-width)/2,(h-height)/2-3);
      else pan(x-centerX*unit,y-centerY*unit);
      View.floor(model,draft,unit);
      ctx=canvas($('#people-layer'),width,height);
      heat=canvas($('#heat-layer'),width,height);
      $('#play-scale').textContent=Math.round(zoom*100)+'%';
    }
    function paint(f,mode,selected,heatOn){
      hits=[];
      heat.clearRect(0,0,width,height);
      const stats=heatOn?field.render(heat,f.people,unit):null;
      ctx.clearRect(0,0,width,height);
      routeLines(ctx,paths,unit);
      const labels=stationNames(ctx,draft,unit);
      const human=mode==='people';
      if(human)for(const p of f.staff)Figures.draw(ctx,p,p.x*unit,p.y*unit,unit);
      const groups=new Map();
      for(const p of f.people){
        if(p.x===null)continue;
        const key=p.x+','+p.y;
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(p);
      }
      let focus=null;
      const badges=[];
      for(const group of groups.values()){
        const p=group.find(v=>v.id===selected)||group[0];
        const x=p.x*unit,y=p.y*unit;
        const ids=group.map(v=>v.id);
        const radius=Math.max(unit*.265,11);
        hits.push({x,y,ids,radius});
        if(p.id===selected)focus=p;
        else symbol(ctx,p,unit,human,false);
        if(group.length>1)badges.push({x:x+radius,y:y-radius,ids,label:'×'+group.length});
      }
      if(focus)symbol(ctx,focus,unit,human,true);
      for(const a of f.overflow){
        const ids=f.people.filter(p=>p.node===a.node&&p.overflow).map(p=>p.id);
        badges.push({x:unit*a.at.x+Math.max(.35*unit+27,49),y:unit*a.at.y,ids,label:'溢出 +'+a.count});
      }
      for(const b of badges){
        const rect=pill(ctx,b.x,b.y,b.label,'#fff6e6','#924214','#deb586',12);
        hits.push({...rect,ids:b.ids});
      }
      if(focus)marker(ctx,focus,unit,width,height,hits,labels,human);
      return stats;
    }
    function pick(x,y,current){
      let best=null,distance=Infinity;
      for(const hit of hits){
        const dx=Math.abs(hit.x-x),dy=Math.abs(hit.y-y);
        const dist=Math.hypot(dx,dy);
        if(hit.w&&dx<=hit.w/2&&dy<=hit.h/2){best=hit;break;}
        if(dist<=hit.radius&&dist<distance){best=hit;distance=dist;}
      }
      if(!best)return null;
      return best.ids[(best.ids.indexOf(current)+1)%best.ids.length];
    }
    return {scale,pan,paint,pick,get zoom(){return zoom;},get x(){return left;},get y(){return top;}};
  }
  root.ReplayMap={create,number,ramp,color};
})(globalThis);
