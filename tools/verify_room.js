/* ㉑ 近くの車内(9-10b章)と車内の眺め ⇄ 公表の値・写真から読んだ特徴(reference/interior/README.md から写す。HTML の表は読まない)
   使い方:node tools/verify_room.js [html] */
const path = process.argv[2] || 'keio_elevated_3d.html';
const X = require('./stub_three')(path, 'SERIES:SERIES,trains:trains,placeTrain:placeTrain,lodCar:lodCar,camera:camera,THREE:THREE,IN:IN,setInCar:setInCar,inCarCam:inCarCam,inCarCar:inCarCar,inCarWalk:inCarWalk,setRide:setRide,K8M:K8M,setChase:setChase');
const rows = []; let ng = 0;
const ok = (n, c, e, g) => { if (!c) ng++; rows.push([n, String(e), String(g), c ? 'OK' : 'NG']); };
/* 基準:n=扉間・車端の人数/w=1人分の幅[m](5000系は肘掛けの分だけ広い)/seat・aisle=座席と通路の床の色味(判定の関数。リニアの r,g,b)/strap=つり革の形 */
const REF = {
  '8000': { n: 7, ne: 4, w: .440, we: .440, ceil: 2.245, flr: 1.147, seat: (r, g, b) => g > 1.3 * r && g > b, seatN: '緑', aisle: (r, g, b) => r > b && r < 2.6 * b && r > .15, scr: 2 },
  '9000': { n: 7, ne: 4, w: .450, we: .450, ceil: 2.270, flr: 1.130, seat: (r, g, b) => r > 2.5 * g && b > 1.8 * g && b < r, seatN: 'ローズ', aisle: (r, g, b) => r > .5 && g > .45, scr: 2 },
  '7000': { n: 7, ne: 4, w: .430, we: .430, seat: (r, g, b) => r > 3 * g && r > 2.5 * b, seatN: 'ローズ', aisle: (r, g, b) => r > 1.3 * b && r < .5, scr: 2 },
  '5000': { n: 6, ne: 3, w: .460, we: .505, seat: (r, g, b) => r > b && r < 1.7 * b && r > .15, seatN: '灰茶', aisle: (r, g, b) => r < .10 && r > b, scr: 2, cscr: true },
  '2000': { n: 7, ne: 4, w: .450, we: .450, seat: (r, g, b) => r > 1.4 * g && g > 1.8 * b, seatN: '橙', aisle: (r, g, b) => b > 2 * r, scr: 2 },
};
const DOORX = [-7.05, -2.35, 2.35, 7.05], DW = 1.30;
const near = (a, b, t) => Math.abs(a - b) <= t;
X.setRide(false);
// カメラを遠くへ/列車の1両のそばへ
const at = (c, d) => { X.camera.position.set(c.position.x + d, c.position.y + 2, c.position.z); X.lodCar(c); };
const find = (ser) => { for (const t of X.trains) if (t.cars[0].userData.k8.series === ser) return t; };
const seen = new Set();
for (const ser of Object.keys(REF)) {
  const R = REF[ser], t = find(ser), T = (s) => ser + '系 ' + s;
  if (!t) { ok(T('走行列車'), false, 'ある', '無い'); continue; }
  t.x = 3300; X.placeTrain(t);
  const mid = t.cars.find((c) => !c.userData.k8.cabF && !c.userData.k8.cabR && !(c.userData.roomLod && c.userData.roomLod.big)), cab = t.cars[0];
  at(mid, 400); const far = mid.userData.roomLod && mid.userData.roomLod.m.geometry; at(mid, 60); const g60 = mid.userData.roomLod.m.geometry; at(mid, 8); const G = mid.userData.roomLod.m.geometry;
  const N = (g) => g.attributes.position.array.length / 9;
  at(mid, 400); const back = mid.userData.roomLod.m.geometry;
  ok(T('近くだけ細かい車内'), far === g60 && G !== far && back === far && N(G) > 3 * N(far) && N(G) < 48000, '34m の内だけ・3倍以上・4.8万三角形まで', N(far) + '→' + N(G));
  for (const [nm, c] of [['中間車', mid], ['先頭車', cab]]) {
    at(c, 8); const g = c.userData.roomLod.m.geometry, I = g.userData.room, P = g.attributes.position.array, C = g.attributes.color.array, Q = [], isCab = nm === '先頭車'; at(c, 400);
    for (let i = 0; i < P.length; i += 3) Q.push([P[i], -P[i + 2], P[i + 1]]);
    if (!I) { ok(T(nm + ' 近くの車内'), false, 'ある', '無い'); continue; }
    const F = X.SERIES[ser].SP.Z_FLR, S = Q.slice(0, I.base);          // S=乗客と画面を除いた物
    // 座席:区画ごとの人数と幅、扉の開口に掛からない
    const bay = (x) => DOORX.filter((d) => d < x).length, cnt = {}; for (const [x, s, w] of I.seats) { const k = bay(x) + '|' + s; (cnt[k] = cnt[k] || []).push([x, w]); }
    const want = (b) => (b > 0 && b < 4 ? R.n : isCab && b === 4 ? 0 : R.ne); let badN = null, badW = 0;
    for (let b = 0; b < 5; b++) for (const s of [-1, 1]) { const L = (cnt[b + '|' + s] || []).sort((p, q) => p[0] - q[0]); if (L.length !== want(b) && !badN) badN = '区画' + b + ' ' + L.length + '人';
      for (let i = 0; i + 1 < L.length; i++) badW = Math.max(badW, Math.abs(L[i + 1][0] - L[i][0] - (b > 0 && b < 4 ? R.w : R.we)));
      if (b > 0 && b < 4 && L.length) for (const e of [L[0][0] - L[0][1] / 2, L[L.length - 1][0] + L[0][1] / 2]) if (DOORX.some((d) => Math.abs(e - d) < DW / 2)) badN = badN || '扉に掛かる'; }
    ok(T(nm + ' 座席の人数'), !badN, '扉間 ' + R.n + '・車端 ' + R.ne + '(運転台の側は無し)', badN || I.seats.length + '席'); ok(T(nm + ' 1人分の幅'), badW <= .030, R.w + '/' + R.we + '±0.03m', '最大の差 ' + badW.toFixed(3));
    // 座面の高さ・色:座席の中央、内壁から 0.40m の真上の面
    const top = (x, y, zmax) => { let z = -9, c0 = null; for (let i = 0; i < I.base; i += 3) { const a = Q[i], b = Q[i + 1], d = Q[i + 2], D = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]); if (Math.abs(D) < 1e-9) continue;
      const u = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / D, v = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const h = u * a[2] + v * b[2] + (1 - u - v) * d[2]; if (h > z && h < F + zmax) { z = h; c0 = [C[3 * i], C[3 * i + 1], C[3 * i + 2]]; } } return [z - F, c0]; };
    let badZ = null, sum = [0, 0, 0], m = 0; const hw = X.SERIES[ser].SP.HWB - .055;
    for (const [x, s] of I.seats.filter((q) => bay(q[0]) > 0 && bay(q[0]) < 4)) for (const dx of [-.1, .02, .1]) for (const w of [.33, .40, .47]) { const [z, c0] = top(x + dx, s * (hw - w), .60); if (!(z > .40 && z < .48)) badZ = z.toFixed(2); else { m++; for (let k = 0; k < 3; k++) sum[k] += c0[k]; } }
    sum = sum.map((v) => v / Math.max(1, m)); ok(T(nm + ' 座面の高さ'), !badZ && m > 50, '床から 0.40〜0.48m', badZ || m + '点'); ok(T(nm + ' 座席の色'), R.seat(...sum), R.seatN, sum.map((v) => v.toFixed(2)).join(','));
    { const [z, c0] = top(.3, .05, .3); ok(T(nm + ' 通路の床の色'), near(z, 0, .01) && c0 && R.aisle(...c0), '写真のとおり', c0 ? c0.map((v) => v.toFixed(2)).join(',') : '無い'); }
    // 通路と扉の前が空いている・外板の中に収まる・天井
    let ais = 0, dr = 0, out = 0; for (const p of S) { const z = p[2] - F; if (z > .05 && z < 1.55 && Math.abs(p[1]) < .55 && Math.abs(p[0]) < 8.3) ais++; if (z > .05 && z < (Math.abs(p[1]) < .60 ? 1.55 : 1.80) && Math.abs(p[1]) > .40 && Math.abs(p[1]) < hw - .11 && DOORX.some((d) => Math.abs(p[0] - d) < DW / 2 - .02)) dr++; }
    for (const p of Q) if (Math.abs(p[1]) > X.SERIES[ser].SP.HWB || p[2] < F - .12 || p[2] > I.ceil + .001 || Math.abs(p[0]) > 9.75) out++;
    ok(T(nm + ' 通路(幅 1.1m)と扉の前が空いている'), ais === 0 && dr === 0, '通路は 1.55m(つり革の下)・扉は 1.8m まで何も無い', ais + '・' + dr + '点'); ok(T(nm + ' 車体の中に収まる'), out === 0 && (!R.ceil || near(I.ceil - F, R.ceil, .003)), '天井 ' + (R.ceil || '-'), out + '点・天井 ' + (I.ceil - F).toFixed(3));
    // 面の表が見える側:巻き順の向きと法線が同じ
    let bad = 0; const Nn = g.attributes.normal.array; for (let i = 0; i < I.base; i += 3) { const a = [0, 1, 2].map((k) => [P[3 * (i + k)], P[3 * (i + k) + 1], P[3 * (i + k) + 2]]), u = a[1].map((v, k) => v - a[0][k]), v = a[2].map((q, k) => q - a[0][k]); const cx = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...cx) > 1e-9 && cx[0] * Nn[3 * i] + cx[1] * Nn[3 * i + 1] + cx[2] * Nn[3 * i + 2] < 0) { bad++; if (process.env.DBG && bad < 6) console.log(ser, nm, a.map((v) => v.map((q) => q.toFixed(3)).join(' ')).join(' | '), [Nn[3 * i], Nn[3 * i + 1], Nn[3 * i + 2]].map((q) => q.toFixed(2)).join(' ')); } }
    ok(T(nm + ' 面の向き'), bad === 0, '0', bad);
    const want2 = isCab ? 4 : 8; ok(T(nm + ' 扉の上の画面'), I.screens.filter((q) => Math.abs(q[1]) > 1 && DOORX.some((d) => Math.abs(q[0] - d) < .5)).length === 8 * R.scr && (!R.cscr || I.screens.some((q) => Math.abs(q[1]) < .5)), '扉8か所×' + R.scr, I.screens.length + '面'); ok(T(nm + ' つり革'), I.straps > 60 && I.straps < 140, '60〜140本', I.straps);
    seen.add(ser);
  }
}
/* 2000系の5号車:大型窓の区画に座席が無く、中央に島がある。島の側=大型窓のガラスの側 */
{ const t = find('2000'), c = t.cars.find((q) => q.userData.k8.num === '2551'); at(c, 8); const g = c.userData.roomLod.m.geometry, I = g.userData.room || { seats: [] }; let gl = null; c.traverse((o) => { if (o.isMesh && o.material === X.K8M.glass) { const P = o.geometry.attributes.position.array; for (let i = 0; i < P.length; i += 9) { const xs = [P[i], P[i + 3], P[i + 6]], w = Math.max(...xs) - Math.min(...xs), z0 = Math.min(P[i + 1], P[i + 4], P[i + 7]); if (w > 1.9 && z0 < 1.75) gl = (Math.max(...xs) + Math.min(...xs)) / 2; } } });
  const mid = I.island ? (I.island[0] + I.island[1]) / 2 : 99; ok('2000系 5号車のひだまりスペース', !!I.island && gl !== null && near(mid, gl, .1) && !I.seats.some((q) => Math.abs(q[0] - mid) < 1.7), '大型窓の区画に島があり座席が無い', '島 ' + mid.toFixed(2) + '・大型窓 ' + (gl === null ? '-' : gl.toFixed(2))); at(c, 400); }
