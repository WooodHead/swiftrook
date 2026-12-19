// Swiftrook, a controller for the Battle.training Armor arena.
(() => {
  const F = 65536, turn = 4096, radians = 2 * Math.PI / turn;
  const angle = (x, y) => Math.atan2(y, x) / radians;
  const diff = (a, b) => (a - b + 2.5 * turn) % turn - turn / 2;
  const clamp = n => Math.round(Math.max(-1, Math.min(1, n)) * F);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let w, h, passable, points, fields, rules, roles, home, away;
  const cell = (x, y) => Math.floor(y) * w + Math.floor(x);

  // A reverse flood creates one shared route map for each scoring zone.
  function routes(goal) {
    const costs = new Uint16Array(w * h).fill(65535);
    const pending = new Int32Array(w * h);
    let start = 0, end = 0;
    const cx = Math.floor(goal.x / F), cy = Math.floor(goal.y / F);
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        const i = cell(x, y);
        if (passable[i]) {
          costs[i] = 0;
          pending[end++] = i;
        }
      }
    }
    function add(i, n) {
      if (passable[i] && costs[i] === 65535) {
        costs[i] = n;
        pending[end++] = i;
      }
    }
    while (start < end) {
      const i = pending[start++], n = costs[i] + 1;
      if (i % w) add(i - 1, n);
      if (i % w < w - 1) add(i + 1, n);
      if (i >= w) add(i - w, n);
      if (i + w < w * h) add(i + w, n);
    }
    return costs;
  }

  function hello(info) {
    rules = info.rules;
    w = info.map.width;
    h = info.map.height;
    passable = Uint8Array.from(info.map.terrain, t => rules.terrainSpeed[t] > 0 ? 1 : 0);
    const spawn = side => ({x: info.map.spawns[side][0] * F, y: info.map.spawns[side][1] * F});
    home = spawn(info.side);
    away = spawn(1 - info.side);
    points = info.objectives.slice().sort((a, b) => b.weight - a.weight || a.y - b.y);
    fields = points.map(routes);
    roles = Object.create(null);
    const runners = info.units.filter(u => u.kind === 'scout');
    const flanks = points.length === 3 ? [1, 2] : [0, 1];
    const [a, b] = runners;
    const total = (i, j) => distance(a, points[i]) + distance(b, points[j]);
    if (a && b && total(...flanks) > total(flanks[1], flanks[0])) flanks.reverse();
    let group = 0;
    for (const u of info.units) {
      const runner = runners.indexOf(u);
      const index = runner >= 0 ? flanks[runner] : points.length === 3 ? 0 : group % 2;
      roles[u.id] = {index, lane: runner >= 0 ? 0 : group++ % 2 ? 1 : -1};
    }
  }

  function clear(x, y, tx, ty) {
    const n = Math.ceil(Math.hypot(tx - x, ty - y) * 4);
    let prev = cell(x, y);
    for (let k = 1; k <= n; k++) {
      const cur = cell(x + (tx - x) * k / n, y + (ty - y) * k / n);
      if (!passable[cur]) return false;
      if (cur !== prev && Math.abs(cur - prev) !== 1 && Math.abs(cur - prev) !== w) {
        const step = tx > x ? 1 : -1;
        if (!passable[prev + step] || !passable[cur - step]) return false;
      }
      prev = cur;
    }
    return true;
  }

  function waypoint(unit, goal, index) {
    const x = unit.x / F, y = unit.y / F, gx = goal.x / F, gy = goal.y / F;
    if (Math.hypot(x - gx, y - gy) < 9 && clear(x, y, gx, gy)) return [gx, gy];
    const field = fields[index];
    let i = cell(x, y), tx = gx, ty = gy;
    for (let k = 0; k < 6 && field[i] > 0; k++) {
      let next = i, best = Infinity;
      for (const j of [i - w, i + w, i - 1, i + 1]) {
        if (!(field[j] < field[i]) || Math.abs(j % w - i % w) > 1) continue;
        const d = (j % w + 0.5 - gx) ** 2 + (Math.floor(j / w) + 0.5 - gy) ** 2;
        if (d < best) { best = d; next = j; }
      }
      if (next === i) break;
      const nx = next % w + 0.5, ny = Math.floor(next / w) + 0.5;
      if (k && !clear(x, y, nx, ny)) break;
      tx = nx;
      ty = ny;
      i = next;
    }
    return [tx, ty];
  }

  // Preserve a clear lane between each pair of teammates.
  function laneOpen(u, x, y, friends) {
    const dx = x - u.x, dy = y - u.y, len2 = dx * dx + dy * dy;
    for (const v of friends) {
      if (v.id === u.id) continue;
      const along = ((v.x - u.x) * dx + (v.y - u.y) * dy) / len2;
      if (along <= 0 || along > 1.07) continue;
      if (Math.hypot(v.x - u.x - along * dx, v.y - u.y - along * dy)
          < rules.units[v.kind].radius + 0.22 * F) return false;
    }
    return true;
  }

  function choose(u, obs, friends, gun) {
    let best, value = -Infinity;
    for (const c of obs.contacts) {
      if (rules.units[c.kind].air && !gun.antiAir) continue;
      const r = distance(u, c);
      if (r > gun.maxRange * 1.25) continue;
      const ahead = (r / gun.shellSpeed) * c.speed;
      const x = Math.round(c.x + ahead * Math.cos(c.heading * radians));
      const y = Math.round(c.y + ahead * Math.sin(c.heading * radians));
      if (x < 0 || y < 0 || x >= w * F || y >= h * F) continue;
      const dir = angle(x - u.x, y - u.y);
      const gap = Math.abs(diff(dir, u.turret));
      const open = laneOpen(u, x, y, friends);
      const reach = Math.hypot(x - u.x, y - u.y) <= gun.maxRange;
      const visible = c.seenBy.includes(u.id);
      const score = 50 * (open && reach) + 14 * visible - gap / 140 - r / F
        + 18 * (c.hpFrac * rules.units[c.kind].hp < gun.damage * F)
        + 8 * (c.kind === 'missile' || c.kind === 'artillery') - 4 * c.hpFrac / F;
      if (score > value) {
        value = score;
        best = {x, y, dir, r, gap, ready: open && reach};
      }
    }
    return best;
  }

  function tick(obs) {
    const friends = obs.units.filter(v => v.alive);
    const units = [];
    for (const u of friends) {
      const spec = rules.units[u.kind], gun = spec.gun;
      const role = roles[u.id], main = points[role.index];
      const sign = role.lane * (obs.side === 0 ? 1 : -1);
      const goal = {x: main.x + (home.x - main.x) * 0.025, y: main.y + sign * main.radius * 0.43};
      const target = choose(u, obs, friends, gun);
      const inside = distance(u, main) < main.radius * 0.84;
      const hold = inside && (distance(u, goal) < 2.2 * F || target);
      const cmd = {id: u.id};
      if (obs.canMove) {
        let heading = target ? target.dir : angle(away.x - u.x, away.y - u.y);
        let drive = 0;
        if (!hold) {
          const [tx, ty] = waypoint(u, goal, role.index);
          let dx = tx - u.x / F, dy = ty - u.y / F;
          for (const v of friends) {
            if (v.id === u.id) continue;
            const d = distance(u, v) / F;
            if (d > 0 && d < 2.6) {
              const force = (2.6 - d) * 1.5 / d;
              dx += (u.x - v.x) * force / F;
              dy += (u.y - v.y) * force / F;
            }
          }
          heading = angle(dx, dy);
          const bend = Math.abs(diff(heading, u.heading));
          drive = bend > 730 ? 0 : bend > 340 ? 0.43 : inside ? 0.54 : 1;
        }
        if (u.kind === 'mbt' && target && target.ready && u.ammo !== 0 && u.reload <= 17) {
          drive = 0;
          heading = target.dir;
        }
        cmd.steer = clamp(diff(heading, u.heading) / spec.turnRate);
        cmd.throttle = clamp(drive);
      }
      if (target) {
        cmd.aimAt = [target.x, target.y];
        if (u.reload <= 1 && u.ammo !== 0 && target.ready && target.gap <= spec.turretRate + 8) {
          cmd.fire = cmd.aimAt;
        }
      } else {
        cmd.aimAt = [away.x, away.y];
      }
      units.push(cmd);
    }
    return {units};
  }

  globalThis.controller = {draft: () => ['mbt', 'mbt', 'scout', 'scout'], hello, tick};
})();
