(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const Routing=node?require('./routing'):root.Routing;
  const vectors=[[0,-1],[1,0],[0,1],[-1,0]];
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const gap=.25;
  const onFloor=o=>o.type!=='entry'&&o.type!=='exit';

  // All renderers use the same frame in metres. No state is carried from a previous seek.
  function along(e,t){
    let distance=e.length*clamp((t-e.time)/(e.end-e.time),0,1);
    const steps=distance;
    for(let j=1;j<e.points.length;j++){
      const a=e.points[j-1],b=e.points[j],dx=b.x-a.x,dy=b.y-a.y;
      const length=Math.hypot(dx,dy);
      if(distance<length||j===e.points.length-1){
        const scale=length?Math.min(1,distance/length):0;
        return {x:a.x+dx*scale,y:a.y+dy*scale,angle:Math.atan2(dy,dx),phase:(steps/.85)%1};
      }
      distance-=length;
    }
    return {...e.points[0],angle:0,phase:0};
  }

  function makeLayout(draft){
    const solids=draft.items.filter(onFloor);
    const {anchors}=Routing.solve(draft);
    const spots=new Map();
    // A swept rectangle is conservative for off-centre counter positions.
    function clear(a,b){
      const x=Math.min(a.x,b.x)-gap,y=Math.min(a.y,b.y)-gap;
      const right=Math.max(a.x,b.x)+gap,bottom=Math.max(a.y,b.y)+gap;
      return x>=0&&y>=0&&right<=draft.width&&bottom<=draft.height&&
        solids.every(o=>right<=o.x||bottom<=o.y||x>=o.x+o.w||y>=o.y+o.h);
    }
    const reserved=[];
    const unoccupied=p=>reserved.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>=.52);
    for(const o of solids.filter(o=>o.type==='service').sort((a,b)=>a.id.localeCompare(b.id))){
      const [dx,dy]=vectors[o.angle/90],front=anchors[o.id];
      const span=dx?o.h:o.w,depth=dx?o.w:o.h;
      const angle=Math.atan2(-dy,-dx);
      const point=(offset,forward)=>({
        x:front.x+dx*forward+dy*offset,y:front.y+dy*forward-dx*offset,angle
      });
      const n=Math.min(o.workers,Math.max(1,Math.floor(span/.55)));
      const seats=[];
      for(let i=0;i<n;i++){
        const shift=span*((i+.5)/n-.5);
        const p=point(shift,0);
        if(!clear(front,p)||!unoccupied(p))continue;
        const staff=point(shift,-(depth+.98));
        staff.angle=Math.atan2(dy,dx);
        seats.push({p,staff:clear(staff,staff)?staff:null});
        reserved.push(p);
      }
      if(!seats.length)seats.push({p:point(0,0),staff:null});
      spots.set(o.id,{o,point,seats,queue:[]});
    }
    // One visible line per station. Stop at the first obstruction or after 4.5 m.
    // Offset to the side when possible to keep the approach route readable.
    for(const {point,queue,o} of spots.values()){
      const span=o.angle%180?o.h:o.w;
      const shift=Math.min(.78,Math.max(0,span/2-.32));
      let best=[];
      for(const offset of [shift,-shift,0]){
        const trial=[];
        let previous=point(0,0);
        for(let j=0;j<7;j++){
          const p=point(offset,.72+j*.62);
          if(!clear(previous,p)||!unoccupied(p))break;
          trial.push(p);previous=p;
        }
        if(trial.length>best.length)best=trial;
      }
      reserved.push(...best);
      queue.push(...best);
    }
    return spots;
  }

  function lastAt(events,t){
    let lo=0,hi=events.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(events[mid].time<=t)lo=mid+1;
      else hi=mid;
    }
    return lo-1;
  }
  function timeline(draft,result){
    const layout=makeLayout(draft);
    const exits=[];
    const records=result.visitors.map(v=>{
      let wait=0;
      const moments=[];
      for(let i=0;i<v.events.length;i++){
        const e=v.events[i];
        if(e.kind==='start')wait+=e.wait;
        if(e.kind==='exit')exits.push(e.time);
        if(['walk','wait','start','exit'].includes(e.kind)){
          moments.push({time:e.time,event:e,wait});
        }
      }
      return {id:v.id,entry:v.entry,arrival:v.arrival,moments};
    });
    exits.sort((a,b)=>a-b);
    function frame(seconds){
      const time=clamp(seconds,0,result.cutoff);
      const counts={planned:result.counts.planned,pending:result.counts.planned,walking:0,waiting:0,serving:0,exited:0};
      const people=[],staff=[],queues=new Map(),overflow=[];
      const staffed=new Set();
      for(const v of records){
        if(v.arrival>time)break;
        const m=v.moments[lastAt(v.moments,time)];
        const e=m.event;
        const p={id:v.id,entry:v.entry,node:e.node,since:m.time,wait:m.wait,x:null,y:null,angle:0,phase:0};
        if(e.kind==='walk'){
          Object.assign(p,along(e,time),{status:'walking',to:e.to,end:e.end,edge:e.edge});
        }else if(e.kind==='wait'){
          p.status='waiting';
          p.wait+=time-m.time;
          if(!queues.has(e.node))queues.set(e.node,[]);
          queues.get(e.node).push(p);
        }else if(e.kind==='start'){
          const {o,seats}=layout.get(e.node);
          const index=(e.worker-1)%seats.length;
          const seat=seats[index];
          const station=e.node+'/'+index;
          Object.assign(p,seat.p,{status:'serving',worker:e.worker,
            progress:clamp((time-m.time)/o.seconds,0,1),end:m.time+o.seconds});
          if(seat.staff&&!staffed.has(station)){
            staff.push({...seat.staff,status:'staff',node:e.node,id:staff.length+1,phase:0});
            staffed.add(station);
          }
        }else p.status='exited';
        counts.pending--;
        counts[p.status]++;
        people.push(p);
      }
      for(const [id,line] of queues){
        const {queue,point}=layout.get(id);
        line.sort((a,b)=>a.since-b.since||a.id-b.id);
        for(let i=0;i<line.length;i++){
          line[i].rank=i+1;
          if(i<queue.length)Object.assign(line[i],queue[i]);
          else line[i].overflow=true;
        }
        if(line.length>queue.length)overflow.push({node:id,count:line.length-queue.length,at:queue.at(-1)||point(0,0)});
      }
      return {time,counts,people,staff,overflow,unplaced:overflow.reduce((n,o)=>n+o.count,0)};
    }
    return {frame,exits,cutoff:result.cutoff};
  }
  root.Playback={timeline,along};
  if(node)module.exports=root.Playback;
})(globalThis);
