(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const Plan=node?require('./plan.js'):root.Plan;
  const Scenes=node?require('./scenes.js'):root.Scenes;
  const key='opening15.places.v2';
  function unique(list,base){
    const taken=new Set(list.map(d=>d.name));
    if(!taken.has(base))return base;
    let n=2;
    while(taken.has(base+' ('+n+')'))n++;
    return base+' ('+n+')';
  }
  function create(storage){
    function list(){
      let rows;
      try{rows=JSON.parse(storage.getItem(key)??'[]');}
      catch{throw Error('无法读取本机草稿列表，已保留原数据。');}
      if(!Array.isArray(rows))throw Error('本机草稿列表格式有误，已保留原数据。');
      const entries=rows.map(row=>Plan.parse(JSON.stringify(row)));
      if(new Set(entries.map(d=>d.name)).size!==entries.length)throw Error('本机存在同名草稿，已保留原数据。');
      return entries;
    }
    function write(rows){
      // One localStorage write. A failed quota check leaves the entire old list intact.
      const raw=JSON.stringify(rows.map(d=>({version:2,...d})));
      try{storage.setItem(key,raw);}
      catch{throw Error('无法写入本地草稿，请检查浏览器存储空间或先导出 JSON。');}
    }
    const same=(a,b)=>Plan.serialize(a)===Plan.serialize(b);
    function archive(current,rows){
      const d=Plan.validate(current);
      if([...rows,...Scenes.list()].some(t=>t.name===d.name&&same(d,t)))return null;
      const name=unique(rows,d.name);
      rows.unshift({...d,name});
      return name;
    }
    function transition(current,next,kind){
      const incoming=Plan.validate(next);
      const rows=list();
      const backup=archive(current,rows);
      if(kind==='import'||kind==='template')incoming.name=unique(rows,incoming.name);
      if(kind==='import')rows.unshift(incoming);
      if(backup||kind==='import')write(rows);
      return {incoming,backup};
    }
    // Explicit replace requires a separately confirmed snapshot, never a name alone.
    function put(draft,confirmed=null){
      const rows=list();
      const next=Plan.validate(draft);
      const index=rows.findIndex(d=>d.name===next.name);
      if(index>=0){
        if(!confirmed||!same(rows[index],confirmed))throw Error('同名草稿已存在，请确认后再覆盖。');
        rows.splice(index,1);
      }
      rows.unshift(next);
      write(rows);
      return next;
    }
    function rename(before,name){
      const rows=list();
      const index=rows.findIndex(d=>d.name===before.name&&same(d,before));
      if(index<0)throw Error('原草稿已发生变化，请重新打开“我的场地”。');
      if(rows.some((r,i)=>i!==index&&r.name===name))throw Error('此名称已被使用，请换一个名称。');
      rows[index]=Plan.validate({...before,name});
      write(rows);
      return rows[index];
    }
    return {list,transition,put,rename,same};
  }
  root.LocalPlans={create,unique};
  if(typeof module!=='undefined')module.exports=root.LocalPlans;
})(globalThis);
