(function (root) {
  'use strict';
  const commonJS = typeof module !== 'undefined' && module.exports;
  const Plan = commonJS ? require('./plan.js') : root.Plan;
  const Routing = commonJS ? require('./routing.js') : root.Routing;

  function room(name, width, height, items, links) {
    const edges = links.map(([from, to, percent = 100], i) => ({
      id: 'L' + String(i + 1).padStart(2, '0'), from, to, percent
    }));
    return Plan.defaults({ name, width, height, items, edges });
  }

  function plant(id, x, y, size, skin) {
    return Plan.make('fixture', id, x, y, { name: '绿植', w: size, h: size, skin });
  }

  function campus() {
    const { make } = Plan;
    // Both approaches meet at the same desk. The central aisle stays clear
    // between the welcome desk, the side-facing handout point and the exit.
    return room('校园开放日', 15, 10, [
      make('entry', 'P01', 14.5, 2.25, { name: '东门', w: .5, h: 2, angle: 270 }),
      make('entry', 'P02', 0, 2.25, { name: '西门', w: .5, h: 2, angle: 90 }),
      make('service', 'P03', 6, 1.25, { name: '签到处', w: 3, h: 1.5, workers: 3, seconds: 18 }),
      make('service', 'P04', 5.75, 5.25, { name: '领物处', angle: 90, w: 1.25, h: 2.5, workers: 2, seconds: 10 }),
      make('exit', 'P05', 6.5, 9.5, { name: '南门出口' }),
      plant('P06', .25, .25, 1.5, 'plant1'),
      plant('P07', 13.25, .25, 1.5, 'plant4'),
      make('table', 'P08', 2, .25, { skin: 'tableL', angle: 90, w: 3, h: 1.75 }),
      make('table', 'P09', 10, .25, { skin: 'tableR', angle: 90, w: 3, h: 1.75 }),
      make('wall', 'P10', 0, 4.75, { w: 3.75, h: .5 }),
      make('wall', 'P11', 11.25, 4.75, { w: 3.75, h: .5 }),
      make('table', 'P12', 1.75, 6.25),
      make('table', 'P13', 9.25, 6.25, { skin: 'tableL', w: 1.75, h: 3 }),
      make('table', 'P14', 12, 6.25, { skin: 'tableR', w: 1.75, h: 3 }),
      plant('P15', .25, 8.25, 1.5, 'plant2'),
      plant('P16', 13.75, 8.5, 1.25, 'plant3'),
      plant('P17', 5.75, 8, 1.25, 'plant1')
    ], [['P01','P03'], ['P02','P03'], ['P03','P04'], ['P04','P05']]);
  }

  function exhibition() {
    const { make } = Plan;
    return room('小型展览', 16, 10, [
      make('entry', 'P01', 7, 9.5),
      make('service', 'P02', 2.5, 2, { name: '摄影区', role: 'exhibit', w: 3.5, h: 1.75, workers: 6, seconds: 80 }),
      make('service', 'P03', 10, 2, { name: '插画区', role: 'exhibit', w: 3.5, h: 1.75, workers: 4, seconds: 60 }),
      make('exit', 'P04', 0, 3.25, { name: '西出口', w: .5, h: 2, angle: 90 }),
      make('exit', 'P05', 15.5, 3.25, { name: '东出口', w: .5, h: 2, angle: 270 }),
      make('wall', 'P06', 7.75, 0, { w: .5, h: 6.5, angle: 90 }),
      make('column', 'P07', 7.5, 6.5, { w: 1, h: 1 }),
      make('wall', 'P08', 1.25, .5, { w: 5.25, h: .5 }),
      make('wall', 'P09', 9.5, .5, { w: 5.25, h: .5 }),
      make('wall', 'P10', .5, 5.75, { w: 2.5, h: .5 }),
      make('wall', 'P11', 13, 5.75, { w: 2.5, h: .5 }),
      make('table', 'P12', 1, 6.75, { skin: 'tableL', w: 1.75, h: 3 }),
      make('table', 'P13', 13.25, 6.75, { skin: 'tableR', w: 1.75, h: 3 }),
      plant('P14', .25, 1.25, 1.5, 'plant4'),
      plant('P15', 14.25, 1.25, 1.5, 'plant1'),
      plant('P16', 6, 6, 1.5, 'plant2'),
      plant('P17', 8.5, 6, 1.5, 'plant3')
    ], [['P01','P02',60], ['P01','P03',40], ['P02','P04'], ['P03','P05']]);
  }

  function list() {
    return [Plan.example(), campus(), exhibition()];
  }

  // Each drawing uses the local unit square centered on a piece. Do not
  // interpolate names, IDs, URLs or other user-supplied strings into SVG.
  function symbol(o) {
    if (Plan.isDoor(o)) {
      const c = o.type === 'entry' ? '#00897d' : '#d58b45';
      return `<rect x="-.5" y="-.5" width="1" height="1.05" fill="#efc493"/>
        <path d="M-.5 0h1v.95h-1z" fill="${c}"/>`;
    }
    if (o.type === 'table') {
      const three = !o.skin || o.skin === 'tableC';
      const width = three ? .28 : .48;
      return `<g fill="#84a795" stroke="#9e774f" stroke-width=".04">
        <ellipse cy="-.35" rx="${width/2}" ry=".13"/>
        <ellipse cy=".35" rx="${width/2}" ry=".13"/>
        ${three ? '<circle cx=".36" r=".12"/>' : ''}</g>
        <ellipse rx="${three ? .28 : .43}" ry=".25" fill="#f5cd9a" stroke="#ca915c" stroke-width=".04"/>
        <circle r=".065" fill="#617d4d"/>`;
    }
    if (o.skin?.startsWith('plant')) {
      return `<circle r=".44" fill="#4c7d57"/><ellipse cx="-.2" cy="-.17" rx=".28" ry=".22" fill="#7da15e"/>
        <ellipse cx=".2" cy=".04" rx=".22" ry=".32" fill="#8fb369"/>`;
    }
    if (o.type === 'wall' || o.type === 'column') {
      return '<rect x="-.5" y="-.5" width="1" height="1" fill="#a4b2b9"/><path d="M-.5 -.5h1v.59h-1z" fill="#ccd5d8"/>';
    }
    const display = o.role === 'exhibit';
    return `<rect x="-.5" y="-.5" width="1" height="1" rx=".08" fill="${display ? '#8591a7' : '#dea368'}"/>
      <path d="M-.48 .31H.48V.5H-.48Z" fill="${display ? '#445b78' : '#6c9385'}"/>
      <path d="M-.35 -.32h.4v.44h-.4z" fill="#fff0d9"/>
      <ellipse cx=".27" cy="-.1" rx=".09" ry=".17" fill="#57635c"/>`;
  }

  function piece(o) {
    const [w,h] = o.angle%180 ? [o.h,o.w] : [o.w,o.h];
    const angle = o.angle - (o.type === 'service' ? 180 : 0);
    return `<g transform="translate(${+o.x+o.w/2} ${+o.y+o.h/2}) rotate(${angle}) scale(${+w} ${+h})">${symbol(o)}</g>`;
  }

  function line(points, scale) {
    if (points.length < 2) return '';
    let longest = 0, arrow = '';
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      const dx = b.x-a.x, dy = b.y-a.y;
      const distance = Math.hypot(dx,dy);
      if (distance <= longest) continue;
      longest = distance;
      const size = Math.min(1, distance*scale/14) / scale;
      const angle = Math.atan2(dy,dx)*180/Math.PI;
      arrow = `<path transform="translate(${a.x+dx*.66} ${a.y+dy*.66}) rotate(${angle}) scale(${size})" d="M-5 -4L1 0L-5 4" stroke-width="2.7"/>`;
    }
    return `<polyline points="${points.map(p => p.x+','+p.y).join(' ')}"/>${arrow}`;
  }

  function thumbnail(draft) {
    const w = +draft.width, h = +draft.height;
    const scale = Math.min(166/w, 98/h);
    const {anchors,paths} = Routing.solve(draft);
    let grid = '';
    for (let x = 1; x < w; x++) grid += `M${x} 0V${h}`;
    for (let y = 1; y < h; y++) grid += `M0 ${y}H${w}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 112" aria-hidden="true">
      <rect width="180" height="112" rx="8" fill="#eaf0f2"/>
      <g transform="translate(${90-w*scale/2} ${56-h*scale/2}) scale(${scale})">
        <rect width="${w}" height="${h}" fill="#faf8f1" stroke="#96a6ac" stroke-width="${4/scale}" stroke-linejoin="round"/>
        <path d="${grid}" stroke="#e4e4db" stroke-width="${.6/scale}"/>
        ${draft.items.map(piece).join('')}
        <g stroke="#00887b" stroke-width="${2.5/scale}" stroke-linejoin="round" stroke-linecap="round" fill="none">
          ${draft.edges.map(e => line(paths[e.id].points,scale)).join('')}
        </g>
        ${Object.values(anchors).map(p => `<circle cx="${p.x}" cy="${p.y}" r="${2.5/scale}" fill="${p.error ? '#bf6549' : '#00887b'}" stroke="white" stroke-width="${.85/scale}"/>`).join('')}
      </g>
    </svg>`;
  }

  root.Scenes = { list, thumbnail };
  if (commonJS) module.exports = root.Scenes;
})(globalThis);
