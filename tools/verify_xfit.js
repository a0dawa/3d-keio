/* ⑱の続き:交差鉄道の駅の設備(井の頭線 明大前の階段・改札・渡り廊下、世田谷線 下高井戸の終端の改札・車止め、待つ人)を、描いた三角形の上を歩いて確かめる。
   線路の位置は検証側の曲線(tools/xcurve.js)。登録簿 XFIT からは歩く道の目印(段・改札の置き場所)だけを読み、高さと当たりは三角形で測る */
module.exports = function (X, ok) {
  const curve = (r, o) => { const C = require('./xcurve')(X, r, o); return Object.assign({}, C, { pos: (u, v) => { const c = C.pos(u); return { x: c.x + c.nx * v, z: c.z + c.nz * v }; } }); };
  const XC = { ino: curve(X.RAW.rail.ino, 'cross'), seta: curve(X.RAW.rail.seta, 'end') };
  // 駅の材質(xSta)の三角形を 1m の格子へ
  const T = [], G = new Map(), key = (i, j) => i * 100003 + j;
  X.scene.traverse((o) => { if (!o.isMesh || o.material !== X.xSta) return; const P = o.geometry.attributes.position.array, I = o.geometry.index ? o.geometry.index.array : null, n = I ? I.length : P.length / 3;
    for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map((k) => { const i = 3 * (I ? I[t + k] : t + k); return [P[i], P[i + 1], P[i + 2]]; }), id = T.length; T.push(v);
      for (let i = Math.floor(Math.min(v[0][0], v[1][0], v[2][0])); i <= Math.floor(Math.max(v[0][0], v[1][0], v[2][0])); i++) for (let j = Math.floor(Math.min(v[0][2], v[1][2], v[2][2])); j <= Math.floor(Math.max(v[0][2], v[1][2], v[2][2])); j++) { const k = key(i, j); if (!G.has(k)) G.set(k, []); G.get(k).push(id); } } });
  const hits = (x, z) => { const H = []; for (const id of G.get(key(Math.floor(x), Math.floor(z))) || []) { const [a, b, c] = T[id], D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; H.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]); } return H; };
  // 道 [u,v]... を 5cm ごとに歩く:足元=今の高さ+0.35m までで最も高い面・段は 0.20m まで・頭の上 2.0m まで何も無い(体の幅 0.40m の3点)
  const walk = (A, L, y0) => { let y = y0, bad = null, n = 0, up = 0; for (let i = 0; i + 1 < L.length && !bad; i++) { const [a, b] = [L[i], L[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(d / .05));
      for (let j = 0; j <= m && !bad; j++) { const f = j / m, u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f, c = A.pos(u, v), c2 = A.pos(u + .008, v + .008), h = hits(c.x, c.z).concat(hits(c2.x, c2.z)).filter((q) => q < y + .35), t = h.length ? Math.max(...h) : -99, g = X.terH(c.x, c.z), w = Math.max(t, g); n++; if (process.env.DBG && u > 4.6 && u < 8.6 && v < 0) console.log(u.toFixed(2), v.toFixed(2), y.toFixed(3), w.toFixed(3), h.map(q=>q.toFixed(2)).join(' '));
        if (Math.abs(w - y) > .20) { bad = '段差 ' + (w - y).toFixed(2) + 'm (u' + u.toFixed(1) + ',v' + v.toFixed(1) + ')'; break; } if (w > y + .02) up++; y = w;
        for (const e of [-.2, 0, .2]) { const p = [-(b[1] - a[1]) / (d || 1) * e, (b[0] - a[0]) / (d || 1) * e], q = A.pos(u + p[0], v + p[1]); const k = hits(q.x, q.z).find((r) => r > y + .36 && r < y + 2.0); if (k !== undefined) bad = '当たる 床上' + (k - y).toFixed(2) + 'm (u' + u.toFixed(1) + ',v' + v.toFixed(1) + ')'; } } }
    return { y, bad, n, up }; };
  const F = X.XFIT, mid = (a, b) => (a + b) / 2;
  const gap = (g, along) => { const w = []; for (let i = 0; i + 1 < g.length; i++) w.push([mid(g[i][along], g[i + 1][along]), Math.abs(g[i + 1][along] - g[i][along]) - .17]); return w; };
  ok('明大前:改札の階は上下のホームに1つずつ', F.ino.length === 2, 2, F.ino.length);
  for (const s of F.ino) { const A = XC.ino, k = s.c, sg = k ? 1 : -1, nm = '明大前 ' + (k ? '上り(東)' : '下り(西)'), e = (u, d) => A.trackV(k, u) + sg * (1.55 + d), y0 = -3.4 + 1.15 - .05 + .89 , P = gap(s.gates, 0); let bad = null, y = 0, n = 0, up = 0;
    ok(nm + ':改札の通路の幅', P.length === 4 && P.every((q) => q[1] >= .55) && P.some((q) => q[1] >= .88), '4通路・0.55m 以上(1つは車いすの 0.88m 以上)', P.map((q) => q[1].toFixed(2)).join('/'));
    for (const st of s.stairs) for (const g of P) { const d = st.d0 + (st.d1 - st.d0) * .27, r = walk(A, [[st.u1 + st.q * 2.6, e(st.u1, 2.4)], [st.u1 + st.q * 1.2, e(st.u1, d)], [st.u0, e(st.u0, d)], [st.u0 - st.q * .6, e(st.u0, d)], [g[0], s.pass.v0 - sg * .5], [g[0], s.pass.vg - sg * 1], [g[0], s.pass.vg + sg * 1.2], [0, s.pass.vg + sg * 2], [0, s.pass.v1 - sg * .4]], s.T0 - 3.4); n += r.n; up = Math.max(up, r.up); if (r.bad && !bad) bad = r.bad; y = r.y; }
    ok(nm + ':ホームから階段・改札を通って外の口まで歩ける', !bad && up >= 8, '段 0.20m まで・頭上 2.0m', bad || n + '点・上がる段 ' + up);
    const c = A.pos(0, s.pass.v1), f = X.prjXY(c.x, c.z), g = X.terH(c.x, c.z); ok(nm + ':渡り廊下の先', k ? Math.abs(f.s - X.HALL) < .35 && Math.abs(f.off) < 14 : Math.abs(y - g) < .15, k ? '高架下の駅舎の壁(東端)' : '西の地表と同じ高さ', k ? 's' + f.s.toFixed(1) + ' / ' + X.HALL.toFixed(1) : (y - g).toFixed(2) + 'm'); }
  { const s = F.seta, A = XC.seta, P = gap(s.gates, 1), vm = mid(s.e0, s.e1); let bad = null, y = 0; for (const g of P) { const r = walk(A, [[s.uE - 3, vm], [s.uG - 1, g[0]], [s.uG + 1, g[0]], [s.U1 + .8, g[0]]], s.y); if (r.bad && !bad) bad = r.bad; y = r.y; } const c = A.pos(s.U1 + .8, vm);
    ok('下高井戸:ホームから改札・階段で地表まで歩ける', !bad && P.length === 2 && P.every((q) => q[1] >= .55) && Math.abs(y - X.terH(c.x, c.z)) < .02, '2通路・段 0.20m まで', bad || '高さの差 ' + (y - X.terH(c.x, c.z)).toFixed(2) + 'm'); }
  // 建築限界:線路の中心から 1.5m(レール面〜+4.3m)に駅の物が無い。世田谷線は終端の車止め(u > −1.8)を除き、その車止めは停車した列車の先
  for (const [nm, k, dy] of [['明大前', 'ino', -3.4], ['下高井戸', 'seta', 0]]) { const A = XC[k], R = .89 + dy; let w = 9, at = ''; for (const t of T) for (const p of t) { if (p[1] < R + .02 || p[1] > R + 4.3) continue; const q = A.uv(p[0], p[2]); if (q.d > 30 || (k === 'seta' && q.u > -1.8)) continue; const u = q.u, v = q.n !== undefined ? q.n : q.v; const d = Math.min(Math.abs(v - A.trackV(0, u)), Math.abs(v - A.trackV(1, u))); if (d < w) { w = d; at = 'u' + u.toFixed(1) + ' v' + v.toFixed(2) + ' 高さ' + (p[1] - R).toFixed(2); } }
    ok(nm + ':駅の物は車両に当たらない', w >= (k === 'ino' ? 1.50 : 1.28), '線路の中心から ' + (k === 'ino' ? 1.5 : 1.28) + 'm 以上', w.toFixed(3) + 'm ' + at); }
  // 待つ人:床の上・縁から 0.9m 以上・物に当たらない・人どうし 0.5m
  { let bad = null; const L = F.people; for (const p of L) { const A = XC[p.line === '井の頭線' ? 'ino' : 'seta'], h = hits(p.x, p.z), y = Math.max(-99, ...h.filter((q) => q < p.y + .3)), q = A.uv(p.x, p.z), v = q.n !== undefined ? q.n : q.v, d = Math.min(Math.abs(v - A.trackV(0, q.u)), Math.abs(v - A.trackV(1, q.u))); 
      if (Math.abs(y - p.y) > .03) bad = '浮く ' + (p.y - y).toFixed(2); else if (h.some((r) => r > p.y + .1 && r < p.y + 1.9)) bad = '物の中 u' + q.u.toFixed(1); else if (d < 1.35 + .9) bad = '縁に近い ' + d.toFixed(2); else if (L.some((o) => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < .45)) bad = '重なる'; if (bad) break; }
    const n = L.filter((p) => p.line === '井の頭線').length; ok('待つ人', !bad && n >= 25 && L.length - n >= 5, '井の頭線 25人以上・世田谷線 5人以上', bad || n + '・' + (L.length - n) + '人'); }
};
