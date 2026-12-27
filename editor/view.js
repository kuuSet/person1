(function () {
  'use strict';
  const $=s=>document.querySelector(s);
  const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    pause:'M8 5v14m8-14v14',
    back:'M6 5v14m12-13L9 12l9 6Z',
    forward:'M18 5v14M6 6l9 6-9 6Z',
    return:'M20 12H4m7-7-7 7 7 7',
    ledger:'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16',
    heat:'M21 11c-1-7-7-9-11-6-3 2-8 2-8 8 0 5 5 8 10 7s10-2 9-9Zm-4 0c1 5-6 6-9 5-4-2-1-5 2-6s6-4 7 1Z',
    find:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
    folder:'M3 5h6l2 3h10v12H3z M3 11h18',
    save:'M3 3h14l4 4v14H3zM8 3v6h8V3M7 21v-8h10v8',
    run:'M6 4l13 8-13 8Z',
    upload:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    plus:'M4 12h16 M12 4v16',minus:'M4 12h16',down:'m6 9 6 6 6-6',
    pointer:'M4 3l16 8-7 2-3 8Z',link:'M8 5H5a3.5 3.5 0 0 0 0 7h13a3.5 3.5 0 0 1 0 7H6m8-18 4 4-4 4m4-4H7 M6 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    undo:'m8 5-5 5 5 5M3 10h10q8 0 8 9',redo:'m16 5 5 5-5 5m5-5H11q-8 0-8 9',
    check:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M7.5 12l3 3 6-6',
    alert:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M12 7v6m0 4v-.2',
    shop:'M4 12v9h16v-9M2 8l2-5h16l2 5M2 8a3.33 3.33 0 0 0 6.66 0 3.34 3.34 0 0 0 6.68 0A3.33 3.33 0 0 0 22 8M9 21v-6h6v6',
    box:'M2 7 12 2 22 7 12 12ZM2 7v10l10 5 10-5V7M12 12v10',
    sliders:'M2 5h4m5 0h11M2 12h11m5 0h4M2 19h4m5 0h11 M11 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M11 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    edit:'m3 21 1-5L17 3l4 4L8 20zm11-15 4 4',
    rotate:'M20 9a8.5 8.5 0 1 0-.5 8 M20 3v6h-6',
    copy:'M9 8h12v13H9zM5 16H3V3h12v2',
    delete:'M3 6h18m-16 0 1 15h12l1-15M9 6V3h6v3M10 10v7m4-7v7',
    fit:'M3 8V3h5m8 0h5v5M8 21H3v-5m18 0v5h-5',arrow:'M12 21V3m-7 7 7-7 7 7',
    clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0 M12 6v6l4 2',
    next:'m9 6 6 6-6 6', close:'M5 5l14 14M19 5 5 19'
  };
  const icon=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const source=(o,iso=false)=>{
    const key=o.skin||Plan.types[o.type].image;
    if(!iso)return 'editor/assets/'+key+'.png';
    if(['service','door','wall','column'].includes(key))return 'editor/assets/iso-'+key+'.png';
    return '_art/'+(key.startsWith('table')?'table':key.startsWith('plant')?'plant':key==='back'?'machine':key)+'.png';
  };
  function init(){
    document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
    $('#tools').innerHTML=Object.keys(Plan.types).filter(t=>t!=='fixture').map(type=>{
      const door=Plan.isDoor({type});
      return `<button data-tool="${type}"><div class="mini"><img alt="" draggable="false" src="${source({type},true)}">${door?icon('arrow'):''}</div>${type==='service'?'通用服务台':Plan.types[type].name}</button>`;
    }).join('');
  }
  let unit=64;
  const board=$('#board'),viewport=$('#viewport');
  const px=n=>n*unit;
  const position=(x,y)=>`left:${px(x)}px;top:${px(y)}px;`;
  const frame=o=>position(o.x,o.y)+`width:${px(o.w)}px;height:${px(o.h)}px;`;
  function fit(d,zoom,center=false){
    const W=viewport.clientWidth,H=viewport.clientHeight;
    unit=Math.min((W-78)/(d.width+.75),(H-124)/(d.height+.75),120)*zoom;
    unit=Math.max(5,unit);
    const width=px(d.width),height=px(d.height);
    const pw=Math.max(W,width+px(.75)+78),ph=Math.max(H,height+px(.75)+124);
    $('#paper').style.cssText=`width:${pw}px;height:${ph}px;`;
    board.style.cssText=`--m:${unit}px;width:${width}px;height:${height}px;left:${(pw-width)/2}px;top:${(ph-height)/2-14}px;`;
    if(center){viewport.scrollLeft=(pw-W)/2;viewport.scrollTop=(ph-H)/2;}
    $('#scale').textContent=Math.round(zoom*100)+'%';
    rulers();
  }
  function rulers(){
    const v=viewport.getBoundingClientRect(),b=board.getBoundingClientRect();
    for(const vertical of [false,true]){
      const origin=vertical?b.top-v.top:b.left-v.left;
      const side=vertical?'top':'left',limit=vertical?v.height:v.width;
      const major=unit<16?5:unit<36?2:1;
      let html='';
      for(let i=Math.ceil(-origin/px(major)*8);i<(limit-origin)/px(major)*8;i++){
        const a=origin+px(i*major/8);
        if(a<0||a>limit) continue;
        html+=`<b class="${i%8?'':'major'}" style="${side}:${a}px"></b>`;
        if(!(i%8)&&a>8&&a<limit-10)html+=`<span style="${side}:${a}px">${i*major/8}</span>`;
      }
      $(vertical?'#rulerY':'#rulerX').innerHTML=html;
    }
  }
  function sprite(o){
    const quarter=o.angle%180;
    const face=o.angle-(o.type==='service'?180:0);
    const w=px(quarter?o.h:o.w),h=px(quarter?o.w:o.h);
    return `<img alt="" draggable="false" src="${source(o)}" style="width:${w}px;height:${h}px;transform:translate(-50%,-50%) rotate(${face}deg)">`;
  }
  function walls(d,container=$('#walls')){
    container.innerHTML=`<i class="win left"></i><i class="win right"></i><i class="win bottom"></i>`+
      d.items.filter(Plan.isDoor).map(o=>{
        const horizontal=o.angle%180===0;
        const x=o.x+(o.angle===90?-.39:o.angle===270?.5:0);
        const y=o.y+(o.angle===180?-.39:o.angle===0?.5:0);
        return `<i class="threshold" style="${frame({x,y,w:horizontal?o.w:.39,h:horizontal?.39:o.h})}"></i>`;
      }).join('');
  }
  // Reuse the editor's scale-aware materials without cloning its controls or IDs.
  function floor(host,d,metres){
    const previous=unit;
    unit=metres;
    try{
      host.style.setProperty('--m',unit+'px');
      host.innerHTML='<div class="floor"></div>'+d.items.map(o=>
        `<div class="piece ${o.type}" style="${frame(o)}">${sprite(o)}</div>`).join('');
      walls(d,host.firstElementChild);
    }finally{unit=previous;}
  }
  function objects(d,selected,mode,sourceId,issues){
    walls(d);
    $('#objects').innerHTML=d.items.map(o=>{
      const node=Plan.isNode(o);
      const problem=issues.some(p=>p.itemId===o.id);
      const title=esc(Plan.display(o)+' · '+o.id);
      return `<button class="piece ${o.type} ${node?'node':''} ${sourceId===o.id?'from':''} ${problem?'problem':''}" data-item="${o.id}" title="${title}" aria-label="${title}" aria-pressed="${selected===o.id}" style="${frame(o)}">${sprite(o)}</button>`;
    }).join('');
    const o=Plan.byId(d,selected);
    $('#focus').innerHTML=o?`<div class="outline" data-handle="${o.id}" style="${frame(o)}"><b></b><b></b><b></b><b></b>
        <span class="direction d${o.angle}"></span></div>`:'';
    board.classList.toggle('linking',mode==='link');
    document.querySelectorAll('[data-tool]').forEach(el=>el.setAttribute('aria-pressed',String(o?.type===el.dataset.tool)));
  }
  const strLength=p=>p.error?'不通':p.length+' m';
  const pairName=(d,e)=>Plan.display(Plan.byId(d,e.from))+' → '+Plan.display(Plan.byId(d,e.to));
  function segmentLabel(points){
    let max=-1,seg;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],distance=Math.hypot(a.x-b.x,a.y-b.y);
      if(distance>max){max=distance;seg={a,b};}
    }
    return seg;
  }
  // Keep length badges away from objects, terminal markers and other badges.
  function badgePosition(d,anchors,used,x,y,vertical,w){
    const candidates=vertical?[[w/2+12,0],[-w/2-12,0]]:[[0,-22],[0,22]];
    for(let i=1;i<=6;i++){
      for(const sign of [-1,1])for(const side of [-1,1]){
        candidates.push([sign*(w/2+12),side*i*28],[sign*i*28,side*22]);
      }
    }
    let best=null,min=Infinity;
    for(const [dx,dy] of candidates){
      const a=Math.max(0,Math.min(px(d.width),x+dx)),b=Math.max(0,Math.min(px(d.height),y+dy));
      const near=Object.values(anchors).some(q=>Math.abs(px(q.x)-a)<w/2+10&&Math.abs(px(q.y)-b)<23);
      const clash=used.some(j=>Math.abs(j.x-a)<(w+j.w)/2+4&&Math.abs(j.y-b)<28);
      const onItem=d.items.some(o=>a+w/2>px(o.x)&&a-w/2<px(o.x+o.w)&&b+13>px(o.y)&&b-13<px(o.y+o.h));
      const cost=1000*clash+500*near+140*onItem+Math.hypot(a-x,b-y);
      if(cost<min){min=cost;best={x:a,y:b,w};}
      if(!near&&!clash&&!onItem)break;
    }
    used.push(best);
    return best;
  }
  function routes(d,result,selected,visible,mode){
    const {anchors,paths}=result;
    let edges='',labels='',dots='';
    const used=[];
    const chosen=d.edges.find(e=>e.id===selected);
    const failedIds=new Set(d.edges.filter(e=>paths[e.id].error&&!anchors[e.from].error&&!anchors[e.to].error).flatMap(e=>[e.from,e.to]));
    if(visible)for(const e of [...d.edges].sort((a,b)=>Number(a.id===selected)-Number(b.id===selected))){
      const p=paths[e.id],s=anchors[e.from],t=anchors[e.to];
      const isSelected=selected===e.id;
      const valid=p.points.length>1;
      const {a,b}=valid?segmentLabel(p.points):{a:s,b:t};
      const vertical=a.x===b.x;
      const title=esc(pairName(d,e)+' · '+(p.error||strLength(p)));
      if(valid){
        const coords=p.points.map(q=>px(q.x)+','+px(q.y)).join(' ');
        const ax=px(.23*a.x+.77*b.x),ay=px(.23*a.y+.77*b.y);
        const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
        const size=Math.min(1,px(Math.hypot(a.x-b.x,a.y-b.y))*.025,unit*.045);
        edges+=`<g class="route ${isSelected?'active':''}" data-route="${e.id}">
          <polyline points="${coords}" class="halo"/><polyline points="${coords}"/>
          <path transform="translate(${ax} ${ay}) rotate(${angle}) scale(${size})" d="M-10 -7L0 0-10 7"/>
          <polyline class="hit" points="${coords}"><title>${title}</title></polyline></g>`;
      }
      const fork=d.edges.some(z=>z!==e&&z.from===e.from);
      const {x,y}=badgePosition(d,anchors,used,px((a.x+b.x)/2),px((a.y+b.y)/2),vertical,p.error?164:fork?110:65);
      labels+=`<button class="length ${p.error?'bad':''}" data-edge="${e.id}" title="${title}" aria-label="${title}" aria-pressed="${isSelected}" style="left:${x}px;top:${y}px">${p.error?'不通 · '+esc(pairName(d,e)):strLength(p)}${fork?' · '+e.percent+'%':''}</button>`;
    }
    for(const o of d.items.filter(Plan.isNode)){
      const q=anchors[o.id],door=Plan.isDoor(o);
      const title=esc(Plan.display(o)+' · '+(door?'内侧落点':'接待点')+' ('+q.x+', '+q.y+') m'+(q.error?' · '+q.error:''));
      const dx=[0,1,0,-1][o.angle/90],dy=[-1,0,1,0][o.angle/90];
      const above=o.angle!==0&&px(o.y)>38&&!d.items.some(f=>f!==o&&
        f.x<o.x+o.w&&f.x+f.w>o.x&&f.y<o.y&&px(o.y-f.y-f.h)<41);
      const sideDoor=door&&dx!==0;
      const pos=sideDoor?{x:px(o.x+o.w/2)+dx*10,y:px(o.y)-24}:
        door?{x:px(o.x+o.w/2),y:px(o.y+o.h/2)-dy*unit*.37}:
        {x:px(o.x+o.w/2),y:above?px(o.y)-24:px(o.y+o.h/2)};
      const active=chosen&&(chosen.from===o.id||chosen.to===o.id);
      const text=esc(Plan.display(o));
      if(visible||o.id===selected) dots+=`<button data-node="${o.id}" class="anchor ${failedIds.has(o.id)||q.error?'bad':''} ${active?'active':''}" style="${position(q.x,q.y)}" title="${title}" aria-label="${title}"></button>`;
      dots+=`<button data-node="${o.id}" class="caption ${door?'door':''} ${active?'active':''}" title="${title}" style="left:${pos.x}px;top:${pos.y}px;max-width:${sideDoor?104:Math.max(96,Math.min(168,px(o.w)-6))}px">${text}</button>`;
    }
    $('#lines').innerHTML=`<svg class="paths" width="100%" height="100%"><defs>
      <marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path fill="#008b80" d="M0 0L10 5L0 10L2 5Z"/></marker>
      </defs>${edges}<path id="rubber" marker-end="url(#head)"/></svg>${labels}${dots}`;
  }
  function preview(o,error){
    $('#snap').hidden=false;
    $('#ghost').innerHTML=`<div class="proposal ${error?'bad':''}" style="${frame(o)}">${sprite(o)}</div>`;
  }
  function resetPreview(){
    $('#snap').hidden=true;
    $('#ghost').replaceChildren();
    $('[data-item].moving')?.classList.remove('moving');
    $('#rubber')?.removeAttribute('d');
  }
  function rubber(anchor,p){
    const line=$('#rubber');
    if(line)line.setAttribute('d',`M${px(anchor.x)} ${px(anchor.y)} L${px(p.x)} ${px(p.y)}`);
  }
  function point(ev){
    const rect=board.getBoundingClientRect();
    return {x:(ev.clientX-rect.left)/unit,y:(ev.clientY-rect.top)/unit};
  }
  globalThis.View={init,fit,rulers,objects,routes,preview,resetPreview,rubber,point,source,icon,esc,strLength,pairName,floor};
})();