/* 車内の眺め:目は車両の中・床から 1.4〜1.7m、近い面が 0.2m 以下、終われば 2m に戻る。乗っている車両のガラスは描かず、降りれば戻る */
{ let bad = [], n = 0; const T = X.THREE;
  for (let i = 0; i < X.trains.length; i++) { const t = X.trains[i]; t.x = 3000 + 40 * i; X.placeTrain(t); X.setInCar(true, i); for (const w of [0, 3, 99, -99]) { X.inCarWalk(w); X.inCarCam(); const c = X.inCarCar(), p = X.camera.position, q = c.quaternion, d = new T.Vector3(p.x - c.position.x, p.y - c.position.y, p.z - c.position.z), iq = new T.Quaternion(-q.x, -q.y, -q.z, q.w); d.applyQuaternion(iq); n++;
      const F = X.SERIES[c.userData.k8.series].SP.Z_FLR; if (t.cars.indexOf(c) < 0 || Math.abs(d.x) > 9 || Math.abs(d.z) > .3 || d.y - F < 1.4 || d.y - F > 1.7) bad.push(i + ':' + [d.x, d.y, d.z].map((v) => v.toFixed(2)).join(',')); }
    X.lodCar(X.inCarCar()); X.inCarCam(); }
  ok('車内の眺め:目の位置', !bad.length && n === 4 * X.trains.length, '7本とも車内・床から 1.4〜1.7m', bad[0] || n + '点'); const nr0 = X.camera.near;
  const c = X.inCarCar(), glass = () => c.userData.fine.filter((m) => m.material.blending === T.MultiplyBlending).map((m) => m.visible); const gin = glass(); X.setChase(true); const gout = glass(), off = !X.IN.on, nr1 = X.camera.near; X.setChase(false);
  ok('車内の眺め:近い面とガラス', nr0 <= .2 && nr1 === 2 && off && gin.length >= 2 && gin.every((v) => !v) && gout.every((v) => v === c.userData.hi), '0.2m 以下→2m・ガラスは降りれば戻る', nr0 + '→' + nr1 + '・' + gin.join('/') + '→' + gout.join('/')); }
console.log('=== 車内 ⇄ 公表の値と写真の特徴 ==='); for (const r of rows) console.log(r[3] + '  ' + r[0] + ' | 基準 ' + r[1] + ' | ' + r[2]);
console.log(ng ? 'RESULT: FAIL(' + ng + '項目NG)' : 'RESULT: PASS(' + rows.length + '項目)'); process.exit(ng ? 1 : 0);
