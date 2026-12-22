/* ⑲ 京王5000系・2000系・7000系(verify_car7.js)の実ジオメトリ ⇄ 公表諸元と写真の実測(tools/kn_ref.js)。使い方:node tools/verify_carkn.js [html] */
const path = process.argv[2] || 'keio_elevated_3d.html';
const X = require('./stub_three')(path, 'SERIES:SERIES,KN_WIN:KN_WIN,K7_WIN:K7_WIN,trains:trains,makeCar:makeCar,WIRE_TRO:WIRE_TRO,M_PASS:M_PASS,M_HL:M_HL,M_TL:M_TL,GAUGE:GAUGE');
const ALL = require('./kn_ref');
const rows = []; let ng = 0;
const ok = (name, cond, e, g) => { if (!cond) ng++; rows.push([name, String(e), String(g), cond ? 'OK' : 'NG']); };
const pts = (g) => { const P = g.attributes.position.array, o = []; for (let i = 0; i < P.length; i += 3) o.push([P[i], -P[i + 2], P[i + 1]]); return o; };
const rg = (v, k) => { let a = 1e9, b = -1e9; for (const p of v) { if (p[k] < a) a = p[k]; if (p[k] > b) b = p[k]; } return [a, b]; };
const f = (v) => (Array.isArray(v) ? v.map(f).join('〜') : (+v).toFixed(3));
const nr = (a, b, t) => Math.abs(a - b) <= t;
const cx = (v) => { const r = rg(v, 1), z = rg(v, 2); return [(r[0] + r[1]) / 2, (z[0] + z[1]) / 2, r, z]; };
// 前面の輪郭:中心線(y=0)の三角形と高さ z の交点の最大の X
function noseX(g, z) { const P = g.attributes.position.array, I = g.index ? g.index.array : null, n = I ? I.length : P.length / 3; let m = -9;
  for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map((k) => { const i = 3 * (I ? I[t + k] : t + k); return [P[i], -P[i + 2], P[i + 1]]; });
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (Math.max(Math.abs(a[1]), Math.abs(b[1])) > 1e-4 || (a[2] - z) * (b[2] - z) > 0 || a[2] === b[2]) continue; m = Math.max(m, a[0] + (b[0] - a[0]) * (z - a[2]) / (b[2] - a[2])); } } return m; }
for (const ser of ['5000', '2000']) {
  const R = ALL[ser], S = X.SERIES[ser], G = S.GEO, T = (s) => ser + '系 ' + s;
  /* 車体 */
  const mid = pts(G.shell), cab = pts(G.shellCab);
  ok(T('車体の長さ・幅'), nr(rg(mid, 0)[1] - rg(mid, 0)[0], R.LEN, .01) && nr(rg(mid, 1)[1], R.HWB, .002) && nr(rg(cab, 1)[1], R.HWB, .002), R.LEN + '・半幅 ' + R.HWB, f(rg(mid, 0)[1] - rg(mid, 0)[0]) + '・' + f(rg(mid, 1)[1]));
  ok(T('床・屋根・すそ'), nr(rg(mid, 2)[1], R.ROOF, .005) && nr(rg(mid, 2)[0], R.Z_BOT, .01) && mid.some((p) => nr(p[2], R.Z_FLR, .002)), R.Z_BOT + '/' + R.Z_FLR + '/' + R.ROOF, f(rg(mid, 2)));
  const lead = rg(cab, 0)[1] - rg(cab, 0)[0];
  ok(T('先頭車の車体長'), nr(lead, R.LEAD, .17), R.LEAD + '±0.17m(公表)', f(lead));
  let w = 0; for (const [z, x] of R.NOSE) w = Math.max(w, Math.abs(noseX(G.shellCab, z) - x));
  ok(T('前面の輪郭(中心線)'), w <= (R.NOSE_TOL || .04), R.NOSE.length + '点 ±' + (R.NOSE_TOL || .04), '最大の差 ' + f(w));
  // 平面形:中心から角へ丸く回り込む(z2.4 で、|y|1.0 の X は中心より 0.10〜0.35m 後ろ=9000系〔平らな面と小さい角〕ではない)
  { const row = cab.filter((p) => nr(p[2], 2.40, 1e-3) && p[0] > 9), c = Math.max(...row.map((p) => p[0])), q = row.filter((p) => Math.abs(p[1]) > .92 && Math.abs(p[1]) < 1.08).map((p) => p[0]), a = q.reduce((s, v) => s + v, 0) / q.length;
    ok(T('前面は丸く回り込む'), q.length > 1 && c - a > .06 && c - a < .35, '中心から |y|1.0 で 0.06〜0.35m 後ろ', f(c - a) + '(' + q.length + '点)'); }
  /* 開口の一覧 */
  const W = X.KN_WIN, dw = W.mid.filter((o) => o[6] === 2), sw = W.mid.filter((o) => o[6] === 0 && o[1] - o[0] > 1.5), en = W.mid.filter((o) => o[6] === 0 && o[1] - o[0] < 1.5);
  const eq = (o, e, t) => e.every((v, i) => nr(o[i], v, t || .003));
  ok(T('扉の窓'), dw.length === 8 && R.DOORX.every((d) => [-1, 1].every((s) => dw.some((o) => eq(o, [Math.min(d + s * R.DWIN[0], d + s * R.DWIN[1]), Math.max(d + s * R.DWIN[0], d + s * R.DWIN[1]), R.DWIN[2], R.DWIN[3]])))), '8枚', dw.length + '枚');
  ok(T('扉間の窓(柱が片寄る)'), sw.length === 3 && [-4.7, 0, 4.7].every((g) => sw.some((o) => eq(o, [g - R.WIN[0], g + R.WIN[0], R.WIN[1], R.WIN[2]]) && o[7] > .02)) && nr(S.SP.PIL, R.PIL, .005), '3組・柱は ' + R.PIL + 'm 新宿方へ', sw.length + '組・' + S.SP.PIL);
  ok(T('車端の窓・乗務員扉の窓'), en.length === 2 && en.every((o) => nr(Math.min(Math.abs(o[0]), Math.abs(o[1])), R.END_WIN[0], .003)) && W.cab.some((o) => o[6] === 3 && eq(o, R.CREW_WIN)), '両端・X' + R.CREW_WIN[0], en.length + '枚');
  /* 前面の部品 */
  const F = G.front, side = (g, s) => cx(pts(g).filter((p) => p[1] * s > 0));
  for (const [n, k, r] of [['前照灯', 'hl', R.HL], ['尾灯', 'tl', R.TL], ['識別灯', 'pass', R.PASS]]) {
    // 前照灯は装飾の点線も同じ形に入る(5000系)ので、中心の近く 0.07m の点で見る
    const g = [-1, 1].map((s) => cx(pts(F[k]).filter((p) => p[1] * s > 0 && Math.hypot(Math.abs(p[1]) - r[0], p[2] - r[1]) < (k === 'hl' ? .07 : 9))));
    ok(T(n + 'の位置(左右対称)'), g.every((c, i) => nr(Math.abs(c[0]), r[0], .012) && nr(c[1], r[1], .012)), '±' + r.join('・z'), g.map((c) => f(c[0]) + ',' + f(c[1])).join(' '));
  }
  { const k = pts(F.kind).concat(pts(F.dest)), r = [rg(k, 1), rg(k, 2)], n = pts(F.num), q = [rg(n, 1), rg(n, 2)];
    ok(T('表示器の枠'), nr(r[0][0], R.LED[0], .01) && nr(r[0][1], R.LED[1], .01) && nr(r[1][0], R.LED[2], .01) && nr(r[1][1], R.LED[3], .01), f(R.LED), f(r[0]) + '・' + f(r[1]));
    ok(T('前面の車号の枠(正面から見て左)'), nr(q[0][0], R.NUM[0], .01) && nr(q[0][1], R.NUM[1], .01) && nr(q[1][0], R.NUM[2], .01) && nr(q[1][1], R.NUM[3], .01), f(R.NUM), f(q[0]) + '・' + f(q[1])); }
  // 前面に貼る物が車体の面から浮きすぎ・沈みがない:貼った点の X − その位置の車体の X(面の方向に測る代わりに、中心から |y|<0.7 の点だけ)
  { let lo = 9, hi = -9; for (const k of ['kind', 'dest', 'num'].concat(F.logo ? ['logo'] : [])) for (const p of pts(F[k])) if (Math.abs(p[1]) < .12) { const d = p[0] - noseX(G.shellCab, p[2]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    ok(T('表示器・車号は面のすぐ外'), lo > 0 && hi < .02, '0〜2cm', f(lo) + '〜' + f(hi)); }
  { // スカート:外の色の頂点(桃色/アイボリー)で、上端・下端・開口
    const P = F.vc.attributes.position.array, C = F.vc.attributes.color.array, v = []; const col = ser === '5000' ? (r, g, b) => r > .4 && g < .05 && b > .08 && b < .4 : (r, g, b) => r > .7 && g > .6 && b > .35;
    for (let i = 0; i < P.length; i += 3) if (col(C[i], C[i + 1], C[i + 2])) v.push([P[i], -P[i + 2], P[i + 1]]);
    const z = rg(v, 2), y = rg(v, 1), K = R.SKIRT, top = v.filter((p) => nr(p[2], z[1], 1e-3)).map((p) => Math.abs(p[1])), c = v.filter((p) => Math.abs(p[1]) < .02).map((p) => p[2]);
    ok(T('スカートの形(上端・下端・幅・開口)'), v.length > 60 && nr(z[1], K.ZT, .01) && nr(z[0], K.ZB, .01) && nr(y[1], K.HW, .01) && nr(-y[0], K.HW, .01) && nr(Math.min(...top), K.OPEN, .01) && nr(Math.max(...c), K.OPENB, .01),
      [K.ZT, K.ZB, K.HW, K.OPEN, K.OPENB].join('/'), [z[1], z[0], y[1], Math.min(...top), Math.max(...c)].map(f).join('/')); }
  /* 台車・冷房・パンタ・車内 */
  { const b = pts(G.near[0]).filter((p) => p[2] < .02 && p[2] > -.02), ax = [...new Set(b.map((p) => Math.round(p[0] * 20) / 20))]; const want = [-1, 1].flatMap((s) => [-1, 1].map((q) => s * R.BOGIE_X + q * R.WB / 2));
    ok(T('近くの台車:車軸の位置と車輪の下端'), want.every((x) => ax.some((a) => nr(a, x, .12))) && b.length > 8, want.map((x) => x.toFixed(2)).join(' '), ax.sort((a, b) => a - b).join(' '));
    const mean = (g) => { const c = g.attributes.color.array; let m = 0; for (let i = 0; i < c.length; i++) m += c[i] / c.length; return m; }, m = mean(G.near[0]), m8 = mean(X.SERIES['8000'].GEO.near[0]);
    ok(T('台車は明るい灰'), m > 2 * m8, '8000系(粉で汚れた灰褐色)の2倍より明るい', f(m) + ' / ' + f(m8)); }
  require('./ac_check')(ok, T('冷房装置'), G.acN, G.ac, 'CU', { L: R.AC_L, TOP: R.AC_TOP, W: 1.07 });
  { const t = rg(pts(G.panto.shoe).filter((p) => Math.abs(p[1]) <= .62), 2)[1]; ok(T('すり板が架線に接する'), nr(t, X.WIRE_TRO, .005), X.WIRE_TRO, f(t)); }
  /* 編成と走行列車 */
  const fm = Object.values(S.forms)[0];
  ok(T('編成(車番・パンタ・電動車)'), JSON.stringify([fm.cars, fm.panto, fm.motor]) === JSON.stringify([R.CARS, R.PANTO, R.MOTOR]), R.CARS[0] + '〜' + R.CARS[9], fm.cars.join(' '));
  const t = X.trains.find((q) => q.cars.every((c) => c.userData.k8.series === ser));
  let bad = t ? null : '列車が無い';
  if (t) t.cars.forEach((c, j) => { const o = c.userData.k8, n = t.dir > 0 ? 10 - j : j + 1, u = c.userData.bodyMat.userData.k8.uni.uHx.value, gs = new Set(); c.traverse((q) => { if (q.geometry) gs.add(q.geometry); });
    if (c.userData.body.geometry !== G.shell && c.userData.body.geometry !== G.shellCab) bad = bad || o.num + ' の車体';
    // シェルの+x が新宿方(東)か:下り(西へ)の車体ローカル+x は西。最後尾はシェルを180°回す
    const e = (t.dir > 0 ? -1 : 1) * (j === 9 ? -1 : 1); if (u.x !== e) bad = bad || o.num + ' の新宿方の向き ' + u.x;
    const big = R.BIG && o.num === R.BIG.CAR; if (!!u.y !== !!big) bad = bad || o.num + ' の大型窓の印 ' + u.y;
    if (big && !gs.has(e > 0 ? G.glassBig : G.glassBigR)) bad = bad || o.num + ' の大型窓のガラス';
    if (o.num !== R.CARS[n - 1]) bad = bad || o.num + ' の位置'; });
  ok(T('走行列車(車体・新宿方の向き・5号車)'), !bad, '10両とも', bad || (t.dir > 0 ? '下り' : '上り') + '10両とも');
  if (R.BIG) { const A = X.KN_WIN.big.filter((o) => o[1] - o[0] > 1.9), B = X.KN_WIN.bigR.filter((o) => o[1] - o[0] > 1.9), e = [R.BIG.X - R.BIG.HW, R.BIG.X + R.BIG.HW, ...R.BIG.Z];
    ok(T('5号車の大型窓'), A.length === 1 && eq(A[0], e) && !A[0][7] && B.length === 1 && eq(B[0], [-e[1], -e[0], e[2], e[3]]), f(e) + '・柱なし・左右の鏡像', A.concat(B).map((o) => f(o.slice(0, 4))).join(' / ')); }
  // 識別灯は各停以外の先頭だけ・灯火
  { let b = null; for (const [k, l, want] of [['特急', 'head', 1], ['急行', 'head', 1], ['各停', 'head', 0], ['特急', 'tail', 0]]) { const c = X.makeCar({ cabF: true, hachi: 1, num: R.CARS[9], series: ser, lights: l, sign: { kind: k, dest: '新宿' }, crowd: null }), m = new Set(); c.traverse((q) => { if (q.material) m.add(q.material); });
      if (m.has(X.M_PASS) !== !!want || m.has(X.M_HL) !== (l === 'head') || m.has(X.M_TL) !== (l === 'tail')) b = b || k + l; }
    ok(T('灯火と識別灯(各停以外で点く)'), !b, '4通り', b || '4通り'); }
}
require('./verify_car7')(X, ALL['7000'], ok, { pts, rg, f, nr, noseX });
console.log('=== 京王5000系・2000系・7000系:実ジオメトリ ⇄ 公表諸元と写真の実測 ===');
for (const r of rows) console.log(r[3] + '  ' + r[0] + ' | 基準 ' + r[1] + ' | ' + r[2]);
console.log(ng ? 'RESULT: FAIL(' + ng + '項目NG)' : 'RESULT: PASS(' + rows.length + '項目)'); process.exit(ng ? 1 : 0);
