(function () {
  'use strict';

  const types = new Set(['entry', 'exit', 'service', 'table', 'wall', 'column', 'fixture']);
  const nodes = new Set(['entry', 'exit', 'service']);
  const onGrid = n => Number.isFinite(n) && Number.isInteger(n * 4);
  const label = item => '「' + (item.name || item.id) + '」';

  function alignedDoor(room, item) {
    const { x, y, w, h, angle } = item;
    switch (angle) {
      case 0: return h === 0.5 && y + h === room.height;
      case 90: return w === 0.5 && x === 0;
      case 180: return h === 0.5 && y === 0;
      case 270: return w === 0.5 && x + w === room.width;
    }
    return false;
  }

  function validateItem(draft, item) {
    const { type, name, x, y, w, h, angle, workers, seconds } = item;
    if (!types.has(type)) return '未知的组件类型。';
    if (typeof name !== 'string' || !name.trim()) return '请输入组件名称。';
    if (![x, y, w, h].every(onGrid) || w <= 0 || h <= 0) {
      return '位置和尺寸须按 0.25 米对齐，宽和高须大于 0。';
    }
    if (![0, 90, 180, 270].includes(angle)) return '朝向须为上、右、下或左。';
    if (x < 0 || y < 0 || x + w > draft.width || y + h > draft.height) {
      return label(item) + '超出场地边界。';
    }
    if ((type === 'entry' || type === 'exit') && !alignedDoor(draft, item)) {
      return label(item) + '须贴着场地边界放置，向内占用 0.5 米。';
    }
    if (type === 'service') {
      if (!Number.isSafeInteger(workers) || workers <= 0) return '并行工位须为正整数。';
      if (!Number.isFinite(seconds) || seconds <= 0) return '单次时长须大于 0 秒。';
    }
    const hit = draft.items.find(other =>
      (!item.id || other.id !== item.id) &&
      x < other.x + other.w && x + w > other.x &&
      y < other.y + other.h && y + h > other.y
    );
    return hit ? label(item) + '与' + label(hit) + '重叠。' : '';
  }

  function validateRoom(draft) {
    if (![draft.width, draft.height].every(n => onGrid(n) && n >= 2 && n <= 50)) {
      return '场地宽、高须在 2 至 50 米之间，按 0.25 米递增。';
    }
    for (const item of draft.items || []) {
      const reason = validateItem(draft, item);
      if (reason) return reason;
    }
    return '';
  }

  function rotate(item) {
    // The ideal shift is (w - h) / 2. Half-grid ties go toward the old
    // corner so that a second quarter turn always restores the footprint.
    const offset = Math.trunc((item.w - item.h) * 2) / 4;
    return {
      ...item, angle: (item.angle + 90) % 360, w: item.h, h: item.w,
      x: item.x + offset, y: item.y - offset
    };
  }

  function addArc(graph, from, to) {
    if (!graph.has(from)) graph.set(from, new Set());
    graph.get(from).add(to);
  }

  function reach(graph, starts, stop) {
    const seen = new Set(starts);
    // Set iteration also visits nodes added during traversal.
    for (const id of seen) {
      if (id === stop) break;
      for (const next of graph.get(id) || []) seen.add(next);
    }
    return seen;
  }

  function connectionReason(items, graph, from, to) {
    const a = items.get(from), b = items.get(to);
    if (!a || !b) return '连接端点不存在，请重新选择。';
    if (!nodes.has(a.type) || !nodes.has(b.type)) {
      return label(a) + '与' + label(b) + '无法连接，仅入口、服务点和出口可参与动线。';
    }
    if (from === to) return label(a) + '不能连接到自身。';
    if (graph.get(from)?.has(to)) return label(a) + '到' + label(b) + '已有连接，请勿重复。';
    if (graph.get(to)?.has(from)) return label(a) + '与' + label(b) + '已有反向连接。';
    if (a.type === 'exit') return label(a) + '是出口，不能作为起点。';
    if (b.type === 'entry') return label(b) + '是入口，不能作为终点。';
    if (reach(graph, [to], from).has(from)) {
      return label(a) + '到' + label(b) + '的连接会形成循环。';
    }
    return '';
  }

  function validateConnection(draft, from, to) {
    const items = new Map(draft.items.map(item => [item.id, item]));
    const graph = new Map();
    for (const edge of draft.edges) addArc(graph, edge.from, edge.to);
    return connectionReason(items, graph, from, to);
  }

  function issues(draft) {
    const errors = [];
    const items = new Map(draft.items.map(item => [item.id, item]));
    const ids = type => draft.items.filter(i => i.type === type).map(i => i.id);
    const entries = ids('entry'), exits = ids('exit');
    if (!entries.length) errors.push({ message: '场地缺少入口。' });
    if (!exits.length) errors.push({ message: '场地缺少出口。' });

    // Check each saved edge against the valid prefix. A malformed edge
    // must never make a disconnected or dead-end branch appear complete.
    const forward = new Map(), backward = new Map(), groups = new Map();
    for (const edge of draft.edges) {
      const { id, from, to } = edge;
      const reason = connectionReason(items, forward, from, to);
      if (reason) {
        errors.push({ edgeId: id, message: reason });
        continue;
      }
      addArc(forward, from, to);
      addArc(backward, to, from);
      if (!groups.has(from)) groups.set(from, []);
      groups.get(from).push(edge);
    }

    const reachable = reach(forward, entries);
    const canExit = reach(backward, exits);
    for (const item of draft.items) {
      if (!nodes.has(item.type)) continue;
      const { id, type } = item;
      const name = label(item);
      const branches = groups.get(id) || [];
      if (type === 'service' && !branches.length && !backward.has(id)) {
        errors.push({ itemId: id, message: name + '尚未连接动线。' });
        continue;
      }
      if (type !== 'entry' && !reachable.has(id)) {
        errors.push({ itemId: id, message: '从入口无法到达' + name + '。' });
      }
      if (type === 'exit') continue;
      if (!branches.length) {
        errors.push({ itemId: id, message: name + '缺少后续连接，无法到达出口。' });
        continue;
      }
      let total = 0, invalid = false;
      for (const edge of branches) {
        const target = label(items.get(edge.to));
        const route = name + '到' + target;
        if (!Number.isFinite(edge.percent) || edge.percent <= 0 || edge.percent > 100) {
          invalid = true;
          errors.push({ edgeId: edge.id, message: route + '的比例须大于 0% 且不超过 100%。' });
        } else {
          total += edge.percent;
        }
        if (branches.length > 1 && !canExit.has(edge.to)) {
          errors.push({ edgeId: edge.id, message: route + '的分支无法到达出口。' });
        }
      }
      if (!invalid && Math.abs(total - 100) > 1e-8) {
        errors.push({
          itemId: id,
          message: name + '的流出比例合计为 ' + Number(total.toFixed(8)) + '%，应为 100%。'
        });
      }
    }
    return errors;
  }

  function rebalance(edges, from) {
    const siblings = edges.filter(edge => edge.from === from);
    const count = siblings.length;
    if (!count) return;
    // Round in whole percentages when possible. Give any leftover units
    // to the first branches, keeping the total exact even for thirds.
    const scale = count > 100 ? 10000 : 1;
    const base = Math.floor(100 * scale / count);
    const remainder = (100 * scale) % count;
    siblings.forEach((edge, i) => {
      edge.percent = (base + (i < remainder ? 1 : 0)) / scale;
    });
  }

  function connect(draft, edge) {
    const reason = validateConnection(draft, edge.from, edge.to);
    if (reason) return reason;
    if (!edge.id || draft.items.some(i => i.id === edge.id) || draft.edges.some(e => e.id === edge.id)) {
      return '连接编号缺失或重复。';
    }
    draft.edges.push({ ...edge });
    rebalance(draft.edges, edge.from);
    return '';
  }

  function remove(draft, id) {
    const item = draft.items.some(i => i.id === id);
    const affected = new Set();
    draft.edges = draft.edges.filter(edge => {
      const deleted = item ? edge.from === id || edge.to === id : edge.id === id;
      if (deleted && edge.from !== id) affected.add(edge.from);
      return !deleted;
    });
    if (item) draft.items = draft.items.filter(i => i.id !== id);
    for (const from of affected) rebalance(draft.edges, from);
    return item || affected.size ? '' : '找不到要删除的组件或连接。';
  }

  function freeze(value) {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
    return value;
  }

  function history(initial) {
    const states = [freeze(structuredClone(initial))];
    let index = 0;
    return {
      get current() { return states[index]; },
      get canUndo() { return index > 0; },
      get canRedo() { return index + 1 < states.length; },
      commit(nextDraft) {
        if (JSON.stringify(nextDraft) === JSON.stringify(states[index])) return states[index];
        const next = freeze(structuredClone(nextDraft));
        states.splice(index + 1, states.length, next);
        return states[++index];
      },
      undo() {
        if (index > 0) index--;
        return states[index];
      },
      redo() {
        if (index + 1 < states.length) index++;
        return states[index];
      }
    };
  }

  const Domain = {
    validateItem, validateRoom, validateConnection, issues, connect, remove, rotate, history
  };
  globalThis.Domain = Domain;
  if (typeof module !== 'undefined' && module.exports) module.exports = Domain;
})();
