(function(){
  'use strict';
  const $=s=>document.querySelector(s);
  const {isNode,isDoor,byId,display}=Plan;
  const board=$('#board'),viewport=$('#viewport'),dialog=$('#room-dialog'),form=$('#room-form');
  const key='opening15.draft.v1';
  let saved=null,storageError='',allowSave=true;
  try{
    const raw=localStorage.getItem(key);
    if(raw) saved=Plan.load(raw);
  }catch{
    allowSave=false;
    storageError='原草稿读取失败，已保留原数据。本次仅在内存中编辑。';
  }
  const history=Domain.history(saved||Plan.example());
  const draft=()=>history.current;
  const clone=()=>structuredClone(draft());
  let counter=Math.max(13,...draft().items.concat(draft().edges).map(o=>Number(o.id.slice(1))));
  function newId(prefix){
    const used=new Set([...draft().items,...draft().edges].map(o=>o.id));
    let id;
    do{
      counter=counter>=999999999999?1:counter+1;
      id=prefix+String(counter).padStart(2,'0');
    }while(used.has(id));
    return id;
  }
  let selection=saved?null:'P03',mode='place',source=null,adding=null,gesture=null,visible=true,zoom=1;
  let calculated=null,solution,issues,toastTimer,lastRun=null;
  const getItem=id=>byId(draft(),id);
  function toast(text,bad=false){
    const box=$('#toast');
    box.hidden=false;
    box.classList.toggle('error',bad);
    box.textContent=text;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>box.hidden=true,bad?4500:2300);
  }
  function guide(text='',bad=false){
    const el=$('#guide');
    if(!text&&adding) text=(isDoor(adding)?'移向场地边界，自动贴边':'单击落位 · R 旋转')+' · 0.25 m 吸附 · Esc 取消';
    if(!text&&mode==='link') text=source?'从「'+display(getItem(source))+'」连至下一站 · Esc 取消':'点选起点和终点，或从起点拖至终点';
    el.textContent=text;
    el.classList.toggle('error',bad);
    el.hidden=!text;
  }
  function save(){
    if(!allowSave)return;
    try{localStorage.setItem(key,JSON.stringify({version:2,...draft()}));}
    catch{toast('浏览器无法保存，当前修改仅保留在此窗口。',true);}
  }
  function compute(){
    const d=draft();
    if(d===calculated)return;
    calculated=d;
    solution=Routing.solve(d);
    issues=Domain.issues(d);
    for(const o of d.items){
      const a=solution.anchors[o.id];
      if(a?.error)issues.push({itemId:o.id,message:display(o)+' · '+a.error});
    }
    for(const e of d.edges){
      const p=solution.paths[e.id];
      if(p.error)issues.unshift({edgeId:e.id,message:View.pairName(d,e)+' 无法通行。'+p.error});
    }
  }
  function show(keep=false,editing=false){
    const d=draft();
    compute();
    $('#stale').hidden=!lastRun||lastRun.draft===d;
    $('#scene-name').textContent=d.name;
    $('#scene-name').title=d.name+' · '+d.width+' × '+d.height+' m';
    $('[data-act=undo]').disabled=!history.canUndo;
    $('[data-act=redo]').disabled=!history.canRedo;
    for(const n of ['place','link'])$('[data-act='+n+']').setAttribute('aria-pressed',String(mode===n));
    $('[data-act=toggle]').setAttribute('aria-pressed',String(visible));
    const status=$('#health');
    status.classList.toggle('error',!!issues.length);
    status.innerHTML=issues.length?View.icon('alert')+'不可运行 · '+issues.length+' 项':View.icon('check')+'通路正常 · '+d.edges.length+' 段';
    status.title=issues.length?issues.map(p=>p.message).join('\n'):'查看静态通路与分段长度';
    View.objects(d,selection,mode,source,issues);
    View.routes(d,solution,selection,visible,mode);
    Inspector.render(d,selection,solution,issues,keep,editing);
    guide();
  }
  function clearGesture(){
    gesture=adding=source=null;
    View.resetPreview();
    board.style.cursor='';
  }
  function cancel(){
    clearGesture();
    show(true);
  }
  function commit(next,id=selection,fit=false){
    const keep=selection===id;
    clearGesture();
    history.commit(next);
    selection=id;
    if(fit){zoom=1;View.fit(draft(),zoom,true);}
    show(keep);
    save();
  }
  function openDraft(next){
    visible=true;mode='place';
    counter=Math.max(counter,...next.items.concat(next.edges).map(o=>Number(o.id.slice(1))));
    // Even identical data selected twice needs fresh paths and a new viewport fit.
    calculated=null;
    const focus=next.items.length?null:'checks';
    commit(next,focus,true);
    $('#inspector').scrollTop=0;
  }
  function checkSplit(){
    const fields=Array.from(document.querySelectorAll('[data-percent]'));
    if(!fields.some(el=>el.value!==el.defaultValue))return true;
    if(!split()){
      toast('请先将分流比例补至 100% 并应用，或按 Esc 取消修改。',true);
      return false;
    }
    applySplit();
    return true;
  }
  function travel(action){
    const before=draft();
    clearGesture();
    history[action]();
    const d=draft();
    if(![...d.items,...d.edges].some(o=>o.id===selection)) selection=null;
    if(d.width!==before.width||d.height!==before.height){zoom=1;View.fit(d,zoom,true);}
    show();
    save();
  }
  function put(candidate,create=false){
    const problem=Domain.validateItem(draft(),candidate);
    if(problem){toast(problem,true);return false;}
    const d=clone();
    if(create)d.items.push(candidate);
    else d.items[d.items.findIndex(o=>o.id===candidate.id)]=candidate;
    const invalid=QueueSim.validate(d);
    if(invalid||d.items.length>2000){toast(invalid||'物件数量不能超过 2000。',true);return false;}
    commit(d,candidate.id);
    return true;
  }
  function choose(id){
    clearGesture();
    selection=id;
    if(draft().edges.some(e=>e.id===id))visible=true;
    show();
  }
  function rotate(angle){
    const o=adding||getItem(selection);
    if(!o)return;
    const turned=Plan.turn(draft(),o,angle??(o.angle+90)%360);
    if(adding){
      adding=turned;
      preview(turned);
    }else put(turned);
  }
  function remove(){
    if(!selection||selection==='checks')return;
    const d=clone();
    const err=Domain.remove(d,selection);
    if(!err)commit(d,null);
  }
  function startAdd(type,copy){
    clearGesture();
    mode='place';
    const d=draft(),id=newId('P');
    const n=d.items.filter(o=>o.type===type).length+1;
    const name=Plan.types[type].name+(n>1?' '+n:'');
    const o=copy?{...copy,id,name:copy.name+' 副本'}:Plan.make(type,id,0,0,{name});
    adding=Plan.at(d,o,d.width/2,isDoor(o)?d.height:d.height/2);
    selection=null;
    show();
    board.style.cursor='crosshair';
    board.focus({preventScroll:true});
    $('[data-tool="'+type+'"]')?.setAttribute('aria-pressed','true');
    preview(adding);
  }
  function preview(candidate){
    const problem=Domain.validateItem(draft(),candidate);
    View.preview(candidate,problem);
    const offset='X '+candidate.x+'　Y '+candidate.y+' m　·　吸附 0.25 m';
    guide(problem||offset+(isDoor(candidate)?'　·　贴边放置':'　·　Esc 取消'),!!problem);
  }
  function connect(a,b){
    const next=clone();
    if(next.edges.length>=4000){cancel();toast('连线数量不能超过 4000。',true);return;}
    const id=newId('L');
    const problem=Domain.connect(next,{id,from:a,to:b,percent:100});
    if(problem){cancel();toast(problem,true);return;}
    commit(next,id);
  }
  function startLink(id){
    clearGesture();
    if(getItem(id)?.type==='exit'){toast('出口不能作为起点。',true);show();return;}
    mode='link';visible=true;
    source=id;
    selection=id;
    show();
  }
  function setMode(m){
    clearGesture();
    mode=m;
    if(mode==='link')visible=true;
    show(true);
  }
  function split(){
    const fields=Array.from(document.querySelectorAll('[data-percent]'));
    const total=fields.reduce((sum,el)=>sum+el.valueAsNumber,0);
    const ok=fields.every(el=>el.valueAsNumber>0&&el.valueAsNumber<=100)&&Math.abs(total-100)<1e-8;
    const output=$('#sum');
    output.textContent=Number.isFinite(total)?'合计 '+Number(total.toFixed(6))+'%':'比例未填';
    output.classList.toggle('error',!ok);
    return ok?fields:null;
  }
  function applySplit(){
    const fields=split();
    if(!fields)return toast('每条分支的比例须大于 0，合计必须为 100%。',true);
    const next=clone();
    for(const el of fields)next.edges.find(e=>e.id===el.dataset.percent).percent=el.valueAsNumber;
    commit(next);
    toast('分流比例已更新。');
  }
  $('#inspector').addEventListener('input',ev=>{
    if(ev.target.hasAttribute('data-percent'))split();
  });
  $('#inspector').addEventListener('change',ev=>{
    const el=ev.target,o=getItem(selection);
    if(!el.name)return;
    const field=el.name;
    const value=field==='name'?el.value:el.valueAsNumber;
    const current=o||draft();
    if(value===current[field])return;
    const next=clone();
    if(o)byId(next,o.id)[field]=value;
    else if(['duration','seed','walkSpeed'].includes(field))next[field]=value;
    else return;
    const error=(o&&Domain.validateItem(draft(),byId(next,o.id)))||QueueSim.validate(next);
    if(error){
      el.value=current[field];toast(error,true);return;
    }
    // Keep the active control in place across focus changes within the panel.
    history.commit(next);
    el.defaultValue=el.value;
    save();
    show(true,true);
  });
  function menu(open){
    $('#scene-menu').hidden=!open;
    $('[data-act=scene]').setAttribute('aria-expanded',String(open));
  }
  function editRoom(create){
    form.dataset.create=String(create);
    const d=draft(),f=form.elements;
    $('#dialog-title').textContent=create?'从空白开始':'编辑场地';
    f.roomName.value=create?'新场地':d.name;
    f.roomWidth.value=create?12:d.width;f.roomHeight.value=create?8:d.height;
    $('#room-error').textContent='';
    $('#room-form [type=submit]').textContent=create?'创建场地':'应用修改';
    dialog.showModal();
    f.roomName.select();
  }
  form.addEventListener('submit',ev=>{
    ev.preventDefault();
    const create=form.dataset.create==='true',f=form.elements;
    const name=f.roomName.value.trim(),width=f.roomWidth.valueAsNumber,height=f.roomHeight.valueAsNumber;
    const next=create?Plan.defaults({name,width,height,items:[],edges:[]}):Plan.resize(draft(),width,height,name);
    const error=!name?'请填写场地名称。':Domain.validateRoom(next);
    if(error){$('#room-error').textContent=error;return;}
    if(create){
      try{Places.switchTo(next,'new');}
      catch(e){$('#room-error').textContent=e.message;return;}
    }else{visible=true;mode='place';commit(next,null,true);}
    dialog.close();
  });
  function trial(next,zeroWalk=false){
    const d=draft();
    if(next.seed!==d.seed||next.duration!==d.duration||next.walkSpeed!==d.walkSpeed)commit(next);
    const result=QueueSim.run(draft(),{zeroWalk});
    lastRun={draft:draft(),result,zeroWalk};
    $('#stale').hidden=true;
    return lastRun;
  }
  function openTable(session){
    Report.open({current:draft,trial,replay:openReplay},session);
  }
  function openReplay(session){
    Replay.open(session,openTable);
  }
  function act(which){
    const o=getItem(selection);
    if(['scene','new','edit-room','places','run','replay'].includes(which)&&!checkSplit())return;
    switch(which){
      case 'scene':menu($('#scene-menu').hidden);break;
      case 'new':case 'edit-room':cancel();editRoom(which==='new');break;
      case 'cancel-dialog':dialog.close();break;
      case 'places':cancel();Places.open();break;
      case 'replay':case 'run':
        cancel();
        if(issues.length){choose('checks');toast('请先补全连线与通路。'+issues[0].message,true);break;}
        try{
          const session=lastRun?.draft===draft()&&!lastRun.zeroWalk?lastRun:trial(draft());
          if(which==='replay')openReplay(session);
          else openTable(session);
        }catch(e){toast(e.message,true);}
        break;
      case 'checks':choose('checks');break;
      case 'place':case 'link':setMode(which);break;
      case 'toggle':visible=!visible;mode='place';cancel();break;
      case 'undo':case 'redo':travel(which);break;
      case 'delete':remove();break;
      case 'rotate':rotate();break;
      case 'copy':if(o)startAdd(o.type,o);break;
      case 'more':case 'fewer':if(o)put({...o,workers:o.workers+(which==='more'?1:-1)});break;
      case 'start-link':if(o)startLink(o.id);break;
      case 'save-split':applySplit();break;
      case 'minus':case 'plus':case 'fit':
        zoom=which==='fit'?1:Math.max(.5,Math.min(3,zoom+(which==='plus'?.25:-.25)));
        View.fit(draft(),zoom,true);show(true);break;
    }
  }
  function idAt(el){
    const node=el?.closest('[data-node],[data-item],[data-handle]');
    return node?.dataset.node||node?.dataset.item||node?.dataset.handle;
  }
  function edgeAt(el){
    const edge=el?.closest('[data-route],[data-edge]');
    return edge?.dataset.route||edge?.dataset.edge;
  }
  function inRoom(p){
    return p.x>=0&&p.y>=0&&p.x<=draft().width&&p.y<=draft().height;
  }
  function start(ev){
    if(ev.button!==0||$('dialog[open]')||!ev.isPrimary)return;
    if(!ev.target.closest('.scene'))menu(false);
    const tool=ev.target.closest('[data-tool]');
    if(!tool&&!ev.target.closest('#viewport'))return;
    const p=View.point(ev);
    if(!tool&&!ev.target.closest('#board')&&!adding&&!source){choose(null);return;}
    ev.preventDefault();
    document.activeElement?.blur();
    const id=idAt(ev.target),o=getItem(id);
    const g={x:ev.clientX,y:ev.clientY,id,drag:false,p,edge:edgeAt(ev.target),pointer:ev.pointerId};
    if(tool){
      startAdd(tool.dataset.tool);
      g.kind='palette';
    }else if(adding){g.kind='add';}
    else if(g.edge){g.kind='edge';}
    else if(mode==='link'){
      if(o&&!isNode(o)){toast('只有入口、服务台与出口可参与连线。',true);return;}
      if(!o){cancel();return;}
      g.kind='link';
    }else if(o){
      g.kind='move';
      g.offset={x:o.x+o.w/2-p.x,y:o.y+o.h/2-p.y};
    }else{choose(null);return;}
    gesture=g;
  }
  function move(ev){
    if($('dialog[open]'))return;
    const p=View.point(ev),g=gesture;
    if(g){
      if(g.pointer!==ev.pointerId)return;
      if(Math.hypot(ev.clientX-g.x,ev.clientY-g.y)>4)g.drag=true;
      if(!g.drag)return;
    }
    if(adding){
      if(inRoom(p)||g){
        adding=Plan.at(draft(),adding,p.x,p.y);
        preview(adding);
      }
    }else if(g?.kind==='move'){
      const o=getItem(g.id);
      $('[data-item="'+g.id+'"]')?.classList.add('moving');
      preview(Plan.at(draft(),o,p.x+g.offset.x,p.y+g.offset.y));
    }else if(g?.kind==='link'||source){
      const a=solution.anchors[source||g.id];
      if(a)View.rubber(a,p);
    }
  }
  function end(ev){
    const g=gesture;
    if(!g||ev.pointerId!==g.pointer)return;
    gesture=null;
    const p=View.point(ev);
    if(g.kind==='palette'&&!g.drag)return;
    if(g.kind==='add'||g.kind==='palette'){
      if(!inRoom(p)){cancel();toast('请在场地边界内落位。',true);return;}
      const candidate=Plan.at(draft(),adding,p.x,p.y);
      if(!put(candidate,true)){
        if(g.kind==='palette')cancel();
        else preview(candidate);
      }
    }else if(g.kind==='move'){
      if(!g.drag){choose(g.id);return;}
      const o=getItem(g.id);
      const candidate=Plan.at(draft(),o,p.x+g.offset.x,p.y+g.offset.y);
      if(!inRoom(isDoor(o)?{x:p.x+g.offset.x,y:p.y+g.offset.y}:p)){toast('已超出场地边界，恢复原位置。',true);cancel();}
      else if(!put(candidate))cancel();
    }else if(g.kind==='edge'){choose(g.edge);}
    else if(g.kind==='link'){
      const target=idAt(document.elementFromPoint(ev.clientX,ev.clientY));
      if(g.drag&&!target){cancel();toast('请将箭头拖到入口、服务台或出口上。',true);return;}
      if(g.drag||source)connect(source||g.id,target||g.id);
      else startLink(g.id);
    }
  }
  document.addEventListener('pointerdown',start);
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerup',end);
  for(const name of ['pointercancel','blur'])window.addEventListener(name,()=>{if(gesture)cancel();});
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button');
    if(!b||b.disabled)return;
    if(b.dataset.act!=='scene')menu(false);
    if(b.dataset.act)act(b.dataset.act);
    else if(b.dataset.template!==undefined){
      try{Places.switchTo(Scenes.list()[Number(b.dataset.template)],'template');}
      catch(e){toast(e.message,true);}
    }
    else if(b.dataset.angle)rotate(Number(b.dataset.angle));
    else if(b.dataset.select)choose(b.dataset.select);
    else if(ev.detail===0){
      if(b.dataset.tool)startAdd(b.dataset.tool);
      else if(edgeAt(b))choose(edgeAt(b));
      else if(idAt(b)){
        const id=idAt(b);
        if(mode!=='link')choose(id);
        else if(isNode(getItem(id)))source?connect(source,id):startLink(id);
      }
    }
  });
  document.addEventListener('keydown',ev=>{
    if($('dialog[open]'))return;
    const input=ev.target.matches('input');
    if(ev.key==='Escape'){
      menu(false);
      if(input)ev.target.value=ev.target.defaultValue;
      document.activeElement?.blur();
      cancel();return;
    }
    if(input){if(ev.key==='Enter')ev.target.blur();return;}
    const cmd=ev.ctrlKey||ev.metaKey,k=ev.key.toLowerCase();
    if(cmd&&['z','y','d'].includes(k)){
      ev.preventDefault();
      act(k==='d'?'copy':(ev.shiftKey||k==='y')?'redo':'undo');return;
    }
    if(cmd||ev.altKey)return;
    if(adding&&ev.key==='Enter'){
      ev.preventDefault();put(adding,true);return;
    }
    if(gesture)return;
    if(k==='r')rotate();
    else if(k==='l')setMode('link');
    else if(k==='v')setMode('place');
    else if(k==='delete'||k==='backspace'){ev.preventDefault();remove();}
    else if(k.startsWith('arrow')){
      const o=adding||getItem(selection);
      if(!o)return;
      ev.preventDefault();
      const x=o.x+o.w/2+(k==='arrowright'?.25:k==='arrowleft'?-.25:0);
      const y=o.y+o.h/2+(k==='arrowdown'?.25:k==='arrowup'?-.25:0);
      const next=Plan.at(draft(),o,x,y);
      if(adding){adding=next;preview(adding);}else put(next);
    }
  });
  View.init();
  Places.init({current:draft,open:openDraft,rename:name=>commit({...draft(),name}),toast});
  View.resetPreview();
  View.fit(draft(),zoom,true);
  show();
  if(storageError)toast(storageError,true);
  viewport.addEventListener('scroll',View.rulers,{passive:true});
  new ResizeObserver(()=>{View.fit(draft(),zoom);show(true);}).observe(viewport);
})();
