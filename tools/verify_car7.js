/* ⑲の続き:京王7000系(7721F)の実ジオメトリ ⇄ 写真の実測と公表値(tools/kn_ref.js の '7000')。verify_carkn.js から呼ぶ */
module.exports = function (X, R, ok, H) {
  const { pts, rg, f, nr, noseX } = H, S = X.SERIES['7000'], T = (s) => '7000系 ' + s;
  if (!S) { ok(T('形式がある'), false, 'SERIES に 7000', '無い'); return; }
  const G = S.GEO, F = G.front, mid = pts(G.shell), cab = pts(G.shellCab), box = (v) => [...rg(v, 1), ...rg(v, 2)], near = (a, b, t) => a.every((x, i) => nr(x, b[i], t));
  ok(T('車体の長さ・幅'), nr(rg(mid, 0)[1] - rg(mid, 0)[0], R.LEN, .01) && nr(rg(mid, 1)[1], R.HWB, .002) && nr(rg(cab, 1)[1], R.HWB, .002) && nr(-rg(cab, 1)[0], R.HWB, .002), R.LEN + '・半幅 ' + R.HWB, f(rg(mid, 0)) + '・' + f(rg(mid, 1)));
  ok(T('すそ・床・屋根'), nr(rg(mid, 2)[0], R.Z_BOT, .01) && nr(rg(mid, 2)[1], R.ROOF, .01) && mid.some((p) => nr(p[2], R.Z_FLR, .002)), [R.Z_BOT, R.Z_FLR, R.ROOF].join('/'), f(rg(mid, 2)));
  { let w = 0; for (const [z, x] of R.NOSE) w = Math.max(w, Math.abs(noseX(G.shellCab, z) - x));
    ok(T('前面の輪郭(中心線。ほぼ垂直)'), w <= R.NOSE_TOL, R.NOSE.length + '点 ±' + R.NOSE_TOL, '最大の差 ' + f(w));
    const at = (y) => { const q = cab.filter((p) => nr(p[2], 2.5, .01) && p[0] > 9 && Math.abs(Math.abs(p[1]) - y) < .05).map((p) => p[0]); return q.length ? q.reduce((s, v) => s + v, 0) / q.length : NaN; }, c = noseX(G.shellCab, 2.5);
    ok(T('前面は平らな折妻(角だけ丸い)'), c - at(1.0) > .01 && c - at(1.0) < .05 && c - at(1.25) < .08 && c - at(1.383) > .1, '|y|1.0 で 1〜5cm・角で 10cm 以上', [1.0, 1.25, 1.383].map((y) => f(c - at(y))).join('/')); }
  /* 開口:外枠から黒いゴムの幅 FW を引いたガラスの縁を、写真のガラスの縁と比べる(±1.2cm) */
  const W = X.K7_WIN, fw = S.SP.FW, gl = (o) => [o[0] + fw, o[1] - fw, o[2] + fw, o[3] - fw], of = (L, k) => L.filter((o) => o[6] === k);
  const hit = (L, c, r) => [-1, 1].every((s) => L.some((o) => near(gl(o), [Math.min(c + s * r[0], c + s * r[1]), Math.max(c + s * r[0], c + s * r[1]), r[2], r[3]], .012)));
  ok(T('下降窓(扉間に2枚ずつ+車端)'), of(W.mid, 0).length === 8 && of(W.cab, 0).length === 7 && [-4.7, 0, 4.7].every((c) => hit(of(W.mid, 0), c, R.WIN)) && hit(of(W.mid, 0), 0, [...R.END, R.WIN[2], R.WIN[3]]), '中間車8・先頭車7', of(W.mid, 0).length + '・' + of(W.cab, 0).length);
  ok(T('戸袋窓(扉の両側。先頭車の扉1の前は無い)'), of(W.mid, 1).length === 8 && of(W.cab, 1).length === 7 && R.DOORX.every((d) => hit(of(W.mid, 1), d, R.TWIN)) && !of(W.cab, 1).some((o) => o[0] > 7.5), '8・7枚', of(W.mid, 1).length + '・' + of(W.cab, 1).length);
  ok(T('扉の窓・乗務員扉の窓'), of(W.mid, 2).length === 8 && R.DOORX.every((d) => hit(of(W.mid, 2), d, R.DWIN)) && of(W.cab, 3).length === 1 && near(gl(of(W.cab, 3)[0]), R.CREW_WIN, .012), '8枚・1枚', of(W.mid, 2).length + '・' + of(W.cab, 3).map((o) => f(gl(o))).join());
  /* 前面の部品 */
  const side = (g, s) => pts(g).filter((p) => p[1] * s > 0), mir = (r, s) => [Math.min(s * r[0], s * r[1]), Math.max(s * r[0], s * r[1]), r[2], r[3]];
  for (const [n, k, r] of [['前照灯', 'hl', R.HL], ['尾灯', 'tl', R.TL], ['識別灯', 'pass', R.PASS]]) ok(T(n + '(左右対称)'), [-1, 1].every((s) => near(box(side(F[k], s)), mir(r, s), .006)), f(r), f(box(side(F[k], 1))));
  { const v = pts(F.case).filter((p) => p[2] > 1.24 && p[2] < 1.70 && p[0] > 9.755 - .1 && Math.abs(Math.abs(p[1]) - 1.0725) < .1601 && Math.abs(p[1]) > .5), out = v.map((p) => p[0] - noseX(G.shellCab, p[2]) + Math.max(0, Math.abs(p[1]) - .4) * .04);
    ok(T('灯火の箱は面から 4〜7cm 出る'), v.length > 80 && Math.max(...out) > .04 && Math.max(...out) < .07 && nr(rg(v, 2)[0], R.LAMP[2], .008) && nr(rg(v, 2)[1], R.LAMP[3], .008), 'z ' + R.LAMP[2] + '〜' + R.LAMP[3], f(Math.max(...out)) + '・' + f(rg(v, 2))); }
  for (const [n, k, r] of [['車号の窓(向かって左)', 'num', R.NUM], ['行先(中央)', 'dest', R.DEST], ['種別(向かって右)', 'kind', R.KIND], ['KEIO(向かって右の帯の上)', 'logo', R.LOGO]]) ok(T(n), near(box(pts(F[k])), r, .006), f(r), f(box(pts(F[k]))));
  { let lo = 9, hi = -9; for (const k of ['kind', 'dest', 'num', 'logo', 'pass']) for (const p of pts(F[k])) { const d = p[0] - noseX(G.shellCab, p[2]) + Math.max(0, Math.abs(p[1]) - .4) * .04 + .2 * (1 - Math.sqrt(1 - Math.pow(Math.abs(p[1]) / 1.385, 16))); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    ok(T('貼る物は面のすぐ外'), lo > .001 && hi < .012, '1〜12mm', f(lo) + '〜' + f(hi)); }
  /* スカート:明るい灰の頂点。角窓は片側だけで、向きの違う形では反対の側 */
  { const K = R.SKIRT, sk = (g) => { const P = g.attributes.position.array, C = g.attributes.color.array, v = []; for (let i = 0; i < P.length; i += 3) if (C[i] > .55 && C[i + 2] > C[i]) v.push([P[i], -P[i + 2], P[i + 1]]); return v; };
    const a = sk(F.vc), b = F.vcR ? sk(F.vcR) : [], z = rg(a, 2), top = a.filter((p) => nr(p[2], K.ZT, .002)).map((p) => Math.abs(p[1])), bot = a.filter((p) => nr(p[2], K.ZB, .002)).map((p) => Math.abs(p[1])), cen = a.filter((p) => Math.abs(p[1]) < .01).map((p) => p[2]);
    ok(T('スカートの形(上端・下端・幅・開口)'), nr(z[1], K.ZT, .005) && nr(z[0], K.ZB, .005) && nr(Math.max(...top), K.HT, .005) && nr(Math.max(...bot), K.HB, .005) && nr(Math.min(...top), K.OPEN, .005) && nr(Math.max(...cen), K.OPENB, .005), [K.ZT, K.ZB, K.HT, K.HB, K.OPEN, K.OPENB].join('/'), [z[1], z[0], Math.max(...top), Math.max(...bot), Math.min(...top), Math.max(...cen)].map(f).join('/'));
    const hole = (v, s) => [K.HOLE[0], K.HOLE[1]].every((y) => v.some((p) => nr(p[1], s * y, .004) && nr(p[2], K.HOLE[2], .004)));
    ok(T('スカートの角窓は編成の同じ側だけ'), hole(a, 1) && !hole(a, -1) && hole(b, -1) && !hole(b, 1), '新宿方の先頭車は向かって右・京王八王子方は左', [hole(a, 1), hole(a, -1), hole(b, -1), hole(b, 1)].join(' ')); }
  /* 正面から見た輪郭:側面の表示灯のほかは車体の幅の外へ出ない(手すり・雨どい) */
  { const m = Math.max(...pts(G.detailCab).concat(pts(G.detail)).map((p) => Math.abs(p[1]))); ok(T('手すりと雨どいは車体の幅の内'), m < R.HWB + .0016, '半幅 ' + R.HWB + '+1.5mm 以内', f(m)); }
  { const L = R.SLED, v = pts(G.sideLed), a = v.filter((p) => p[1] > 0), b = v.filter((p) => p[1] < 0); ok(T('側面の表示器(中央からやや寄る。両側で点対称)'), near([...rg(a, 0), ...rg(a, 2)], L, .006) && near([...rg(b, 0), ...rg(b, 2)], [-L[1], -L[0], L[2], L[3]], .006), f(L), f(rg(a, 0)) + '・' + f(rg(b, 0))); }
  /* 台車:車軸・車輪の下端・レールの上。側ばりは軸の上で高く中央で深く落ちる(写真) */
  G.near.forEach((g, i) => { const v = pts(g), want = [-1, 1].flatMap((s) => [-1, 1].map((q) => s * R.BOGIE_X + q * R.WB[i] / 2)), low = v.filter((p) => Math.abs(p[2]) < .02).map((p) => p[0]), zb = Math.min(...v.map((p) => p[2]));
    const up = (x) => { let m = -9; for (let t = 0; t < v.length; t += 3) for (let k = 0; k < 3; k++) { const a = v[t + k], b = v[t + (k + 1) % 3]; if (Math.abs(Math.abs(a[1]) - Math.abs(v[0][1])) > .002 || Math.abs(Math.abs(b[1]) - Math.abs(v[0][1])) > .002 || (a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue; m = Math.max(m, a[2] + (b[2] - a[2]) * (x - a[0]) / (b[0] - a[0])); } return m; };
    const h = R.WB[i] / 2, za = up(R.BOGIE_X + h), zc = up(R.BOGIE_X);
    ok(T('近くの台車(' + (i ? 'TS-824 付随' : 'TS-823 動力') + '):車軸・車輪の下端・中央の落ちた側ばり'), want.every((x) => low.some((a) => nr(a, x, .12))) && zb > -.03 && zb < -.015 && nr(za, .84, .03) && nr(zc, .545, .03), want.map((x) => x.toFixed(2)).join(' ') + '・フランジの下端 −1.5〜−3cm・軸の上 0.84・中央 0.545', '下端 ' + f(zb) + '・' + f(za) + '・' + f(zc)); });
  require('./ac_check')(ok, T('冷房装置'), G.acN, G.ac, 'RPU', { L: R.AC_L, TOP: R.AC_TOP, W: 1.0, RISE: .20 });
  { const t = rg(pts(G.panto.shoe).filter((p) => Math.abs(p[1]) <= .62), 2)[1]; ok(T('すり板が架線に接する'), nr(t, X.WIRE_TRO, .005), X.WIRE_TRO, f(t)); }
  /* 面の向き:近くの部品の法線と巻き順 */
  { let bad = 0; for (const g of [F.case, F.vc, F.vcR, G.near[0], G.near[1], G.sideFit, G.detailCab, G.acN]) { const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i += 9) { const u = [0, 1, 2].map((k) => P[i + 3 + k] - P[i + k]), w = [0, 1, 2].map((k) => P[i + 6 + k] - P[i + k]), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (Math.hypot(...c) > 1e-7 && c[0] * N[i] + c[1] * N[i + 1] + c[2] * N[i + 2] <= 0) bad++; } }
    ok(T('部品の面の向き(法線と巻き順)'), !bad, '裏返り 0', bad); 
    const front = (g) => { const P = g.attributes.position.array, N = g.attributes.normal.array; let n = 0; for (let i = 0; i < P.length; i += 9) if (N[i] < .5) n++; return n; }; ok(T('前面に貼る物は前を向く'), ['hl', 'tl', 'pass', 'num', 'dest', 'kind', 'logo'].every((k) => !front(F[k])), '後ろ向き 0', ['hl', 'tl', 'pass', 'num', 'dest', 'kind', 'logo'].map((k) => front(F[k])).join('/')); }
  /* 編成と走行列車 */
  const fm = S.forms['7721F'] || {};
  ok(T('編成 7721F(車番・パンタ・電動車)'), JSON.stringify([fm.cars, fm.panto, fm.motor]) === JSON.stringify([R.CARS, R.PANTO, R.MOTOR]), R.CARS.join(' '), (fm.cars || []).join(' '));
  const t = X.trains.find((q) => q.cars.every((c) => c.userData.k8.series === '7000')); let bad = t ? null : '列車が無い';
  if (t) t.cars.forEach((c, j) => { const o = c.userData.k8, n = t.dir > 0 ? 10 - j : j + 1, e = (t.dir > 0 ? -1 : 1) * (j === 9 ? -1 : 1), gs = new Set(); c.traverse((q) => { if (q.geometry) gs.add(q.geometry); });
    if (o.num !== R.CARS[n - 1]) bad = bad || o.num + ' の位置'; if (!!o.panto !== R.PANTO.includes(n)) bad = bad || o.num + ' のパンタ';
    if (c.userData.body.geometry !== G.shell && c.userData.body.geometry !== G.shellCab) bad = bad || o.num + ' の車体';
    if (j === 0 || j === 9) { const want = e > 0 ? F.vc : F.vcR; if (!gs.has(want)) bad = bad || o.num + ' のスカートの向き'; } });
  ok(T('走行列車(車番・パンタ・スカートの向き)'), !bad, '10両とも', bad || (t.dir > 0 ? '下り' : '上り') + '10両とも');
  { let b = null; for (const [k, l, want] of [['特急', 'head', 1], ['急行', 'head', 1], ['各停', 'head', 0], ['特急', 'tail', 0]]) { const c = X.makeCar({ cabF: true, hachi: 1, num: '7771', series: '7000', lights: l, sign: { kind: k, dest: '新宿' }, crowd: null }), m = new Set(); c.traverse((q) => { if (q.material) m.add(q.material); }); c.parent.remove(c);
      if (m.has(X.M_PASS) !== !!want || m.has(X.M_HL) !== (l === 'head') || m.has(X.M_TL) !== (l === 'tail')) b = b || k + l; }
    ok(T('灯火と識別灯(各停以外で点く)'), !b, '4通り', b || '4通り'); }
};
