(function (root) {
  'use strict';
  const Domain=typeof module!=='undefined' && module.exports?require('./domain'):root.Domain;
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
  const entryDefaults = {firstArrival:0, interval:10, total:60};
  function defaults(draft) {
    return {
      duration:15, seed:42, walkSpeed:1.2, ...draft,
      items:draft.items.map(o=>o.type==='entry'?{...entryDefaults,...o}:{...o}),
      edges:draft.edges.map(e=>({...e}))
    };
  }
  function make(type,id,x,y,add={}) {
    const {name,w,h,angle}=types[type];
    const params=type==='service'?{workers:1,seconds:30}:type==='entry'?entryDefaults:{};
    return {id,type,name,x,y,w,h,angle,...params,...add};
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
    return defaults({name:'咖啡快闪店',width:13,height:9.5,items,edges});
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
  // Only fields in this format cross the file/storage boundary. Layouts
  // may be unfinished, but each existing object and link must be valid.
  const maxBytes=2*1024*1024;
  const record=value=>value!==null && typeof value==='object' && !Array.isArray(value);
  const time=value=>Number.isFinite(value) && Math.round(value*1000)/1000===value;
  function checkSize(raw) {
    if (typeof raw!=='string') throw Error('草稿须为 JSON 文本。');
    if (raw.length>maxBytes || new TextEncoder().encode(raw).byteLength>maxBytes) {
      throw Error('草稿文件不能超过 2 MiB。');
    }
  }
  function checkList(list,key,limit) {
    if (!Array.isArray(list)) throw Error(key+' 须为数组。');
    if (list.length>limit) throw Error(key+' 数量不能超过 '+limit+'。');
    for (let i=0;i<list.length;i++) {
      if (!record(list[i])) throw Error(key+'['+i+'] 须为对象。');
    }
  }
  function checkId(id,ids,prefix,key) {
    if (typeof id!=='string' || !id.startsWith(prefix) || !/^\d{1,12}$/.test(id.slice(1))) {
      throw Error(key+'.id 须为 '+prefix+' 后接 1 至 12 位数字。');
    }
    if (ids.has(id)) throw Error('编号 '+id+' 重复。');
    ids.add(id);
  }
  function projectItem(o) {
    const {id,type,name,x,y,w,h,angle,skin,role}=o;
    if (typeof type!=='string' || !Object.hasOwn(types,type)) throw Error(id+' 的组件类型 type 无效。');
    const item={id,type,name,x,y,w,h,angle};
    if (type==='fixture'||skin!==undefined) {
      if (!skins.includes(skin)) throw Error(id+' 的外观 skin 无效。');
      item.skin=skin;
    }
    if (role!==undefined) {
      if (type!=='service'||role!=='exhibit') throw Error(id+' 的服务角色 role 无效。');
      item.role=role;
    }
    if (type==='service') {
      item.workers=o.workers;
      item.seconds=o.seconds;
    }
    if (type==='entry') {
      const {firstArrival,interval,total}=o;
      if (!time(firstArrival)||firstArrival<0||firstArrival>86400)
        throw Error(id+' 的首次到达 firstArrival 须在 0 至 86400 秒之间，最多 3 位小数。');
      if (!time(interval)||interval<=0||interval>86400)
        throw Error(id+' 的到达间隔 interval 须大于 0 且不超过 86400 秒，最多 3 位小数。');
      if (!Number.isInteger(total)||total<0||total>10000)
        throw Error(id+' 的到达人数 total 须为 0 至 10000 的整数。');
      Object.assign(item,{firstArrival,interval,total});
    }
    return item;
  }
  function project(draft,legacy) {
    if (!record(draft)) throw Error('草稿须为 JSON 对象。');
    checkList(draft.items,'items',2000);
    checkList(draft.edges,'edges',4000);
    const source=legacy?defaults(draft):draft;
    const {name,width,height,duration,seed,walkSpeed=1.2}=source;
    if(!Number.isFinite(walkSpeed)||walkSpeed<.01||walkSpeed>100)
      throw Error('示意步速 walkSpeed 须在 0.01 至 100 米/秒之间。');
    if (typeof name!=='string'||!name.trim()) throw Error('场地名称 name 须为非空文本。');
    const roomError=Domain.validateRoom({width,height});
    if (roomError) throw Error(roomError);
    if (!time(duration)||duration<=0||duration>1440)
      throw Error('推演时长 duration 须大于 0 且不超过 1440 分钟，最多 3 位小数。');
    if (!Number.isInteger(seed)||seed<0||seed>4294967295)
      throw Error('随机种子 seed 须为 0 至 4294967295 的整数。');

    const out={name,width,height,duration,seed,walkSpeed,items:[],edges:[]};
    const ids=new Set();
    let arrivals=0;
    for (const [i,o] of source.items.entries()) {
      checkId(o.id,ids,'P','items['+i+']');
      const item=projectItem(o);
      const error=Domain.validateItem(out,item);
      if (error) throw Error(item.id+' '+error);
      if (item.type==='entry') arrivals+=item.total;
      if (arrivals>10000) throw Error('所有入口的到达人数合计不能超过 10000。');
      out.items.push(item);
    }
    const sums=new Map();
    for (const [i,{id,from,to,percent}] of source.edges.entries()) {
      checkId(id,ids,'L','edges['+i+']');
      if (typeof from!=='string'||typeof to!=='string') throw Error(id+' 的 from 和 to 须为组件编号。');
      const error=Domain.validateConnection(out,from,to);
      if (error) throw Error(id+' '+error);
      if (!Number.isFinite(percent)||percent<=0||percent>100)
        throw Error(id+' 的比例 percent 须大于 0% 且不超过 100%。');
      sums.set(from,(sums.get(from)||0)+percent);
      out.edges.push({id,from,to,percent});
    }
    for (const [id,sum] of sums) {
      if (Math.abs(sum-100)>1e-8) throw Error(id+' 的流出比例合计须为 100%。');
    }
    return out;
  }
  function read(raw,storage) {
    checkSize(raw);
    let data;
    try {
      data=JSON.parse(raw.replace(/^\uFEFF/,''));
    } catch {
      throw Error('JSON 语法错误，请检查文件是否完整。');
    }
    if (!record(data)) throw Error('草稿须为 JSON 对象。');
    const version=storage && !Object.hasOwn(data,'version')?1:data.version;
    if (version!==1 && version!==2) throw Error('草稿版本 version 须为整数 1 或 2。');
    return project(data,version===1);
  }
  function validate(draft) { return project(draft,false); }
  function parse(raw) { return read(raw,false); }
  function load(raw) { return read(raw,true); }
  function serialize(draft) {
    const raw=JSON.stringify({version:2,...validate(draft)},null,2);
    checkSize(raw);
    return raw;
  }
  root.Plan={types,snap,isDoor,isNode,byId,display,make,example,doorAt,at,turn,resize,
    defaults,validate,serialize,parse,load,maxBytes};
  if (typeof module!=='undefined') module.exports=root.Plan;
})(globalThis);
