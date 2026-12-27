// 人物素材来源：本项目原创俯视人物，全部轮廓、衣帽、发型及动作在本文件用 Canvas 2D 绘制。
// Uses centimetres, with the person facing up before the final rotation.
(function (root) {
  'use strict';

  const tau = Math.PI * 2;
  const coats = [
    ['#ffe1a0','#d99839','#8e4f26'], ['#acddf6','#4985b8','#254865'],
    ['#ffbaa0','#d6674c','#8a3b35'], ['#c6e5dd','#549d8b','#2e6259'],
    ['#e3cbed','#a17bbe','#62447e'], ['#e5e8e2','#8496a2','#394b61'],
    ['#f8b9c3','#ca6379','#813f53'], ['#faf4cd','#b7b275','#776034']
  ];
  const skins = [
    ['#ffd9b8','#e5aa80','#a65d42'], ['#ffe5c6','#f0bd96','#ac7052'],
    ['#eeb38a','#be805c','#804635'], ['#c78962','#945c41','#58352d']
  ];
  const hair = [
    ['#675750','#352c29','#1b181a'], ['#ae7555','#774433','#3b2420'],
    ['#e8bd7b','#ad7641','#60371d'], ['#59606a','#2e313b','#15181e'],
    ['#936455','#532f27','#261b18'], ['#64504a','#342523','#201817']
  ];
  const white = ['#fffef2','#efece3','#a2afa9'];
  const green = ['#52ac90','#176951','#093a36'];
  const leather = ['#666466','#333841','#181e2b'];

  function oval(ctx,x,y,rx,ry,fill,angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,angle,0,tau);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function stroke(ctx,points,width,color) {
    ctx.beginPath();
    ctx.moveTo(points[0],points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i],points[i+1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // The light comes from the upper left of the floor, even after a turn.
  function shade(ctx,x,y,r,colors,light) {
    const dx = light.x*r, dy = light.y*r;
    const g = ctx.createRadialGradient(x+dx*.63,y+dy*.63,0,x,y,r*1.14);
    g.addColorStop(0,colors[0]);
    g.addColorStop(.64,colors[1]);
    g.addColorStop(1,colors[2]);
    return g;
  }

  function feet(ctx,s,step,staff,light) {
    const x = s*6.8, y = -8 + step*15;
    stroke(ctx,[s*5,1,x,y+4],10,'#3b414d');
    oval(ctx,x,y+.7,5.3,10.2,'#32333757',s*.1);
    oval(ctx,x,y,5.15,10,staff ? '#17242a' : '#e1d9cc',s*.1);
    oval(ctx,x,y+.2,4.85,9.1,shade(ctx,x,y-1,10,staff ? leather : white,light),s*.1);
    stroke(ctx,[x-2.8,y-3,x+2.8,y-3],1.35,staff ? '#556168' : '#b4b2aa');
    oval(ctx,x,y+5.4,4.9,5.5,shade(ctx,x,y+5.4,5.6,leather,light));
  }

  function arm(ctx,s,step,pose,light) {
    const { staff, serving, cloth, skin } = pose;
    const reach = staff ? 8 : serving ? 4 : 0;
    const elbow = -3 - step*10 - reach*.5;
    const wrist = -12 - step*14 - reach;
    const hand = s*(staff ? 11.7 : 15.2);
    const sleeve = s*16.7;
    // Forearm, wrist and thumb sit under the shoulder and rolled cuff.
    const forearm = shade(ctx,sleeve,elbow,11,skin,light);
    stroke(ctx,[sleeve,elbow,hand,wrist],6.8,forearm);
    oval(ctx,hand,wrist,3.7,4.7,shade(ctx,hand,wrist,4.8,skin,light),s*-.12);
    oval(ctx,hand-s*2.7,wrist+.1,1.6,2.7,skin[1],s*.22);
    if (s < 0) {
      stroke(ctx,[hand-3.3,wrist+4,hand+3.3,wrist+4],2.1,'#373e46');
      oval(ctx,hand,wrist+4,1.6,1.6,'#d7dbcc');
    }
    const cuff = elbow+(wrist-elbow)*.49;
    stroke(ctx,[sleeve,elbow,(sleeve+hand)*.5,cuff],8.8,cloth[2]);
    stroke(ctx,[sleeve,elbow,(sleeve+hand)*.5,cuff],8,cloth[1]);
    stroke(ctx,[sleeve-2,elbow,(sleeve+hand)*.5-2,cuff],1.25,cloth[0]);
    const a = step*-.26;
    const y = elbow*.53;
    oval(ctx,sleeve,y,5.7,9.7,shade(ctx,sleeve,y,9.7,cloth,light),a);
    stroke(ctx,[sleeve+s*4,y-2,sleeve+s*4.6,y+1,sleeve+s*3.3,y+4],.48,'#ffffff42');
  }

  function jacket(ctx,pose,light) {
    const { staff, cloth, pack } = pose;
    const color = shade(ctx,0,0,17,cloth,light);
    oval(ctx,0,1,17.2,12,color);
    if (staff) {
      // Bib, canvas shoulder straps and brass fasteners.
      oval(ctx,0,-6.7,13.3,6.4,shade(ctx,0,-7,13,green,light));
      for (const s of [-1,1]) {
        stroke(ctx,[s*8,9.6,s*12,0,s*10.2,-9],3.8,green[1]);
        stroke(ctx,[s*7.6,9,s*11.4,0,s*9.7,-9],1,green[0]);
        oval(ctx,s*10.2,-8,1.2,1.2,'#f5bf6e');
      }
    } else if (pack) {
      for (const s of [-1,1]) {
        stroke(ctx,[s*9,9,s*12,0,s*10.8,-8],3.2,'#654f43');
      }
      oval(ctx,0,9.5,12,6.8,shade(ctx,0,10,11,leather,light));
      stroke(ctx,[-7,12,0,13,7,12],1.2,'#a3896d');
    } else {
      oval(ctx,0,4,11.5,8.3,cloth[2]);
      oval(ctx,0,3,11.5,8.3,color);
    }
    oval(ctx,0,1.5,11.3,10.5,'#221c2438');
  }

  function head(ctx,pose,light) {
    const { skin, locks, style, staff } = pose;
    for (const s of [-1,1]) {
      oval(ctx,s*9.5,-4.2,1.8,3.2,shade(ctx,s*9.5,-4.2,3.5,skin,light));
    }
    oval(ctx,0,-6.1,9.7,10.3,shade(ctx,0,-6.1,11,skin,light));
    oval(ctx,0,-15.6,1.85,2.2,skin[1]);
    oval(ctx,0,-16.4,1.2,1.1,skin[0]);
    const crown = shade(ctx,0,-2.1,11.4,locks,light);
    oval(ctx,0,-2.1,10.2,11.3,crown);
    if (staff) {
      const cap = shade(ctx,0,-3.4,12,green,light);
      oval(ctx,0,-3.4,10.9,11.5,cap);
      oval(ctx,0,-13.7,10,5.9,green[2]);
      oval(ctx,0,-14.4,10,5.3,shade(ctx,0,-13,11,green,light));
      stroke(ctx,[0,-3,-7,-10],.5,'#b6e0c675');
      stroke(ctx,[0,-3,7,-10],.5,'#b6e0c675');
      oval(ctx,0,-3,1.45,1.45,green[0]);
      // A pair of small ivory leaves embroidered on the brim.
      oval(ctx,-1.65,-12.5,1.3,2.2,'#fff5d9',-.67);
      oval(ctx,1.65,-12.5,1.3,2.2,'#fff5d9',.67);
    } else if (style === 1) {
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i*2.8,-10);
        ctx.quadraticCurveTo(i*6-1.4,.5,i*1.6,6);
        ctx.strokeStyle = '#261a1926';
        ctx.lineWidth = .54;
        ctx.stroke();
      }
      oval(ctx,0,6.6,5.1,3.1,'#c9a368');
      oval(ctx,.6,10,6.2,5.6,shade(ctx,.6,10,6.2,locks,light));
    } else if (style === 2) {
      for (let i = 0; i < 11; i++) {
        const a = tau*i/11, x = 8*Math.cos(a), y = -2+9*Math.sin(a);
        oval(ctx,x,y,3.4,3.6,crown);
        oval(ctx,x+.5*light.x,y+.5*light.y,2.3,1.9,'#ffdec017',a);
      }
      for (let i = 0; i < 6; i++) {
        const a = tau*i/6;
        oval(ctx,4*Math.cos(a),-2+4*Math.sin(a),2.3,2,'#ffedd013',a);
      }
    } else {
      oval(ctx,-2,-9,7.9,4.5,crown,-.46);
      oval(ctx,4.4,-6.7,4.4,6,crown,-.4);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(3.5+i*.7,-11);
        ctx.quadraticCurveTo(1+i,-4+i*2,-7,-2+i*1.55);
        ctx.strokeStyle = i%2 ? '#1b131d40' : '#ffe9d014';
        ctx.lineWidth = i%2 ? .62 : .8;
        ctx.stroke();
      }
    }
  }

  function paint(ctx,person,x,y,unit) {
    const id = Math.abs(person.id) || 0;
    const staff = person.status === 'staff';
    const step = person.status === 'walking' ? Math.sin(tau*(person.phase || 0)) : 0;
    const turn = (person.angle || 0)+Math.PI/2;
    const light = { x: Math.cos(-2.36-turn), y: Math.sin(-2.36-turn) };
    const pose = {
      staff, serving: person.status === 'serving',
      cloth: staff ? white : coats[id%coats.length],
      skin: skins[Math.floor(id*1.41)%skins.length],
      locks: hair[Math.floor(id*2.4)%hair.length],
      style: id%4, pack: id%3 === 1
    };
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(unit/100,unit/100);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // A short, soft contact shadow in floor space is independent of heading.
    const shadow = ctx.createRadialGradient(2,4,3,2,4,25);
    shadow.addColorStop(0,'#35292045');
    shadow.addColorStop(.56,'#35292020');
    shadow.addColorStop(1,'#35292000');
    oval(ctx,2,4,25,25,shadow);
    ctx.rotate(turn);
    for (const s of [-1,1]) feet(ctx,s,s*step,staff,light);
    for (const s of [-1,1]) arm(ctx,s,s*step,pose,light);
    ctx.rotate(step*.088);
    jacket(ctx,pose,light);
    ctx.rotate(-step*.088);
    head(ctx,pose,light);
    ctx.restore();
  }

  // A queue can stand still across many redraws. Cache those poses only.
  // Walking always uses the supplied phase, with no fixed frame rate.
  const stills = new Map();
  function draw(ctx,person,x,y,unit) {
    if (person.status === 'walking' || typeof OffscreenCanvas === 'undefined') {
      paint(ctx,person,x,y,unit);
      return;
    }
    const m = ctx.getTransform();
    const pixels = Math.ceil(unit*.64*Math.hypot(m.a,m.b));
    if (pixels > 192 || pixels < 1) {
      paint(ctx,person,x,y,unit);
      return;
    }
    const size = Math.min(192,2*pixels);
    const key = [person.id,person.status,person.angle,size].join('/');
    let sprite = stills.get(key);
    if (!sprite) {
      if (stills.size >= 192) stills.delete(stills.keys().next().value);
      sprite = new OffscreenCanvas(size,size);
      paint(sprite.getContext('2d'),person,size/2,size/2,size/.64);
      stills.set(key,sprite);
    }
    ctx.drawImage(sprite,x-unit*.32,y-unit*.32,unit*.64,unit*.64);
  }

  root.Figures = { draw };
})(globalThis);
