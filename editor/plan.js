(function (root) {
  'use strict';
  const types = {
    entry:   {name:'入口', w:2, h:.5, angle:0, image:'door'},
    exit:    {name:'出口', w:2, h:.5, angle:0, image:'door'},
    service: {name:'服务台', w:2.5, h:1.25, angle:180, image:'service'},
    wall:    {name:'墙段', w:2.5, h:.25, angle:0, image:'wall'},
    table:   {name:'桌椅', w:2.5, h:2.75, angle:0, image:'tableC'},
    column:  {name:'立柱', w:.75, h:.75, angle:0, image:'column'},
    fixture: {name:'设施', angle:0}
  };
  const skins = ['pickup','checkout','pastry','back','plant1','plant2','plant3','plant4','tableC','tableL','tableR'];
  const snap = v => Math.round(v*4)/4;
  const isDoor = o => o.type==='entry'||o.type==='exit';
  const isNode = o => o.type==='service'||isDoor(o);
  const byId = (d,id) => d.items.find(o=>o.id===id);
  const display = o => o?.name?.trim() || o?.id || '未知节点';
  function make(type,id,x,y,add={}) {
    const {name,w,h,angle}=types[type];
    const service=type==='service'?{workers:1,seconds:30}:{};
    return {id,type,name,x,y,w,h,angle,...service,...add};
  }
  function example(){
    const items=[
      make('entry','P01',2,9),
      make('service','P02',2,2.5,{skin:'checkout',w:2.75,name:'点单台',workers:2,seconds:30}),
      make('service','P03',7.5,2.5,{skin:'pickup',w:2.75,name:'取餐台',workers:2,seconds:15}),
      make('exit','P04',9,9),
      make('fixture','P05',4.75,2.5,{skin:'pastry',name:'点心柜',w:2.75,h:1.25}),
      make('fixture','P06',1.75,0,{skin:'back',name:'咖啡工作台',w:9.5,h:1.5}),
      make('table','P07',.25,4.25,{skin:'tableL',w:1.75,h:3}),
      make('table','P08',5.5,6,{skin:'tableC',w:2.5,h:2.75}),
      make('table','P09',11,4,{skin:'tableR',w:1.75,h:3}),
      ...[[0,0,1.75],[11.5,.25,1.5],[.25,7.75,1.25],[11.25,7.75,1.75]].map(
        ([x,y,w],i)=>make('fixture','P'+(10+i),x,y,{name:'绿植',skin:'plant'+(i+1),w,h:w}))
    ];
    const edges=[['P01','P02'],['P02','P03'],['P03','P04']].map(
      ([from,to],i)=>({id:'L0'+(i+1),from,to,percent:100}));
    return {name:'咖啡快闪店',width:13,height:9.5,items,edges};
  }
  // The angle describes the inward normal even for an exit.
  function doorAt(d,o,angle,cx,cy) {
    const span=o.angle%180?o.h:o.w;
    const w=angle%180?.5:span, h=angle%180?span:.5;
    const x=angle===90?0:angle===270?d.width-w:snap(cx-w/2);
    const y=angle===180?0:angle===0?d.height-h:snap(cy-h/2);
    return {...o,x,y,w,h,angle};
  }
  function at(d,o,cx,cy){
    if (!isDoor(o)) return {...o,x:snap(cx-o.w/2),y:snap(cy-o.h/2)};
    const distances=[d.height-cy,cx,cy,d.width-cx];
    return doorAt(d,o,90*distances.indexOf(Math.min(...distances)),cx,cy);
  }
  function turn(d,o,angle){
    if (isDoor(o)){
      // Rotate around the room while keeping the same fraction along the usable wall.
      const span=o.angle%180?o.h:o.w;
      const total=(o.angle%180?d.height:d.width)-span;
      let fraction=total>0?(o.angle%180?o.y:o.x)/total:.5;
      if(o.angle>=180)fraction=1-fraction;
      if(angle>=180)fraction=1-fraction;
      return doorAt(d,o,angle,span/2+fraction*(d.width-span),span/2+fraction*(d.height-span));
    }
    let candidate=o;
    for(let i=0;i<3 && candidate.angle!==angle;i++) candidate=Domain.rotate(candidate);
    return candidate;
  }
  function resize(d,width,height,name) {
    const next={...d,width,height,name};
    next.items=d.items.map(o=>isDoor(o)?doorAt(next,o,o.angle,o.x+o.w/2,o.y+o.h/2):o);
    return next;
  }
  function load(raw) {
    const d=JSON.parse(raw);
    if (!d || typeof d.name!=='string'||!d.name.trim()||!Array.isArray(d.items)||!Array.isArray(d.edges)) throw Error('草稿格式错误');
    const ids=new Set();
    for (const o of d.items) {
      if (typeof o.id!=='string'||!/^P\d{1,12}$/.test(o.id)||ids.has(o.id)||!Object.hasOwn(types,o.type)||
        typeof o.name!=='string'||(o.skin!==undefined&&!skins.includes(o.skin))||
        ![0,90,180,270].includes(o.angle)||![o.x,o.y,o.w,o.h].every(n=>Number.isFinite(n)&&snap(n)===n))
        throw Error('物件数据无效');
      ids.add(o.id);
    }
    const error=Domain.validateRoom(d);
    if(error) throw Error(error);
    const check={...d,edges:[]};
    for (const e of d.edges) {
      if(typeof e.id!=='string'||!/^L\d{1,12}$/.test(e.id)||ids.has(e.id)||!Number.isFinite(e.percent)||e.percent<=0||e.percent>100||
        Domain.validateConnection(check,e.from,e.to)) throw Error('连线数据无效');
      ids.add(e.id);
      check.edges.push(e);
    }
    return d;
  }
  root.Plan={types,snap,isDoor,isNode,byId,display,make,example,doorAt,at,turn,resize,load};
  if (typeof module!=='undefined') module.exports=root.Plan;
})(globalThis);
