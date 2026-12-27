(function(){
  'use strict';
  const {icon,esc,pairName,strLength}=View;
  const {display,byId}=Plan;
  const names=['上','右','下','左'];
  const input=(name,value,label,attrs='',suffix='')=>`<label>${label}<span class="input"><input name="${name}" value="${esc(value)}" ${attrs}>${suffix?'<em>'+suffix+'</em>':''}</span></label>`;
  const action=(name,label,ico=name,cls='')=>`<button class="${cls}" data-act="${name}" title="${label}">${icon(ico)}${label}</button>`;
  const heading=(name,i='sliders',id='')=>`<h2>${icon(i)}${name}<small>${esc(id)}</small></h2>`;
  function card(d,e,result){
    const p=result.paths[e.id];
    return `<button class="edge-row ${p.error?'error':''}" data-select="${e.id}"><span>${esc(pairName(d,e))}</span><b>${strLength(p)}</b>${icon('next')}</button>`;
  }
  function branches(d,id){
    const out=d.edges.filter(e=>e.from===id);
    if(out.length<2)return '';
    return `<section class="split"><h3>分流比例</h3>
      ${out.map(e=>`<label><span>${esc(display(byId(d,e.to)))}</span>
        <span class="input"><input type="number" step="any" min="0" max="100" value="${e.percent}" data-percent="${e.id}"><em>%</em></span></label>`).join('')}
      <footer><output id="sum">合计 100%</output><button data-act="save-split" class="primary">应用比例</button></footer></section>`;
  }
  function problemList(issues){
    if(!issues.length)return '';
    return `<div class="alerts">${issues.map(issue=>{
      const target=issue.edgeId||issue.itemId;
      return `<button ${target?'data-select="'+target+'"':'disabled'}>${icon('alert')}<span>${esc(issue.message)}</span></button>`;
    }).join('')}</div>`;
  }
  function facts(o,p){
    const isDoor=Plan.isDoor(o);
    const geom=(name,label,disabled=false,min=0)=>input(name,o[name],label,
      `type="number" step=".25" min="${min}" ${disabled?'disabled':''}`,'m');
    return `<section class="geometry"><h3>位置与尺寸</h3>
      <div class="pair">${geom('x','X',isDoor&&o.angle%180!==0)}${geom('y','Y',isDoor&&o.angle%180===0)}</div>
      <div class="pair">${geom('w','宽度',isDoor&&o.angle%180!==0,.25)}${geom('h','纵深',isDoor&&o.angle%180===0,.25)}</div>
      <small>以场地左上角为原点，按 0.25 m 吸附</small></section>
      ${p?`<p class="point ${p.error?'error':''}">${isDoor?'内侧落点':'接待点'}　(${p.x}, ${p.y}) m</p>`:''}`;
  }
  function piece(d,o,result,issues){
    const dir=o.angle/90;
    const node=Plan.isNode(o);
    const capacity=o.role==='exhibit'?'同时接待人数':'并行工位';
    const edges=d.edges.filter(e=>e.from===o.id||e.to===o.id);
    const panel=heading('组件属性','sliders',o.id)+`
      <div class="preview"><img alt="" src="${View.source(o,true)}"></div>
      <div class="actions">${action('rotate','旋转')+action('copy','复制')+action('delete','删除','delete','danger')}</div>
      ${problemList(issues.filter(p=>p.itemId===o.id))}
      ${input('name',o.name,'名称','autocomplete="off"')}
      ${o.type==='entry'?`<section class="arrival"><h3>到达设置</h3>
        ${input('firstArrival',o.firstArrival,'首位到达时间','type="number" min="0" max="86400" step=".001"','秒')}
        ${input('interval',o.interval,'到达间隔','type="number" min=".001" max="86400" step=".001"','秒')}
        ${input('total',o.total,'总人数','type="number" min="0" max="10000" step="1"','人')}
        </section>`:''}
      ${o.type==='service'?`<div class="field">${capacity}<span class="stepper">
        <button data-act="fewer" aria-label="减少工位" ${o.workers===1?'disabled':''}>${icon('minus')}</button>
        <input type="number" name="workers" min="1" step="1" aria-label="${capacity}" value="${o.workers}">
        <button data-act="more" aria-label="增加工位">${icon('plus')}</button></span></div>
        ${input('seconds',o.seconds,o.role==='exhibit'?'驻留时间':'单次时长','type="number" min="0" step="any"','秒')}`:''}
      <div class="field"><span>朝向<b>向${names[dir]}</b></span>
        <div class="turns">${names.map((n,i)=>`<button aria-label="向${n}" title="向${n}" aria-pressed="${dir===i}" data-angle="${90*i}" style="--angle:${90*i}deg">${icon('arrow')}</button>`).join('')}</div>
      </div>
      ${Plan.isDoor(o)?'<small>门沿边界放置，朝向指向场地内侧。</small>':''}`;
    return panel+branches(d,o.id)+facts(o,result.anchors[o.id])+(node?`<section><h3>相关连线</h3>
      ${edges.map(e=>card(d,e,result)).join('')||'<small>尚无连接</small>'}
      ${o.type!=='exit'?action('start-link','从这里连线','link','border wide'):''}</section>`:'');
  }
  function edge(d,e,result,issues){
    const p=result.paths[e.id];
    return heading('连线属性','link',e.id)+`
      <section class="endpoints">
      ${[e.from,e.to].map((id,i)=>`<small>${i?'终点':'起点'} · ${id}</small>
      <button data-select="${id}">${esc(display(byId(d,id)))}${icon('next')}</button>`).join('')}
      </section>
      <div class="distance ${p.error?'error':''}">${icon(p.error?'alert':'check')}${p.error?'无法通行':strLength(p)}</div>
      ${problemList(issues.filter(p=>p.edgeId===e.id))}
      ${p.error?'<small>保留了流程连接。移动障碍物或调整接待点后会自动重算。</small>':'<small>地面折线长度，按 0.125 m 网格计算。</small>'}
      ${branches(d,e.from)||'<p class="point">分支比例　100%</p>'}
      ${action('delete','删除连线','delete','danger border wide')}`;
  }
  function overview(d,result,issues,check){
    return heading(check?'通路检查':'场地属性',check?'link':'sliders')+`
      <section class="overview"><h3>${esc(d.name)}</h3>
      <p>${d.width} × ${d.height} m　·　${d.items.length} 件物品</p>
      ${action('edit-room','编辑场地','edit','border wide')}</section>
      <section><h3>${issues.length?'待补项':'静态通路'}</h3>
      ${problemList(issues)||`<div class="distance">${icon('check')}全部连接均可通行</div>`}
      ${d.edges.map(e=>card(d,e,result)).join('')}
      <small>沿 0.125 m 网格横竖行走，距实体和边界至少 0.25 m。落点与接待点分别距边界和柜台正面 0.5 m。</small>
      </section>
      <section><h3>排队试跑</h3>
      ${input('duration',d.duration,'推演时长','type="number" min=".001" max="1440" step=".001"','分钟')}
      ${input('walkSpeed',d.walkSpeed,'示意步速','type="number" min=".01" max="100" step="any"','m/s')}
      ${input('seed',d.seed,'随机种子','type="number" min="0" max="4294967295" step="1"')}
      <small>选择入口设置到达时间、间隔和人数。</small></section>
      <section><h3>编辑提示</h3><small>拖入组件，或点选后在场地落位。按 R 旋转，Esc 取消。选择“连线”后依次点选起点和终点，或拖出箭头。点长度可检查与删除连线。</small></section>`;
  }
  function render(d,id,result,issues,keep,editing){
    const o=byId(d,id),e=d.edges.find(z=>z.id===id),panel=document.querySelector('#inspector');
    const scroll=panel.scrollTop;
    if(editing&&!o)return;
    if(editing && o){
      // Update derived text immediately without replacing inputs between pointerdown and click.
      const shadow=document.createElement('div');
      shadow.innerHTML=piece(d,o,result,issues);
      panel.querySelector('.alerts')?.remove();
      const warnings=shadow.querySelector('.alerts');
      if(warnings)panel.querySelector('.actions').after(warnings);
      const updated=shadow.querySelectorAll('.edge-row,.point');
      panel.querySelectorAll('.edge-row,.point').forEach((old,i)=>old.replaceWith(updated[i]));
      const fewer=panel.querySelector('[data-act=fewer]');
      if(fewer)fewer.disabled=o.workers<=1;
      return;
    }
    panel.innerHTML=o?piece(d,o,result,issues):e?edge(d,e,result,issues):overview(d,result,issues,id==='checks');
    panel.scrollTop=keep?scroll:0;
  }
  globalThis.Inspector={render};
})();
