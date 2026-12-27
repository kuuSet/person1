(function(){
  'use strict';
  const $=s=>document.querySelector(s);
  const {esc,icon}=View;
  const modal=$('#places'),naming=$('#name-dialog'),file=$('#import-file');
  const store=LocalPlans.create({
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value)
  });
  let editor,rows=[],request,readToken=0;
  function download(d){
    const data=new Blob([Plan.serialize(d)],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(data);
    const a=document.createElement('a');
    a.download=d.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,100)+'-v2.json';
    a.href=url;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function error(message){
    $('#places-error').textContent=message;
  }
  function button(key,text,i,primary=false){
    return `<button data-place="${key}" class="${primary?'primary':''}">${i?icon(i):''}${text}</button>`;
  }
  function tile(d,i){
    const current=i===undefined;
    const issue=Domain.issues(d).length>0||Object.values(Routing.solve(d).paths).some(p=>p.error);
    return `<div class="place-row" data-row="${current?'current':i}">
      ${Scenes.thumbnail(d)}
      <div class="place-info"><strong title="${esc(d.name)}">${esc(d.name)}</strong>
      <small>${d.width} × ${d.height} m　·　${d.items.length} 件物品${issue?'　<span class="error">待补项</span>':''}</small></div>
      <div class="place-actions">${current?
        button('export','导出 JSON','download')+button('save','保存草稿','save',true):
        button('rename','重命名')+button('copy','复制')+button('export','导出')+button('open','打开','next')}</div></div>`;
  }
  function refresh(){
    error('');
    $('#current-place').innerHTML='<div class="section-title">当前画布</div>'+tile(editor.current());
    try{rows=store.list();}catch(e){rows=[];error(e.message);}
    $('#places-count').textContent=rows.length;
    $('#places-list').innerHTML=rows.map(tile).join('')||'<p class="empty">还没有本地草稿。未连完的场地也可以保存。</p>';
  }
  function open(){
    refresh();
    modal.showModal();
  }
  function switchTo(d,kind){
    const {incoming,backup}=store.transition(editor.current(),d,kind);
    const message=backup?'切换前已保留「'+backup+'」':kind==='import'?'已导入独立草稿「'+incoming.name+'」':'';
    modal.close();
    editor.open(incoming);
    if(message)editor.toast(message);
  }
  function promptName(action,target){
    request={action,target};
    $('#name-title').textContent={save:'保存本地草稿',copy:'复制为独立副本',rename:'重命名草稿'}[action];
    $('#name-form [type=submit]').textContent=action==='copy'?'创建副本':'保存';
    const name=$('#name-form input');
    name.value=action==='copy'?LocalPlans.unique(rows,target.name+' 副本'):target.name;
    $('#name-error').textContent='';
    naming.showModal();
    name.select();
  }
  $('#name-form').addEventListener('submit',ev=>{
    ev.preventDefault();
    const {action,target}=request;
    const name=$('#name-form input').value.trim();
    try{
      if(!name)throw Error('请填写场地名称。');
      const prior=rows.find(d=>d.name===name);
      if(action==='rename'){
        const current=store.same(target,editor.current());
        const renamed=store.rename(target,name);
        if(current)editor.rename(renamed.name);
      }else{
        if(prior&&action==='copy')throw Error('副本需使用独立的名称。');
        if(prior&&!window.confirm('覆盖已保存的「'+name+'」？原草稿将被替换。'))return;
        const saved=store.put({...target,name},prior);
        if(action==='save'&&name!==editor.current().name)editor.rename(saved.name);
      }
      naming.close();
      refresh();
      $('#places-list').scrollTop=0;
    }catch(e){$('#name-error').textContent=e.message;}
  });
  modal.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-place]');
    if(!b)return;
    const action=b.dataset.place;
    const which=b.closest('[data-row]')?.dataset.row;
    const target=which==='current'?editor.current():rows[Number(which)];
    try{
      error('');
      if(action==='import'){file.value='';file.click();}
      else if(action==='open')switchTo(target,'open');
      else if(action==='export')download(target);
      else promptName(action,target);
    }catch(e){error(e.message);}
  });
  modal.addEventListener('close',()=>{readToken++;});
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];
    if(!selected)return;
    const token=++readToken;
    try{
      if(selected.size>Plan.maxBytes)throw Error('文件超过 2 MiB。');
      const raw=await selected.text();
      if(token!==readToken||!modal.open||naming.open)return;
      const incoming=Plan.parse(raw);
      switchTo(incoming,'import');
    }catch(e){if(token===readToken)error('未导入，现有画布已保留。'+e.message);}
  });
  function init(api){
    editor=api;
    $('#templates').innerHTML=Scenes.list().map((d,i)=>{
      const entries=d.items.filter(o=>o.type==='entry').length;
      const exits=d.items.filter(o=>o.type==='exit').length;
      return `<button data-template="${i}">${Scenes.thumbnail(d)}
        <div><strong>${esc(d.name)}</strong><small>${entries} 入口 · ${exits} 出口　${d.width} × ${d.height} m</small></div>${icon('next')}</button>`;
    }).join('');
    document.addEventListener('click',ev=>ev.target.closest('[data-close]')?.closest('dialog').close());
  }
  globalThis.Places={init,open,switchTo};
})();
