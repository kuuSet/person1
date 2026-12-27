// Grid coordinates are integers. The extra half-step captures the centre
// of an odd number of 0.25 m placement units without moving any equipment.
(function (root) {
  'use strict';

  const SCALE = 8;
  const CLEARANCE = 2; // 0.25 m, measured from the centre of the route
  const OFFSET = 4;    // 0.50 m from a counter face or an outside edge
  const FACING = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] };

  function floorGrid({ width, height, items }) {
    const cols = width * SCALE + 1;
    const rows = height * SCALE + 1;
    const free = new Uint8Array(cols * rows);
    for (let y = CLEARANCE; y < rows - CLEARANCE; y++) {
      free.fill(1, y * cols + CLEARANCE, (y + 1) * cols - CLEARANCE);
    }
    for (const item of items) {
      if (item.type === 'entry' || item.type === 'exit') continue;
      // Only the open interior of the expanded rectangle is forbidden.
      // A half-metre gap admits the centreline exactly along its middle.
      const left = Math.max(0, item.x * SCALE - CLEARANCE + 1);
      const top = Math.max(0, item.y * SCALE - CLEARANCE + 1);
      const right = Math.min(cols, (item.x + item.w) * SCALE + CLEARANCE);
      const bottom = Math.min(rows, (item.y + item.h) * SCALE + CLEARANCE);
      if (left >= right) continue;
      for (let y = top; y < bottom; y++) free.fill(0, y * cols + left, y * cols + right);
    }
    return { cols, rows, free, steps: [-cols, 1, cols, -1] };
  }

  function anchor(item, { cols, rows, free }) {
    const door = item.type !== 'service';
    const [dx, dy] = FACING[item.angle] || [0, 0];
    const w = item.w * SCALE;
    const h = item.h * SCALE;
    const offset = OFFSET + (door ? -1 : 1) * (dx ? w : h) / 2;
    const x = item.x * SCALE + w / 2 + dx * offset;
    const y = item.y * SCALE + h / 2 + dy * offset;
    const point = { x: x / SCALE, y: y / SCALE };
    if (!dx && !dy) {
      point.error = '朝向无效';
    } else if (item.x < 0 || item.y < 0 || item.x * SCALE + w >= cols || item.y * SCALE + h >= rows) {
      point.error = '组件超出场地';
    } else if (door && ((dx && x !== (dx > 0 ? OFFSET : cols - 1 - OFFSET)) ||
                        (dy && y !== (dy > 0 ? OFFSET : rows - 1 - OFFSET)))) {
      point.error = '出入口需贴边并朝向场内';
    } else if (x < CLEARANCE || x >= cols - CLEARANCE || y < CLEARANCE || y >= rows - CLEARANCE) {
      point.error = '通行点超出场地或过于靠近边界';
    } else if (!free[y * cols + x]) {
      point.error = '通行点被占用或距障碍不足 0.25 米';
    }
    return point;
  }

  function polyline(cells, cols) {
    const points = cells.map(i => ({ x: (i % cols) / SCALE, y: Math.floor(i / cols) / SCALE }));
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
    }
    return { points, length };
  }

  function failed(error) {
    return { points: [], length: 0, error };
  }

  // Straight and L-shaped paths attain both the Manhattan lower bound
  // and the minimum number of turns. They require no search workspace.
  function direct(start, end, { cols, free }) {
    function clear(a, b, step) {
      const high = Math.max(a, b);
      for (let i = Math.min(a, b); i <= high; i += step) if (!free[i]) return false;
      return true;
    }
    if (start === end) return [start];
    const across = start - start % cols + end % cols;
    const down = end - end % cols + start % cols;
    if (across === end) return clear(start, end, 1) ? [start, end] : null;
    if (down === end) return clear(start, end, cols) ? [start, end] : null;
    if (clear(start, down, cols) && clear(down, end, 1)) return [start, down, end];
    if (clear(start, across, 1) && clear(across, end, cols)) return [start, across, end];
    return null;
  }

  // Breadth-first layers determine the shortest distance. Within each
  // layer, retain the fewest turns for *each* arrival axis. Opposing signs
  // cannot both be needed on the next step of a shortest path, since a
  // reversal revisits a cell. All predecessors are final before expansion.
  function searchWorkspace({ cols, free, steps }) {
    const count = free.length;
    const queue = new Int32Array(count);
    const distance = new Int32Array(count);
    const turns = new Int32Array(2 * count);
    const previous = new Int32Array(2 * count);

    return function routeFrom(start, destinations, paths) {
      distance.fill(0);
      distance[start] = 1; // zero denotes unseen
      queue[0] = start;
      let head = 0;
      let tail = 1;
      turns[2 * start] = turns[2 * start + 1] = 0;

      for (const { end, id } of destinations) {
        // Continue the same wavefront for every destination of this source.
        while (head < tail && (!distance[end] || distance[queue[head]] < distance[end])) {
          const here = queue[head++];
          const nextDistance = distance[here] + 1;
          for (let dir = 0; dir < 4; dir++) {
            const next = here + steps[dir];
            if (!free[next]) continue;
            if (!distance[next]) {
              distance[next] = nextDistance;
              queue[tail++] = next;
              turns[2 * next] = turns[2 * next + 1] = count;
            } else if (distance[next] !== nextDistance) continue;

            const axis = dir & 1;
            const same = 2 * here + axis;
            const other = same ^ 1;
            const state = 2 * next + axis;
            const straight = turns[same] <= turns[other] + 1;
            const cost = straight ? turns[same] : turns[other] + 1;
            if (cost < turns[state]) {
              turns[state] = cost;
              previous[state] = straight ? same : other;
            }
          }
        }
        if (!distance[end]) {
          paths.set(id, failed('通道被隔断或净宽不足 0.5 米'));
          continue;
        }
        let state = 2 * end;
        if (turns[state + 1] < turns[state]) state++;
        const corners = [end];
        while ((state >> 1) !== start) {
          const parent = previous[state];
          if ((state ^ parent) & 1) corners.push(parent >> 1);
          state = parent;
        }
        corners.push(start);
        paths.set(id, polyline(corners.reverse(), cols));
      }
    };
  }

  function solve(draft) {
    const grid = floorGrid(draft);
    const anchors = new Map();
    const paths = new Map();
    const pending = new Map();
    for (const item of draft.items) {
      if (item.type === 'entry' || item.type === 'exit' || item.type === 'service') {
        anchors.set(item.id, anchor(item, grid));
      }
    }
    for (const edge of draft.edges) {
      const a = anchors.get(edge.from);
      const b = anchors.get(edge.to);
      if (!a || !b) {
        paths.set(edge.id, failed('缺少有效的起点或终点'));
      } else if (a.error || b.error) {
        paths.set(edge.id, failed(a.error ? '起点' + a.error : '终点' + b.error));
      } else {
        const start = (a.y * grid.cols + a.x) * SCALE;
        const end = (b.y * grid.cols + b.x) * SCALE;
        const cells = direct(start, end, grid);
        if (cells) paths.set(edge.id, polyline(cells, grid.cols));
        else {
          if (!pending.has(start)) pending.set(start, []);
          pending.get(start).push({ id: edge.id, end });
        }
      }
    }
    if (pending.size) {
      const routeFrom = searchWorkspace(grid);
      for (const [start, destinations] of pending) routeFrom(start, destinations, paths);
    }
    return { anchors: Object.fromEntries(anchors), paths: Object.fromEntries(paths) };
  }

  root.Routing = { solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Routing;
})(globalThis);
