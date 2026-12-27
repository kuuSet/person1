(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const Domain = node ? require('./domain.js') : root.Domain;
  const Routing = node ? require('./routing.js') : root.Routing;
  const MAX_PEOPLE = 10000;
  const MAX_EVENTS = 500000;
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const validTime = n => Number.isFinite(n) && Math.round(n * 1000) / 1000 === n;

  function validate({ duration = 15, seed, items, walkSpeed }) {
    if (!validTime(duration) || duration < .001 || duration > 1440) {
      return '推演时长须为 0.001 至 1440 分钟，最多 3 位小数。';
    }
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      return '随机种子须为 0 至 4294967295 的整数。';
    }
    if (walkSpeed !== undefined && (!Number.isFinite(walkSpeed) || walkSpeed < .01 || walkSpeed > 100)) {
      return '步行速度须为 0.01 至 100 米/秒。';
    }
    let planned = 0;
    for (const o of items) {
      if (o.type === 'service') {
        if (!Number.isSafeInteger(o.workers) || o.workers <= 0) return '「' + o.name + '」并行工位须为正整数。';
        if (!Number.isFinite(o.seconds) || o.seconds <= 0) return '「' + o.name + '」单次时长须大于 0 秒。';
      }
      if (o.type !== 'entry') continue;
      if (!validTime(o.firstArrival) || o.firstArrival < 0 || o.firstArrival > 86400) {
        return '「' + o.name + '」首位到达时间须为 0 至 86400 秒，最多 3 位小数。';
      }
      if (!validTime(o.interval) || o.interval < .001 || o.interval > 86400) {
        return '「' + o.name + '」到达间隔须为 0.001 至 86400 秒，最多 3 位小数。';
      }
      if (!Number.isSafeInteger(o.total) || o.total < 0) return '「' + o.name + '」总人数须为非负整数。';
      planned += o.total;
      if (planned > MAX_PEOPLE) return '全部入口的总人数不能超过 ' + MAX_PEOPLE + '。';
    }
    return '';
  }

  function check(draft) {
    const reason = validate(draft) || Domain.validateRoom(draft) || Domain.issues(draft)[0]?.message;
    if (reason) throw Error(reason);
    const { anchors, paths } = Routing.solve(draft);
    for (const item of draft.items) {
      const error = anchors[item.id]?.error;
      if (error) throw Error('「' + item.name + '」' + error);
    }
    for (const e of draft.edges) {
      if (paths[e.id].error) throw Error('连线 ' + e.id + ' 无法通行。' + paths[e.id].error);
    }
    return paths;
  }

  // Legacy counters can have more than three decimal places. Use exact
  // integer ticks internally, including for input written in exponent form.
  // Only convert back to ordinary seconds when writing public records.
  function clock(items, speed) {
    function decimal(n) {
      const [mantissa, exponent] = String(n).split('e');
      const [whole, fraction = ''] = mantissa.split('.');
      return { digits: whole + fraction, places: fraction.length - Number(exponent || 0) };
    }
    let precision = 3;
    for (const o of items) {
      if (o.type === 'service') precision = Math.max(precision, decimal(o.seconds).places);
    }
    // For speed n/d, multiply the clock scale by n. A walk of length L
    // then consumes L*d scale units, even for non-terminating L/speed.
    const { digits, places } = decimal(speed);
    const numerator = BigInt(digits), denominator = 10n ** BigInt(places);
    const perSecond = numerator * 10n ** BigInt(precision);
    const safe = BigInt(Number.MAX_SAFE_INTEGER);
    function units(n) {
      const { digits, places } = decimal(n);
      return BigInt(digits) * 10n ** BigInt(precision - places);
    }
    return {
      ticks: time => units(time) * numerator,
      travel: length => units(length) * denominator,
      seconds(ticks) {
        if (ticks <= safe && perSecond <= safe) return Number(ticks) / Number(perSecond);
        // Avoid overflowing Number for legacy fine-grained service times
        // or rounding a long speed numerator before doing the division.
        const scaled = (ticks * 10n ** 40n + numerator / 2n) / numerator;
        return Number(scaled + 'e-' + (precision + 40));
      }
    };
  }

  // A shared numeric min-heap provides the next event timestamp and, for
  // each station, the lowest available worker number. Allocate workers only
  // when used, even if a saved counter has an exceptionally high capacity.
  function heap() {
    const values = [];
    return {
      get size() { return values.length; },
      push(value) {
        let i = values.length;
        while (i > 0) {
          const parent = (i - 1) >> 1;
          if (values[parent] <= value) break;
          values[i] = values[parent];
          i = parent;
        }
        values[i] = value;
      },
      pop() {
        const min = values[0], tail = values.pop();
        if (!values.length) return min;
        let i = 0;
        while (2 * i + 1 < values.length) {
          let child = 2 * i + 1;
          if (child + 1 < values.length && values[child + 1] < values[child]) child++;
          if (tail <= values[child]) break;
          values[i] = values[child];
          i = child;
        }
        values[i] = tail;
        return min;
      }
    };
  }

  // A keyed draw instead of a shared random sequence keeps one visitor's
  // choice independent of the order in which other visitors finish.
  function draw(seed, id, source) {
    let state = seed;
    for (let i = 0; i < source.length; i++) {
      state = Math.imul(state ^ source.charCodeAt(i), 0x01000193);
    }
    state ^= Math.imul(id, 0x9e3779b9);
    state = Math.imul(state ^ (state >>> 16), 0x85ebca6b);
    state = Math.imul(state ^ (state >>> 13), 0xc2b2ae35);
    return ((state ^ (state >>> 16)) >>> 0) * (100 / 0x100000000);
  }

  function run(draft, { zeroWalk = false } = {}) {
    const paths = check(draft);
    const walking = !zeroWalk && draft.walkSpeed !== undefined;
    const { ticks, seconds, travel } = clock(draft.items, walking ? draft.walkSpeed : 1);
    const cutoff = ticks(draft.duration === undefined ? 15 : draft.duration) * 60n;
    const times = heap(), calendar = new Map();
    const stations = new Map(), outgoing = new Map();
    const arrivals = [], visitors = [];
    let planned = 0, eventCount = 0;
    function schedule(time, visitor, details) {
      if (time > cutoff) return;
      if (!calendar.has(time)) {
        times.push(time);
        calendar.set(time, []);
      }
      calendar.get(time).push({ visitor, ...details });
    }
    function log(visitor, time, kind, extra) {
      if (++eventCount > MAX_EVENTS) throw Error('事件记录超过 50 万条，请缩短推演时长或减少总人数。');
      visitor.events.push({ time: seconds(time), kind, node: visitor.node, ...extra });
    }

    for (const o of draft.items) {
      if (o.type === 'service') {
        stations.set(o.id, {
          duration: ticks(o.seconds), workers: o.workers, allocated: 0,
          free: heap(), queue: [], head: 0
        });
      } else if (o.type === 'entry') {
        planned += o.total;
        const step = ticks(o.interval);
        let time = ticks(o.firstArrival);
        for (let i = 0; i < o.total && time <= cutoff; i++, time += step) {
          arrivals.push({ time, entry: o.id, ordinal: i });
        }
      }
    }
    for (const edge of draft.edges) {
      if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
      const leg = walking ? { ...edge, delay: travel(paths[edge.id].length) } : edge;
      outgoing.get(edge.from).push(leg);
    }
    for (const edges of outgoing.values()) edges.sort((a, b) => compare(a.id, b.id));
    arrivals.sort((a, b) => compare(a.time, b.time) || compare(a.entry, b.entry) || a.ordinal - b.ordinal);
    for (const { time, entry } of arrivals) {
      const visitor = { id: visitors.length + 1, entry, arrival: seconds(time), node: entry, events: [] };
      visitors.push(visitor);
      schedule(time, visitor);
    }

    function transfer(visitor, now, affected) {
      const edges = outgoing.get(visitor.node);
      let next = edges[0];
      if (edges.length > 1) {
        const roll = draw(draft.seed, visitor.id, visitor.node);
        let cumulative = 0;
        for (const edge of edges) {
          next = edge;
          cumulative += edge.percent;
          if (roll < cumulative) break;
        }
        log(visitor, now, 'next', { to: next.to, roll, percent: next.percent });
      } else {
        log(visitor, now, 'next', { to: next.to });
      }
      if (walking) {
        const { length, points } = paths[next.id];
        const end = now + next.delay;
        log(visitor, now, 'walk', { to: next.to, edge: next.id, end: seconds(end), length, points });
        if (end > now) {
          visitor.status = 'walking';
          schedule(end, visitor, { to: next.to });
          return;
        }
      }
      // A coincident destination joins this batch in visitor order, without
      // creating a second assignment phase at the same timestamp.
      reach(visitor, next.to, now, affected);
    }

    function reach(visitor, to, now, affected) {
      visitor.node = to;
      if (walking) log(visitor, now, 'reach');
      const station = stations.get(to);
      if (!station) {
        // Graph validation guarantees that a non-service destination is an exit.
        visitor.status = 'exited';
        log(visitor, now, 'exit');
        return;
      }
      visitor.status = 'waiting';
      log(visitor, now, 'wait');
      station.queue.push({ visitor, since: now });
      affected.add(station);
    }

    while (times.size) {
      const now = times.pop();
      const batch = calendar.get(now);
      calendar.delete(now);
      const affected = new Set();
      // Release all workers before merging transfers with external arrivals.
      // Earlier waiters remain at the head of their single station queue.
      for (const { visitor, worker } of batch) {
        if (worker === undefined) continue;
        const station = stations.get(visitor.node);
        station.free.push(worker);
        log(visitor, now, 'finish', { worker });
        affected.add(station);
      }
      batch.sort((a, b) => a.visitor.id - b.visitor.id);
      for (const { visitor, worker, to } of batch) {
        if (to !== undefined) {
          reach(visitor, to, now, affected);
        } else {
          if (worker === undefined) log(visitor, now, 'arrival');
          transfer(visitor, now, affected);
        }
      }
      for (const station of affected) {
        while (station.head < station.queue.length && (station.free.size || station.allocated < station.workers)) {
          const worker = station.free.size ? station.free.pop() : ++station.allocated;
          const { visitor, since } = station.queue[station.head++];
          visitor.status = 'serving';
          log(visitor, now, 'start', { worker, wait: seconds(now - since) });
          schedule(now + station.duration, visitor, { worker });
        }
      }
    }

    const counts = {
      planned, arrived: visitors.length, waiting: 0, serving: 0, exited: 0,
      pending: planned - visitors.length
    };
    if (walking) counts.walking = 0;
    for (const visitor of visitors) counts[visitor.status]++;
    return { cutoff: seconds(cutoff), counts, visitors };
  }

  root.QueueSim = { validate, run };
  if (node) module.exports = root.QueueSim;
})(globalThis);
