(function(root){
  'use strict';
  const $=s=>document.querySelector(s);
  const {icon,esc}=View;
  const modal=$('#replay'),stage=$('#stage'),seek=$('#seek');
  const statuses={pending:'未到场',walking:'行走',waiting:'等待',serving:'办理',exited:'已离场'};
  let session,table,map,model,frame,selected=null,request=null,playing=false,clock=0;
  let mode='points',heatOn=false,lastTick,drag=null;
  const fmt=t=>String(Math.floor(Math.round(t)/60)).padStart(2,'0')+':'+String(Math.round(t)%60).padStart(2,'0');
  const name=id=>esc(Plan.display(Plan.byId(session.draft,id)));
  const getPerson=()=>frame.people.find(p=>p.id===selected);
  const curveY=n=>59-57*n/Math.max(model.exits.length,1);
  function createCurve(){
    const {exits,cutoff}=model;
    let d='M0 59';
    exits.forEach((t,i)=>{
      if(exits[i+1]!==t)d+=' H'+(1000*t/cutoff)+' V'+curveY(i+1);
    });
    d+=' H1000';
    $('#step-curve').setAttribute('d',d);
    $('#step-fill').setAttribute('d',d+' V60 H0 Z');
    $('#plot-axis').innerHTML=Array.from({length:6},(_,i)=>`<span>${fmt(cutoff*i/5)}</span>`).join('');
    $('#clock-end').textContent='/ '+fmt(cutoff);
    seek.max=cutoff;
  }
  function card(){
    const p=getPerson();
    const el=$('#person-card');
    $('#clear-person').hidden=!selected;
    if(!selected){
      el.innerHTML='<p>点选场地上的访客，查看编号、去向和等待时间。</p>';
      return;
    }
    const v=session.result.visitors[selected-1];
    const id=ReplayMap.number(selected);
    const status=p?statuses[p.status]:'未到场';
    const next=p?.status==='walking'?p.to:v.events.find(e=>e.kind==='next'&&e.time>frame.time)?.to;
    const line=(title,value)=>`<div class="play-row"><span>${title}</span><b>${value}</b></div>`;
    let rows=line('来自',name(v.entry)+' · '+fmt(v.arrival));
    if(p){
      if(p.status==='walking')rows+=line('行走中',name(p.node)+' → '+name(next))+line('预计抵达',fmt(p.end));
      if(p.status==='waiting'||p.status==='serving'){
        rows+=line('当前站',name(p.node))+line('下一站',next?name(next):'截止时仍在本站');
        if(p.status==='waiting')rows+=line('队列顺序','第 '+p.rank+' 位'+(p.overflow?' · 无可用位置':''));
        if(p.status==='serving')rows+=line('工位 '+p.worker+' 进度',Math.floor(100*p.progress)+'%');
      }
      if(p.status==='exited')rows+=line('离场',name(p.node)+' · '+fmt(p.since));
      rows+=line('累计等待',Math.round(p.wait)+' 秒');
    }
    el.innerHTML=`<div class="play-row person-heading"><strong>${id}</strong><em>${status}</em></div>${rows}`;
  }
  function draw(){
    if(!session)return;
    frame=model.frame(clock);
    const stats=map.paint(frame,mode,selected,heatOn);
    const {counts}=frame;
    const total=Object.keys(statuses).reduce((n,s)=>n+counts[s],0);
    const included=stats?.included??(counts.walking+counts.serving+counts.waiting-frame.unplaced);
    Object.assign(stage.dataset,{time:frame.time,selected:selected??'',playing,mode,heat:heatOn,
      overflow:frame.unplaced,included});
    for(const status of Object.keys(statuses))$('[data-count="'+status+'"]').textContent=counts[status];
    $('#sum-now').textContent='合计 '+total+' / 计划 '+counts.planned;
    $('#sum-now').classList.toggle('error',total!==counts.planned);
    $('#clock-now').textContent=fmt(frame.time);
    $('#exit-count').textContent=counts.exited+' 人';
    $('#cursor').style.left=100*frame.time/model.cutoff+'%';
    $('#cursor').style.setProperty('--curve-y',100*curveY(counts.exited)/60+'%');
    seek.value=frame.time;
    seek.setAttribute('aria-valuetext',fmt(frame.time));
    $('#density-note').textContent=`计入 ${included} 人 · 半径 ${Density.radius} m · 网格 1/12 m`;
    $('#overflow-count').textContent='队列溢出 '+frame.unplaced+' 人 · 无位置，未计入热图';
    $('#overflow-count').classList.toggle('has-overflow',frame.unplaced>0);
    card();
  }
  function controls(){
    stage.dataset.playing=String(playing);
    $('#play-pause').innerHTML=icon(playing?'pause':'run');
    $('#play-pause').setAttribute('aria-label',playing?'暂停':'播放');
    $('#play-state').textContent=playing?'播放中':clock>=model.cutoff?'已结束':'已暂停';
    $('#heat-key').hidden=!heatOn;
    $('#heat-toggle').setAttribute('aria-pressed',String(heatOn));
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  function pause(){
    playing=false;
    if(request!==null)cancelAnimationFrame(request);
    request=null;
    if(session)controls();
  }
  function tick(now){
    if(!playing||!session)return;
    const dt=Math.max(0,(now-lastTick)/1000);
    lastTick=now;
    clock=Math.min(model.cutoff,clock+dt*Number($('#rate').value));
    draw();
    if(clock>=model.cutoff)pause();
    else request=requestAnimationFrame(tick);
  }
  function play(){
    if(playing){pause();return;}
    if(clock>=model.cutoff)clock=0;
    playing=true;
    lastTick=performance.now();
    controls();
    request=requestAnimationFrame(tick);
  }
  function seekTo(time){
    pause();
    clock=Math.max(0,Math.min(model.cutoff,time));
    draw();controls();
  }
  function remember(){
    session.resume={id:selected,time:clock,x:map.x,y:map.y,zoom:map.zoom};
  }
  function stop(){
    if(!session)return;
    pause();remember();
    drag=session=map=model=frame=table=null;
    $('#model').replaceChildren();
    for(const canvas of stage.querySelectorAll('canvas'))canvas.width=canvas.height=1;
  }
  function open(run,showTable){
    session=run;table=showTable;
    const {draft,result,resume}=run;
    model=Playback.timeline(draft,result);
    clock=resume?.time??0;
    selected=resume?.id??null;
    $('#replay-title').textContent=draft.name;
    $('#play-mode').textContent=run.zeroWalk?'零步行核对':`示意步速  ${draft.walkSpeed} m/s`;
    $('#population').innerHTML=Object.entries(statuses).map(([key,label])=>
      `<div><span>${label}</span><strong data-count="${key}"></strong></div>`).join('');
    $('#wait-colors').style.background='linear-gradient(90deg,'+ReplayMap.ramp.join(',')+')';
    $('#density-colors').style.background='linear-gradient(90deg,'+Density.colors.join(',')+')';
    modal.showModal();
    $('#play-panel').scrollTop=0;
    map=ReplayMap.create(draft);
    map.scale(resume?.zoom||1);
    if(resume)map.pan(resume.x,resume.y);
    createCurve();
    controls();
    draw();
  }
  $('#play-pause').onclick=play;
  $('#prev-second').onclick=()=>seekTo(clock-1);
  $('#next-second').onclick=()=>seekTo(clock+1);
  $('#heat-toggle').onclick=()=>{heatOn=!heatOn;controls();draw();};
  $('#views').onclick=ev=>{
    const button=ev.target.closest('[data-mode]');
    if(button){mode=button.dataset.mode;controls();draw();}
  };
  $('#clear-person').onclick=()=>{selected=null;draw();};
  $('#play-report').onclick=()=>{
    const run=session,callback=table;
    modal.close();
    stop();
    callback(run);
  };
  seek.addEventListener('pointerdown',pause);
  seek.addEventListener('input',()=>seekTo(seek.valueAsNumber));
  modal.addEventListener('keydown',ev=>{
    if(ev.target.closest('select,details'))return;
    if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){
      ev.preventDefault();seekTo(clock+(ev.key==='ArrowLeft'?-1:1));
    }else if(ev.code==='Space'&&!ev.target.closest('button')){
      ev.preventDefault();play();
    }
  });
  modal.addEventListener('close',()=>{if(!modal.open)stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause();});
  for(const b of stage.querySelectorAll('[data-zoom]'))b.onclick=()=>{
    map.scale(b.dataset.zoom==='reset'?1:map.zoom+(b.dataset.zoom==='less'?-.5:.5));draw();
  };
  stage.addEventListener('wheel',ev=>{
    ev.preventDefault();
    const r=stage.getBoundingClientRect();
    map.scale(map.zoom-Math.sign(ev.deltaY)*.25,ev.clientX-r.left,ev.clientY-r.top);
    draw();
  },{passive:false});
  stage.addEventListener('pointerdown',ev=>{
    if(ev.target.closest('button')||ev.button!==0||!ev.isPrimary)return;
    drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,left:map.x,top:map.y,moved:false};
    stage.setPointerCapture(ev.pointerId);
  });
  stage.addEventListener('pointermove',ev=>{
    if(!drag||ev.pointerId!==drag.id)return;
    const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
    if(Math.hypot(dx,dy)>4)drag.moved=true;
    if(drag.moved)map.pan(drag.left+dx,drag.top+dy);
  });
  stage.addEventListener('pointerup',ev=>{
    if(!drag||drag.id!==ev.pointerId)return;
    if(!drag.moved){
      const rect=$('#camera').getBoundingClientRect();
      selected=map.pick(ev.clientX-rect.left,ev.clientY-rect.top,selected);
      if(selected!==null)pause();
      draw();
    }
    drag=null;
  });
  stage.addEventListener('pointercancel',()=>{drag=null;});
  window.addEventListener('resize',()=>{
    if(map&&modal.open){map.scale(map.zoom);draw();}
  });
  root.Replay={open};
})(globalThis);
