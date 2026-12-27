(function(){
  'use strict';
  const $=s=>document.querySelector(s);
  const {icon,esc}=View;
  const modal=$('#report'),form=$('#run-options'),content=$('#report-content'),error=$('#run-error');
  const stateLabel={exited:'已离场',walking:'行走中',waiting:'等待中',serving:'办理中'};
  const eventLabel={arrival:'到达',wait:'进入队列',start:'开始办理',finish:'办理完成',next:'下一站',exit:'离场',walk:'出发',reach:'抵达'};
  const visitorNo=id=>'V'+String(id).padStart(4,'0');
  const pageSize=40;
  let editor,result,items,selected=0,page=0,session;
  function time(t){
    const seconds=Math.round(t);
    return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  }
  const label=id=>esc(items.get(id).name);
  function waitTotal(v){
    let wait=0;
    for(const e of v.events)if(e.kind==='start')wait+=e.wait;
    if(v.status==='waiting')wait+=result.cutoff-v.events.at(-1).time;
    return Math.round(wait);
  }
  function detail(){
    const v=result.visitors[selected];
    if(!v){$('#trace').innerHTML='<p class="empty">暂无访客记录。</p>';return;}
    const events=v.events.map(e=>{
      const item=items.get(e.node);
      const exhibit=item.role==='exhibit';
      let text=eventLabel[e.kind];
      if(exhibit&&e.kind==='start')text='开始驻留';
      if(exhibit&&e.kind==='finish')text='驻留结束';
      let place=label(e.node);
      let note='';
      if(e.kind==='next'||e.kind==='walk'){
        place=label(e.node)+' → '+label(e.to);
        if(e.roll!==undefined)note='分支 '+e.percent+'% · 抽样值 '+Number(e.roll.toFixed(5))+'%';
        if(e.kind==='walk'){
          const path=e.points.map(p=>'('+p.x+', '+p.y+')').join(' → ');
          note=`<details><summary>${e.length} m · ${Math.round(e.end-e.time)} 秒 · ${e.end>result.cutoff?'预计':''}${time(e.end)} 抵达</summary>${e.edge} · 路径坐标（米）<br>${path}</details>`;
        }
      }
      if(e.worker)note=(exhibit?'名额 ':'工位 ')+e.worker;
      if(e.kind==='start')note+=' · 已等 '+Math.round(e.wait)+' 秒';
      return `<tr><td>${time(e.time)}</td><td>${text}</td><td title="${e.node}${e.to?' → '+e.to:''}">${place}${note?'<small>'+note+'</small>':''}</td></tr>`;
    }).join('');
    $('#trace').innerHTML=`<div class="table-head"><h3>${visitorNo(v.id)} · 事件记录</h3><span>${v.events.length} 条</span></div>
      <div class="scroll-table"><table aria-label="逐人事件记录"><thead><tr><th>分:秒</th><th>事件</th><th>位置与明细</th></tr></thead>
      <tbody>${events}</tbody></table></div>`;
  }
  function table(){
    const list=result.visitors;
    const pages=Math.max(1,Math.ceil(list.length/pageSize));
    const rows=list.slice(page*pageSize,(page+1)*pageSize).map(v=>{
      const line=`<tr data-visitor="${v.id}" aria-selected="${v.id===selected+1}">
        <td><button>${visitorNo(v.id)}</button></td>
        <td><span class="cell-name" title="${v.entry}">${label(v.entry)}</span></td>
        <td>${time(v.arrival)}</td><td>${waitTotal(v)} s</td>
        <td class="status-${v.status}">${v.status==='serving'&&items.get(v.node).role==='exhibit'?'驻留中':stateLabel[v.status]}</td></tr>`;
      return line;
    }).join('');
    $('#people').innerHTML=`<div class="table-head"><h3>逐人事件表</h3>
        ${list.length?`<form id="lookup"><input aria-label="按访客编号定位" type="search" placeholder="访客编号" maxlength="8" autocomplete="off">
          <button type="submit" aria-label="定位访客">${icon('find')}</button></form>`:''}
        <div class="paging"><button aria-label="上一页" data-page="-1" ${page===0?'disabled':''}>${icon('next')}</button>
        <span>${page+1} / ${pages}</span>
        <button aria-label="下一页" data-page="1" ${page===pages-1?'disabled':''}>${icon('next')}</button></div></div>
      <div class="scroll-table"><table aria-label="访客列表"><thead><tr><th>编号</th><th>入口</th><th>到达</th><th>累计等待</th><th>截止状态</th></tr></thead>
      <tbody>${rows}</tbody></table>${list.length?'':'<p class="empty">截止时刻尚无人到达。</p>'}</div>`;
    detail();
  }
  function showCounts(){
    const {planned,arrived,pending,walking=0,waiting,serving,exited}=result.counts;
    const balanced=planned===pending+arrived&&arrived===walking+waiting+serving+exited;
    const metric=(title,n)=>`<div><span>${title}</span><strong>${n}</strong></div>`;
    content.innerHTML=`<div class="reconcile">
      <div class="table-head"><h3>人数核对 <span>截至 ${time(result.cutoff)}</span></h3>
        <b class="${balanced?'matched':'error'}">${icon(balanced?'check':'alert')}${balanced?'人数一致':'人数不一致'}</b></div>
      <div class="counts">${metric('计划',planned)}<i>−</i>${metric('未到达',pending)}<i>=</i>${metric('已到达',arrived)}<i>=</i>
      ${session.zeroWalk?'':metric('行走中',walking)+'<i>+</i>'}${metric('等待中',waiting)}<i>+</i>${metric('办理中',serving)}<i>+</i>${metric('已离场',exited)}</div></div>
      <div class="results"><div id="people"></div><div id="trace"></div></div>`;
    table();
  }
  function run(existing){
    error.textContent='';
    content.replaceChildren();
    try{
      const d={...editor.current(),duration:form.elements.duration.valueAsNumber,seed:form.elements.seed.valueAsNumber,walkSpeed:form.elements.walkSpeed.valueAsNumber};
      const invalid=QueueSim.validate(d);
      if(invalid)throw Error(invalid);
      session=existing||editor.trial(d,form.elements.zeroWalk.checked);
      result=session.result;
      items=new Map(d.items.map(o=>[o.id,o]));
      selected=existing?.resume?.id?existing.resume.id-1:0;
      page=Math.floor(selected/pageSize);
      showCounts();
      $('#go-replay').disabled=false;
    }catch(e){error.textContent=e.message;$('#go-replay').disabled=true;}
  }
  function open(api,existing){
    editor=api;
    const d=editor.current();
    $('#run-name').textContent=d.name;
    form.elements.duration.value=d.duration;
    form.elements.seed.value=d.seed;
    form.elements.walkSpeed.value=d.walkSpeed;
    form.elements.zeroWalk.checked=!!existing?.zeroWalk;
    form.elements.walkSpeed.disabled=form.elements.zeroWalk.checked;
    modal.showModal();
    run(existing);
  }
  content.addEventListener('click',ev=>{
    const row=ev.target.closest('[data-visitor]'),p=ev.target.closest('[data-page]');
    if(row){
      selected=Number(row.dataset.visitor)-1;
      $('#people [aria-selected=true]')?.setAttribute('aria-selected','false');
      row.setAttribute('aria-selected','true');
      detail();
    }else if(p){
      page+=Number(p.dataset.page);
      selected=page*pageSize;
      table();
    }
  });
  content.addEventListener('submit',ev=>{
    if(ev.target.id!=='lookup')return;
    ev.preventDefault();
    const field=ev.target.querySelector('input');
    const raw=field.value.trim().replace(/^v/i,'');
    const id=Number(raw);
    if(!/^\d+$/.test(raw)||id<1||id>result.visitors.length){
      field.setCustomValidity('请输入 1 至 '+result.visitors.length+' 的到达编号。');
      field.reportValidity();
      return;
    }
    selected=id-1;
    page=Math.floor(selected/pageSize);
    table();
    $('#people [aria-selected=true] button').focus();
  });
  content.addEventListener('input',ev=>ev.target.setCustomValidity(''));
  form.addEventListener('input',()=>{
    error.textContent='参数有变动，点击“重新试跑”后应用。';
    form.elements.walkSpeed.disabled=form.elements.zeroWalk.checked;
    $('#go-replay').disabled=true;
    content.replaceChildren();
  });
  form.addEventListener('submit',ev=>{ev.preventDefault();run();});
  $('#go-replay').addEventListener('click',()=>{
    modal.close();
    editor.replay(session);
  });
  modal.addEventListener('close',()=>{result=items=session=null;content.replaceChildren();});
  globalThis.Report={open};
})();
