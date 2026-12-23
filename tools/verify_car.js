// 京王8000系(v4):生成された"実ジオメトリ"を測って実測値と照合する。④
//
//   2026-10 に車体を v4(reference/keio8000_v4/、利用者提供の Blender 用モデル)へ
//   差し替えた。寸法の根拠は ref/keio8000_measured_v4.md(RailFile.jp 8714編成の
//   山側・海側の編成写真を 60px/m で測った値と、前面写真の実測)。
//
//   役割分担:
//     auto_check.py      … HTML の諸元表(K8)の数値そのものを検査する(ソースレベル)
//     verify_car.js(本)… HTML を実行し、出来上がった頂点・部品の位置を測る(形)
//     verify_k8render.js … 実際に描いた画素を v4 の照合ツールで測る(塗り分け)
//   塗り分け(帯・窓・扉・前面の黒)はシェーダなので頂点には現れない。それは⑩で見る。
//
//   基準値はすべて下の REF(実測表から写した値)で持つ。HTML から読まない。
//   使い方: node tools/verify_car.js [keio_elevated_3d.html]
const path = process.argv[2] || 'keio_elevated_3d.html';
const X = require('./stub_three')(path,
  'K8:K8,K8GEO:K8GEO,K8_WIN:K8_WIN,K8_FORMATIONS:K8_FORMATIONS,K9_FORMATIONS:K9_FORMATIONS,SERIES:SERIES,makeCar:makeCar,' +
  'setCarDoors:setCarDoors,k8nose:k8nose,trains:trains,parkedCars:parkedCars,' +
  'WIRE_TRO:WIRE_TRO,RAIL_OFF:RAIL_OFF,GAUGE:GAUGE,RAIL_W:RAIL_W,RAIL_TOP:RAIL_TOP,' +
  'seatCar:seatCar,frame:frame,railY:railY,zRunDown:zRunDown,M_HL:M_HL,M_TL:M_TL,' +
  'M_HL_OFF:M_HL_OFF,M_TL_OFF:M_TL_OFF,K8M:K8M,M_PASS:M_PASS,M_PASS_OFF:M_PASS_OFF,' +
  'lodCar:lodCar,camera:camera,K9GEO:K9GEO');

/* ---- 基準値(ref/keio8000_measured_v4.md から。検証側が独立して持つ)---------- */
const REF = {
  LEN: 19.5, PITCH: 20.0, HWB: 1.385,                  // 車体長・連結面間・車体半幅(幅2,770)
  Z_BOT: 1.007, Z_FLR: 1.147,                          // 車体すそ・床面(扉の下端の線)
  Z_SH0: 3.387, Z_CROWN: 3.72,                         // 雨どい・屋根頂部
  BAND_Z: [1.266, 1.520, 1.573, 1.609, 1.650, 1.853, 1.995, 2.908, 2.927, 3.061, 3.198, 3.282],
  DOORX: [-7.05, -2.35, 2.35, 7.05], DOOR_HW: 0.648,  // 扉の中心・開口の半幅
  // 側面の開口(外枠の外側)
  DROP: [[0.021, 0.943]],            // 扉間中心 g からの距離(2連)
  POCKET: [0.895, 1.175],            // 扉中心からの距離
  DWIN: [0.135, 0.546],              // 扉窓(扉中心からの距離)
  END_DROP: [8.466, 9.396], END_POCKET: [7.945, 8.225],
  WZ: [1.995, 2.927], DWZ1: 2.908,
  CREW_WIN: [8.595, 8.95, 2.01, 2.927],
  // 前面の輪郭(中心面)。v4 はこの実測を折れ線で近似しているので、z3.09 付近で最大3.2cm
  // 差がある(v4 の NOSE_PROFILE は (2.52,9.752)→(3.50,9.635) の直線)。許容 0.035m
  NOSE: [[1.80, 9.752], [2.52, 9.752], [3.09, 9.652], [3.53, 9.635], [3.71, 9.29]], NOSE_TOL: 0.035,
  BOGIE_X: 6.88, WB_M: 2.2, WB_T: 2.1, WHEEL_R: 0.43,
  AC_TOP: 4.055, AC_L: 4.38,
  PANTO_FROM_SHINJUKU: [2, 4, 5, 8, 9],                // パンタは新宿方から2・4・5・8・9両目
  CARS_8714F: ['8714', '8014', '8064', '8114', '8164', '8514', '8564', '8214', '8264', '8764'],
  // 9000系 9731F(10両。編成表の公表の並び)。パンタは デハ9000形・デハ9050形の京王八王子寄りに1基
  CARS_9731F: ['9731', '9031', '9081', '9531', '9131', '9581', '9681', '9231', '9281', '9781'],
  PANTO_9731F: [2, 3, 5, 8, 9],
  // 5000系・2000系(2026-12。形は⑲⑳)。車番の千の位で形式・パンタの車両・台車の中心を見分ける
  PANTO_BY: { 8: [2, 4, 5, 8, 9], 9: [2, 3, 5, 8, 9], 5: [2, 3, 5, 8, 9], 2: [2, 3, 5, 8, 9], 7: [2, 3, 5, 8, 9] }, BOGIE_BY: { 8: 6.88, 9: 6.88, 5: 6.90, 2: 6.90, 7: 6.88 },
  TOL: 0.01,
};

const rows = [];
let ng = 0;
function ok(name, cond, expect, got) {
  if (!cond) ng++;
  rows.push([name, String(expect), String(got), cond ? 'OK' : 'NG']);
}
const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? REF.TOL : t);
// Three.js の頂点(x,上,左右)→ v4 座標(x, y=−z, z=上)
function v4pts(geo) {
  const P = geo.attributes.position.array, out = [];
  for (let i = 0; i < P.length; i += 3) out.push([P[i], -P[i + 2], P[i + 1]]);
  return out;
}
const range = (pts, k) => { let lo = 1e9, hi = -1e9; for (const p of pts) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } return [lo, hi]; };

/* ---- 1. 車体シェル(断面と長さ) -------------------------------------------- */
{
  const mid = v4pts(X.K8GEO.shell), cab = v4pts(X.K8GEO.shellCab);
  const xr = range(mid, 0), yr = range(mid, 1), zr = range(mid, 2);
  ok('車体長(中間車)', near(xr[1] - xr[0], REF.LEN), REF.LEN + 'm', (xr[1] - xr[0]).toFixed(3) + 'm');
  ok('車体幅', near(yr[1], REF.HWB) && near(-yr[0], REF.HWB), '±' + REF.HWB, yr[0].toFixed(3) + '〜' + yr[1].toFixed(3));
  ok('車体すそ', near(zr[0], REF.Z_BOT), REF.Z_BOT + 'm', zr[0].toFixed(3) + 'm');
  ok('屋根頂部', near(zr[1], REF.Z_CROWN), REF.Z_CROWN + 'm', zr[1].toFixed(3) + 'm');
  // 垂直な側面の上端(雨どい)。|y|=半幅の頂点の最高点
  const sideTop = Math.max(...mid.filter((p) => Math.abs(Math.abs(p[1]) - REF.HWB) < 1e-4).map((p) => p[2]));
  ok('垂直な側面の上端(雨どい)', near(sideTop, REF.Z_SH0), REF.Z_SH0 + 'm', sideTop.toFixed(3) + 'm');
  // 帯・窓・扉の境目に断面の頂点があること(v4 と同じ作り。塗り分けの境目で面が折れない)
  const zs = new Set(mid.map((p) => p[2].toFixed(3)));
  const miss = REF.BAND_Z.filter((z) => !zs.has(z.toFixed(3)));
  ok('境目に断面の頂点', miss.length === 0, REF.BAND_Z.length + '箇所', miss.length ? '欠け ' + miss.join(',') : '全箇所');
  // 前面の中心線の輪郭(先頭車、y≒0 の頂点の最前部を高さごとに)
  // 中心線(y=0)上の頂点を高さ順に並べ、目標の高さで x を内挿して比べる
  const ctr = cab.filter((p) => Math.abs(p[1]) < 1e-6 && p[0] > 9).sort((a, b) => a[2] - b[2]);
  const xAt = (z) => { for (let i = 0; i < ctr.length - 1; i++) { const a = ctr[i], b = ctr[i + 1];
    if (a[2] <= z && z <= b[2]) return a[0] + (b[0] - a[0]) * (z - a[2]) / ((b[2] - a[2]) || 1); } return null; };
  let worst = 0, at = '';
  for (const [z, xr0] of REF.NOSE) {
    const xm = xAt(Math.min(z, ctr.length ? ctr[ctr.length - 1][2] : z));
    if (xm === null) { worst = 9; at = 'z=' + z + ' 頂点なし'; continue; }
    if (Math.abs(xm - xr0) > worst) { worst = Math.abs(xm - xr0); at = 'z=' + z + ' ' + xm.toFixed(3); }
  }
  ok('前面の輪郭(中心面)', worst <= REF.NOSE_TOL, '±' + REF.NOSE_TOL + 'm(5点)', '最大差 ' + worst.toFixed(3) + 'm ' + at);
  ok('先頭車の後端', near(range(cab, 0)[0], -REF.LEN / 2), -REF.LEN / 2, range(cab, 0)[0].toFixed(3));
}

/* ---- 2. 側面の開口(シェーダへ渡す一覧)⇄ 実測 -------------------------------- */
{
  const want = (cab) => {
    const W = [];
    for (const g of [4.70, 0, -4.70]) for (const d of REF.DROP)
      W.push([g + d[0], g + d[1], 0], [g - d[1], g - d[0], 0]);
    for (const d of REF.DOORX) for (const sg of [-1, 1]) {
      if (cab && d > 7 && sg > 0) continue;                       // 運転台側の扉1の前は窓なし
      const a = d + sg * REF.POCKET[0], b = d + sg * REF.POCKET[1];
      W.push([Math.min(a, b), Math.max(a, b), 1]);
    }
    for (const s of (cab ? [-1] : [-1, 1])) {
      const a = s * REF.END_DROP[0], b = s * REF.END_DROP[1];
      W.push([Math.min(a, b), Math.max(a, b), 0]);
    }
    for (const d of REF.DOORX) W.push([d - REF.DWIN[1], d - REF.DWIN[0], 2], [d + REF.DWIN[0], d + REF.DWIN[1], 2]);
    if (cab) W.push([REF.CREW_WIN[0], REF.CREW_WIN[1], 3]);
    return W;
  };
  for (const [nm, cab] of [['中間車', false], ['先頭車', true]]) {
    const got = X.K8_WIN[cab ? 'cab' : 'mid'], exp = want(cab);
    let bad = null;
    if (got.length !== exp.length) bad = '数 ' + got.length + '/' + exp.length;
    for (const e of exp) {
      const m = got.find((w) => near(w[0], e[0], 0.002) && near(w[1], e[1], 0.002) && w[6] === e[2]);
      if (!m && !bad) bad = '無い ' + e[0].toFixed(3) + '〜' + e[1].toFixed(3);
      if (m) {
        const z0 = e[2] === 3 ? REF.CREW_WIN[2] : REF.WZ[0], z1 = e[2] === 2 ? REF.DWZ1 : REF.WZ[1];
        if ((!near(m[2], z0, 0.002) || !near(m[3], z1, 0.002)) && !bad) bad = '高さ ' + m[2] + '〜' + m[3];
      }
    }
    ok('側面の開口(' + nm + ')', bad === null, exp.length + '枚が実測どおり', bad === null ? got.length + '枚一致' : bad);
  }
  // 戸袋窓の外側の"車端の戸袋窓"は中間車の両端(7.945〜8.225)に当たる
  const midW = X.K8_WIN.mid;
  const endP = midW.find((w) => near(w[0], REF.END_POCKET[0], 0.002) && near(w[1], REF.END_POCKET[1], 0.002));
  ok('車端の戸袋窓', !!endP, REF.END_POCKET.join('〜'), endP ? '一致' : 'なし');
}

/* ---- 3. 台車・車輪(軌間と同じ定数から) ------------------------------------ */
{
  for (const [nm, geo, wb] of [['電動車', X.K8GEO.bogieM, REF.WB_M], ['付随車', X.K8GEO.bogieT, REF.WB_T]]) {
    const pts = v4pts(geo);
    // 車輪(半径0.43の円)の中心:z=0.43 の高さで最も外側の頂点群から x を拾う
    const wheelBottom = range(pts, 2)[0];
    ok('車輪がレール面に接する(' + nm + ')', near(wheelBottom, 0, 0.005), '0.000m', wheelBottom.toFixed(3) + 'm');
    // 軸の位置:車輪の円周の頂点(中心から0.43)の x の中心を求める
    const axles = [];
    for (const bx of [-REF.BOGIE_X, REF.BOGIE_X]) for (const s of [-1, 1]) axles.push(bx + s * wb / 2);
    let worst = 0;
    for (const ax of axles) {
      const c = pts.filter((p) => Math.abs(p[0] - ax) <= REF.WHEEL_R + 1e-3 && Math.abs(p[2] - REF.WHEEL_R) <= REF.WHEEL_R + 1e-3 &&
        Math.abs(Math.hypot(p[0] - ax, p[2] - REF.WHEEL_R) - REF.WHEEL_R) < 2e-3);
      if (c.length < 8) { worst = 9; continue; }
    }
    ok('軸距と台車中心(' + nm + ')', worst < 1, '台車中心±' + REF.BOGIE_X + '・軸距' + wb, worst < 1 ? '4軸とも車輪あり' : '車輪が無い軸あり');
    // 車輪の左右位置=レール中心(軌間1372+レール頭幅)/2
    const ys = pts.filter((p) => Math.abs(p[2] - REF.WHEEL_R) < 0.05 && Math.abs(Math.hypot(p[0] - axles[0], p[2] - REF.WHEEL_R) - REF.WHEEL_R) < 2e-3)
      .map((p) => Math.abs(p[1]));
    const yc = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
    const want = (X.GAUGE + X.RAIL_W) / 2;
    ok('車輪の左右位置(' + nm + ')', near(yc, want, 0.003), want.toFixed(3) + 'm(軌間1372)', yc.toFixed(3) + 'm');
  }
  /* 近く(60m)だけの細かい形の台車・パンタ(2026-12)。遠くの形と入れ替わっても動いて見えないこと:車軸の位置・踏面の下端 z=0・
     フランジは内側だけでレール面の下 0.02〜0.035m・踏面の幅がレールの中心をまたぐ・車体の幅の内・すり板の上面=トロリ線・ホーンは舟の下へ。
     法線が面の向き(巻き順)とそろうこと(逆だと面が抜けて細い線になった) */
  const want = (X.GAUGE + X.RAIL_W) / 2;
  for (const [nm, G, i, wb] of [['8000 電動', X.K8GEO, 0, REF.WB_M], ['8000 付随', X.K8GEO, 1, REF.WB_T], ['9000 電動', X.K9GEO, 0, REF.WB_M], ['9000 付随', X.K9GEO, 1, REF.WB_T], ['8000 電動・CAD', { near: X.K8GEO.cad }, 0, REF.WB_M], ['8000 付随・CAD', { near: X.K8GEO.cad }, 1, REF.WB_T]]) {
    const p = v4pts(G.near[i]); let bad = null;
    for (const bx of [-REF.BOGIE_X, REF.BOGIE_X]) for (const e of [-1, 1]) for (const s of [-1, 1]) {
      const ax = bx + e * wb / 2, w = p.filter((q) => q[1] * s > 0.55 && q[1] * s < want + 0.08 && Math.abs(Math.hypot(q[0] - ax, q[2] - REF.WHEEL_R) - REF.WHEEL_R) < 1e-3).map((q) => q[1] * s);
      if (w.length < 40 || Math.min(...w) > want - 0.03 || Math.max(...w) < want + 0.03) bad = bad || ('踏面 x' + ax.toFixed(2)); }
    const low = p.filter((q) => q[2] < -0.001), z0 = Math.min(...low.map((q) => q[2]));
    if (!low.length || low.some((q) => Math.abs(q[1]) > want - 0.04) || z0 < -0.035 || z0 > -0.02) bad = bad || ('フランジ ' + z0.toFixed(3));
    const wd = p.reduce((m, q) => Math.max(m, Math.abs(q[1])), 0); if (wd > 1.385) bad = bad || ('幅 ' + wd.toFixed(2));
    ok('近くの台車(' + nm + ')', bad === null, '軸距' + wb + '・踏面 z0・フランジ −0.02〜−0.035・車体の幅の内', bad || '4軸8輪・フランジ ' + z0.toFixed(3) + '・半幅 ' + wd.toFixed(2));
  }
  { let bad = 0, n = 0; for (const G of [X.K8GEO.near[0], X.K8GEO.near[1], X.K9GEO.near[0], X.K9GEO.near[1], X.K8GEO.cad[0], X.K8GEO.cad[1], X.K8GEO.panto.near.frame, X.K8GEO.panto.near.base]) {
      const P = G.attributes.position.array, N = G.attributes.normal.array;
      for (let i = 0; i < P.length; i += 9) { const a = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], b = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]];
        const d = (a[1] * b[2] - a[2] * b[1]) * N[i] + (a[2] * b[0] - a[0] * b[2]) * N[i + 1] + (a[0] * b[1] - a[1] * b[0]) * N[i + 2]; n++; if (d < -1e-9) bad++; } }
    ok('近くの形の面の向き', bad === 0 && n > 5000, '法線と巻き順が同じ', bad + '/' + n + '面が逆'); }
  /* すぐ近く(26m)の台車は 3D Builds(CAD)で作った形(2026-12)。写真の実測(measured_v4.md「台車」)と、描いた三角形で:側ばりの上の縁は軸の上 0.775・
     中央 0.64・軸ばりのピボットは軸の内 0.70(高さ 0.44〜0.47)・軸箱の蓋の中心は軸の高さ・4分の1ずつの鏡像が前後左右とも対称・法線の長さ 1・
     車体の床下(z 1.0)より下・距離の段(26m の内だけ)。鏡像の片を逆に巻く・軸距を縮め忘れるなどを見つける */
  for (const [i, wb] of [[0, REF.WB_M], [1, REF.WB_T]]) { const p = v4pts(X.K8GEO.cad[i]), N = X.K8GEO.cad[i].attributes.normal.array; let bad = null;
    const bx = REF.BOGIE_X, side = p.filter((q) => Math.abs(q[1]) > .90 && Math.abs(q[0] - bx) < 1.62), top = (x, w, y0, y1) => side.reduce((m, q) => (Math.abs(q[0] - x) < w && Math.abs(q[1]) > y0 && Math.abs(q[1]) < y1 ? Math.max(m, q[2]) : m), -1);
    for (const e of [-1, 1]) { const ax = bx + e * wb / 2, cap = side.filter((q) => Math.abs(q[1]) > 1.045 && Math.abs(q[1]) < 1.056 && Math.hypot(q[0] - ax, q[2] - .43) < .13);
      const c = cap.reduce((a, q) => [Math.min(a[0], q[0]), Math.max(a[1], q[0]), Math.min(a[2], q[2]), Math.max(a[3], q[2])], [9, -9, 9, -9]);
      if (cap.length < 40 || Math.abs((c[0] + c[1]) / 2 - ax) > .004 || Math.abs((c[2] + c[3]) / 2 - .43) > .004) bad = bad || '軸箱の蓋 ' + c.map((v) => v.toFixed(3)).join(',');
      const pv = side.filter((q) => Math.abs(q[1]) > 1.115 && Math.hypot(q[0] - (ax - e * .70), q[2] - .455) < .05); if (pv.length < 20) bad = bad || 'ピボット x' + (ax - e * .7).toFixed(2);
      const t = top(ax + e * .28, .1, .91, 1.0); if (Math.abs(t - .775) > .012) bad = bad || '側ばり(軸の上) ' + t.toFixed(3); }
    const rail = side.filter((q) => Math.abs(q[0] - bx) < .44 && Math.abs(q[1]) > 1.0 && Math.abs(q[1]) < 1.0541 && Math.abs(q[2] - .64) < .003).length; if (rail < 4) bad = bad || '側ばり(中央)の上の縁 0.64 が無い';
    const key = (x, y, z) => Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500), S = new Set(), sm = side.filter((q) => Math.abs(q[0] - bx) > .02 && !(Math.hypot(q[0] - bx + .55, Math.abs(q[1]) - 1.078) < .02) && !(Math.abs(q[2] - .925) < .06));
    for (const q of side) for (const a of [-.0008, .0008]) for (const b of [-.0008, .0008]) for (const c of [-.0008, .0008]) S.add(key(q[0] - bx + a, q[1] + b, q[2] + c));
    const un = sm.filter((q) => !S.has(key(bx - q[0], q[1], q[2])) || !S.has(key(q[0] - bx, -q[1], q[2]))).length; if (un) bad = bad || '左右前後が対称でない点 ' + un;
    let nb = 0; for (let k = 0; k < N.length; k += 3) if (!(Math.abs(Math.hypot(N[k], N[k + 1], N[k + 2]) - 1) < .02)) nb++; if (nb) bad = bad || '法線の長さ ' + nb;
    const zt = side.reduce((m, q) => Math.max(m, q[2]), 0); if (zt > 1.0) bad = bad || '床に当たる ' + zt.toFixed(3);
    const n = p.length / 3; if (n < 20000 || n > 45000) bad = bad || '三角形 ' + n;
    ok('CAD の台車(' + (i ? '付随' : '電動') + ')⇄ 写真の実測', bad === null, '側ばり 0.775/0.64・ピボット 軸の内 0.70・蓋の中心=軸・前後左右の鏡像・法線', bad || '三角形 ' + n); }
  { const src = require('fs').readFileSync(process.argv[2] || 'keio_elevated_3d.html', 'utf8'); ok('CAD の台車はすぐ近くだけ', X.K8GEO.near.every((g, i) => g.userData.cad === X.K8GEO.cad[i]) && +(/CAD_NEAR=(\d+)/.exec(src) || [])[1] <= 30, '30m の内の車両だけ', 'CAD_NEAR ' + (/CAD_NEAR=(\d+)/.exec(src) || [])[1]); }
  for (const [nm, G] of [['8000', X.K8GEO], ['9000', X.K9GEO]]) {
    const top = range(v4pts(G.panto.near.shoe), 2)[1], f = v4pts(G.panto.near.frame), tip = f.filter((q) => Math.abs(q[1]) > 0.75), lo = Math.min(...tip.map((q) => q[2]));
    ok('近くのパンタ(' + nm + ')', near(top, X.WIRE_TRO, 0.005) && tip.length > 20 && lo > X.WIRE_TRO - 0.45 && lo < X.WIRE_TRO - 0.2, 'すり板 ' + X.WIRE_TRO + '・ホーンの先は 0.2〜0.45m 下', top.toFixed(3) + '・' + (X.WIRE_TRO - lo).toFixed(2) + 'm 下');
  }
}

/* ---- 3b. 前面のスカートの切り欠き(利用者指示:スカートの大きさは v4 のまま、切り欠きの深さを v4 の1.2倍) ----
   v4:スカートは上端1.09・下端0.24、切り欠きは上から6割。→ 深さ0.612(下端 z=0.478)。
   切り欠きの幅は 9000系と共通(2026-10-11 利用者指示):上端の半幅=9000系の前掛けの脇(写真 0.55×1.225)−0.10=0.574、
   下へ狭まり下端の幅は上端の0.92倍(半幅0.528)。斜めの縁は「上端に1点・切り欠きの下端に2点」の三角形で測る */
{
  // 明るい(アイボリーの)頂点だけを v4 座標で(スカートの板。連結器・床下の暗い箱を除く)
  const bright = (geo) => { const P = geo.attributes.position.array, C = geo.attributes.color.array, o = [];
    for (let i = 0; i < P.length; i += 3) if (C[i] > 0.5 && C[i + 1] > 0.5) o.push([P[i], -P[i + 2], P[i + 1]]); return o; };
  const sk = bright(X.K8GEO.front.vc).filter((p) => p[0] > 9 && p[2] < 1.1);
  const topRow = sk.filter((p) => Math.abs(p[2] - 1.09) < 1e-4), hwN = Math.min(...topRow.map((p) => Math.abs(p[1])));
  const inN = sk.filter((p) => Math.abs(p[1]) < hwN - 1e-4), zN = inN.length ? Math.max(...inN.map((p) => p[2])) : 0;
  const outer = Math.max(...sk.map((p) => Math.abs(p[1]))), zb = Math.min(...sk.map((p) => p[2]));
  const OPEN_T = 0.55 * 1.225 - 0.10, OPEN_B = OPEN_T * 0.92;
  // 斜めの縁の三角形:頂点の高さが {zN, zN, 1.09}。その zN の頂点のうち内側が切り欠きの下端の半幅
  let hwB = null;
  { const P = X.K8GEO.front.vc.attributes.position.array, C = X.K8GEO.front.vc.attributes.color.array;
    for (let i = 0; i < P.length; i += 9) {
      if (!(C[i] > 0.5 && C[i + 1] > 0.5) || P[i] < 9) continue;
      const v = [0, 1, 2].map((k) => [P[i + 3 * k], -P[i + 3 * k + 2], P[i + 3 * k + 1]]);
      const lo = v.filter((q) => Math.abs(q[2] - zN) < 1e-4), hi = v.filter((q) => Math.abs(q[2] - 1.09) < 1e-4);
      if (lo.length === 2 && hi.length === 1) { const m = Math.min(...lo.map((q) => Math.abs(q[1]))); hwB = hwB === null ? m : Math.min(hwB, m); }
    } }
  ok('スカートの切り欠き', near(hwN, OPEN_T, 0.002) && hwB !== null && near(hwB, OPEN_B, 0.002) && near(zN, 1.09 - 0.6 * 1.2 * 0.85, 0.01),
    '半幅 上0.574・下0.528(×0.92)・下端z0.478', '半幅 上' + hwN.toFixed(3) + '・下' + (hwB === null ? '斜めの縁なし' : hwB.toFixed(3)) + '・下端z' + zN.toFixed(3));
  ok('スカートの大きさ(v4 のまま)', near(zb, 0.24, 0.002) && outer > 1.15 && outer < 1.30, '下端0.24・外端1.2前後', '下端' + zb.toFixed(3) + '・外端' + outer.toFixed(3));
}

/* ---- 3c. 識別灯(通過標識灯)。利用者指示:白の縦長、行先の左と種別の右。各停以外の種別で点く ----
   行先・種別の表示器の位置は前面写真の実測(行先 y −1.16〜−0.54・種別 +0.555〜+1.01・z 3.107〜3.272) */
{
  const DEST = [-1.160, -0.540], KIND = [0.555, 1.010], ROW = [3.107, 3.272];
  const P = v4pts(X.K8GEO.front.pass).filter((p) => p[0] > 9);
  const L = P.filter((p) => p[1] < 0), R = P.filter((p) => p[1] > 0);
  const box = (Q) => [range(Q, 1), range(Q, 2)];
  const bl = box(L), br = box(R);
  const tall = (b) => (b[1][1] - b[1][0]) / Math.max(1e-6, b[0][1] - b[0][0]);
  ok('識別灯:行先の左・種別の右', L.length > 0 && R.length > 0 && bl[0][1] < DEST[0] && bl[0][1] > DEST[0] - 0.08 &&
     br[0][0] > KIND[1] && br[0][0] < KIND[1] + 0.25,
    '左の灯の右端 < ' + DEST[0] + '(8cm以内)・右の灯の左端 > ' + KIND[1] + '(25cm以内)',
    L.length && R.length ? bl[0][1].toFixed(3) + ' / ' + br[0][0].toFixed(3) : '灯が無い');
  ok('識別灯:縦長・表示器と同じ段', L.length > 0 && R.length > 0 && tall(bl) > 2 && tall(br) > 2 &&
     [bl, br].every((b) => b[1][0] >= ROW[0] - 0.01 && b[1][1] <= ROW[1] + 0.01),
    '高さ/幅 > 2・z ' + ROW.join('〜'), L.length && R.length ? tall(bl).toFixed(1) + '/' + tall(br).toFixed(1) + '・z ' + bl[1].map((v) => v.toFixed(3)).join('〜') : '-');
  // 左右の灯は車体の中心線(y=0)に対称(利用者指示):左右の端の |y| が一致
  ok('識別灯:中心線に対称', L.length > 0 && R.length > 0 && Math.abs(bl[0][0] + br[0][1]) < 0.003 && Math.abs(bl[0][1] + br[0][0]) < 0.003,
    '左 [−a,−b]・右 [b,a](3mm以内)', L.length && R.length ? '左 ' + bl[0].map((v) => v.toFixed(3)).join('〜') + '・右 ' + br[0].map((v) => v.toFixed(3)).join('〜') : '-');
  // 点灯条件:先頭(前照灯が点く車)で、種別が各停以外のときだけ点く。基準の判定はここで独立に持つ
  const lamp = (c) => { let m = null; c.traverse((o) => { if (o.geometry === X.K8GEO.front.pass) m = o.material; }); return m; };
  const cases = [['特急', 'head', true], ['急行', 'head', true], ['各停', 'head', false], ['特急', 'tail', false]];
  let bad = null;
  for (const [kind, lights, want] of cases) {
    const c = X.makeCar({ cabF: true, hachi: 1, num: '8714', lights: lights, sign: { kind: kind, dest: '新宿' }, crowd: null });
    const m = lamp(c);
    if (m !== (want ? X.M_PASS : X.M_PASS_OFF) && !bad) bad = kind + '・' + lights + ' → ' + (m === X.M_PASS ? '点灯' : m === X.M_PASS_OFF ? '消灯' : '灯が無い');
  }
  ok('識別灯:各停以外で点く(先頭のみ)', !bad, '特急・急行=点灯/各停・最後尾=消灯', bad || '4通りとも');
  ok('識別灯:点灯は白', X.M_PASS.color.r > 0.9 && X.M_PASS.color.g > 0.9 && X.M_PASS.color.b > 0.9, '白',
    [X.M_PASS.color.r, X.M_PASS.color.g, X.M_PASS.color.b].map((v) => v.toFixed(2)).join(','));
}

/* ---- 4. 冷房装置・パンタグラフ ----------------------------------------------- */
{
  const ac = v4pts(X.K8GEO.ac);
  ok('冷房装置の上端', near(range(ac, 2)[1], REF.AC_TOP), REF.AC_TOP + 'm(公表値)', range(ac, 2)[1].toFixed(3) + 'm');
  ok('冷房装置の長さ', near(range(ac, 0)[1] - range(ac, 0)[0], REF.AC_L), REF.AC_L + 'm', (range(ac, 0)[1] - range(ac, 0)[0]).toFixed(3) + 'm');
  require('./ac_check')(ok, '冷房装置', X.K8GEO.acN, X.K8GEO.ac, 'HRB', { L: REF.AC_L, TOP: REF.AC_TOP, W: 1.03 });

  // 舟体の上面=トロリ線の高さ(すり板が架線に接する)
  const shoe = v4pts(X.K8GEO.panto.shoe);
  const top = range(shoe.filter((p) => Math.abs(p[1]) <= 0.62 + 1e-6), 2)[1];   // 舟体(ホーンを除く)
  ok('すり板が架線に接する', near(top, X.WIRE_TRO, 0.005), X.WIRE_TRO + 'm(トロリ線)', top.toFixed(3) + 'm');
  const K = X.K8GEO.panto.knee;
  ok('ひじは京王八王子方(+x)', K.knee[0] > K.hinge[0], 'ひじx > 付け根x', K.knee[0].toFixed(3) + ' > ' + K.hinge[0].toFixed(3));
  const l1 = Math.hypot(K.knee[0] - K.hinge[0], K.knee[1] - K.hinge[1]);
  const l2 = Math.hypot(K.head[0] - K.knee[0], K.head[1] - K.knee[1]);
  ok('下枠・上枠の長さ(v4)', near(l1, 1.076, 1e-6) && near(l2, 1.34, 1e-6), '1.076 / 1.340m', l1.toFixed(3) + ' / ' + l2.toFixed(3) + 'm');
}

/* ---- 5. 編成:車番・パンタ・灯火・表示(走行列車3本と留置2本) ------------------ */
{
  // 走行列車:下り(dir>0)の先頭 j=0 は京王八王子方=新宿方から10両目
  let badNum = null, badPanto = null, badPos = null, badLight = null;
  for (const t of X.trains) {
    for (let j = 0; j < t.cars.length; j++) {
      const c = t.cars[j], o = c.userData.k8, n = t.dir > 0 ? 10 - j : j + 1;
      const F = [].concat(...Object.values(X.SERIES).map((q) => Object.values(q.forms))).find((f) => f.cars.indexOf(o.num) >= 0);
      if (!F || F.cars.indexOf(o.num) !== n - 1) badNum = badNum || ('列車' + t.dir + ' j=' + j + ' ' + o.num);
      const th = o.num[0];                                          // 車番の千の位で形式を見分ける
      if (o.series !== th + '000') badNum = badNum || ('j=' + j + ' ' + o.num + ' の形式が ' + o.series);
      const wantP = REF.PANTO_BY[th].indexOf(n) >= 0;
      if (o.panto !== wantP) badPanto = badPanto || ('j=' + j + ' 新宿方から' + n + '両目');
      if (o.panto) {
        // パンタは京王八王子方(西)の台車の上:車体ローカルx の符号=進行方向が西なら+
        const px = c.userData.panto.position.x, want = (t.dir > 0 ? 1 : -1) * REF.BOGIE_BY[th];
        if (!near(px, want, 1e-6)) badPos = badPos || ('j=' + j + ' x=' + px);
      }
      const wantL = j === 0 ? 'head' : (j === 9 ? 'tail' : 'off');
      if (o.lights !== wantL) badLight = badLight || ('j=' + j + ' ' + o.lights);
    }
  }
  ok('車番の並び(新宿方から)', badNum === null, '編成表の順', badNum || X.trains.length + '本とも一致');
  ok('パンタの車両', badPanto === null, '8000系=2・4・5・8・9/9000・5000・2000系=2・3・5・8・9両目', badPanto || X.trains.length + '本とも一致');
  ok('9731F の車番', JSON.stringify(X.K9_FORMATIONS['9731F'].cars) === JSON.stringify(REF.CARS_9731F),
    REF.CARS_9731F.join(' '), X.K9_FORMATIONS['9731F'].cars.join(' '));
  ok('9000系の編成が走る', X.trains.some((t) => t.cars.every((c) => c.userData.k8.series === '9000')), '1本以上',
    X.trains.filter((t) => t.cars.every((c) => c.userData.k8.series === '9000')).length + '本');
  ok('パンタの位置', badPos === null, '京王八王子方の台車上(±6.88。5000・2000系は±6.90)', badPos || '一致');
  ok('灯火', badLight === null, '先頭=前照灯/最後尾=尾灯', badLight || '3本とも一致');
  // 8714F は実測の編成表どおり
  ok('8714F の車番', JSON.stringify(X.K8_FORMATIONS['8714F'].cars) === JSON.stringify(REF.CARS_8714F),
    REF.CARS_8714F.join(' '), X.K8_FORMATIONS['8714F'].cars.join(' '));
  // 先頭車の灯火は点灯材質、最後尾は尾灯が点く
  const lead = X.trains[0].cars[0], tail = X.trains[0].cars[9];
  const mats = (c) => { const s = new Set(); c.traverse((o) => { if (o.material) s.add(o.material); }); return s; };
  ok('先頭の前照灯が点く', mats(lead).has(X.M_HL) && !mats(lead).has(X.M_TL), '前照灯=点灯/尾灯=消灯',
    (mats(lead).has(X.M_HL) ? '前照灯点灯' : '前照灯消灯') + '・' + (mats(lead).has(X.M_TL) ? '尾灯点灯' : '尾灯消灯'));
  ok('最後尾の尾灯が点く', mats(tail).has(X.M_TL) && !mats(tail).has(X.M_HL), '尾灯=点灯/前照灯=消灯',
    (mats(tail).has(X.M_TL) ? '尾灯点灯' : '尾灯消灯') + '・' + (mats(tail).has(X.M_HL) ? '前照灯点灯' : '前照灯消灯'));
  // 留置車は灯火も表示も消灯。ただし笹塚の3番線にホームで待たせる 9734F(利用者指示)は先頭=前照灯・最後尾=尾灯
  // (向きと表示は⑥が見る)。どの編成かは検証側の車番で見分ける
  const STAND = ['9734', '9034', '9084', '9534', '9134', '9584', '9684', '9234', '9284', '9784'];
  let lit = 0, litS = 0, nS = 0;
  for (const c of X.parkedCars) {
    const on = mats(c).has(X.M_HL) || mats(c).has(X.M_TL);
    if (STAND.indexOf(c.userData.k8.num) >= 0) { nS++; if (on) litS++; } else if (on) lit++;
  }
  ok('留置車は灯火を消す', lit === 0 && nS === 10 && litS === 2, '0両(笹塚の3番線の 9734F は両端の2両が点く)',
    lit + '両(9734F ' + nS + '両のうち ' + litS + '両)');
  // 運転台は編成の外側を向く(最後尾のシェルは180°回す=v4 と同じ)
  const rotOK = X.trains.every((t) => t.cars[0].userData.tail === false && t.cars[9].userData.tail === true);
  ok('運転台が外を向く', rotOK, '先頭=+x/最後尾=180°', rotOK ? X.trains.length + '本とも' : '逆向きあり');
}

/* ---- 5b. 車両の遠景(LOD):遠くでは台車・パンタを描かず、近づけば戻る。車体はいつも描く ----
   基準:1.5km 先の車両は数画素(全体俯瞰で50両ぶんの描画を減らすため。⑫が負荷を測る)。400m 以内は細部まで描く */
{
  const c = X.trains[0].cars[1];
  // 車両の群までの親をたどって、どれかが非表示なら描かれない(スタブの親は車両の群で止める)
  const isOn = (o) => { for (let q = o, k = 0; q && q !== c && k < 8; q = q.parent, k++) if (q.visible === false) return false; return true; };
  const bog = []; c.traverse((o) => { if (o.geometry === X.K8GEO.bogieM || o.geometry === X.K8GEO.bogieT) bog.push(o); });
  const pan = c.userData.panto, body = c.userData.body;
  const at = (d) => { const p = c.position; X.camera.position.set(p.x + d, p.y + 30, p.z); X.lodCar(c);
    return { bog: bog.length > 0 && bog.every(isOn), pan: !pan || isOn(pan), body: isOn(body) }; };
  const save = X.camera.position.clone ? X.camera.position.clone() : { x: X.camera.position.x, y: X.camera.position.y, z: X.camera.position.z };
  const far = at(3000), near = at(300), far2 = at(2000);
  X.camera.position.set(save.x, save.y, save.z); X.lodCar(c);
  ok('遠景で台車・パンタを省く', !far.bog && !far.pan && far.body && !far2.bog, '3km・2km先=台車なし・車体あり',
    '台車' + (far.bog ? 'あり' : 'なし') + '・パンタ' + (far.pan ? 'あり' : 'なし') + '・車体' + (far.body ? 'あり' : 'なし'));
  ok('近づけば台車・パンタが戻る', near.bog && near.pan && near.body, '300m=すべてあり',
    '台車' + (near.bog ? 'あり' : 'なし') + '・パンタ' + (near.pan ? 'あり' : 'なし'));
}

/* ---- 5c. 部品のまとめ(2026-10-11 利用者指示:描画を軽く) -------------------------------------
   1両の中で、同じ材質・同じ近さの段の静止した部品を1つの形にまとめた。基準(検証側が持つ):
   ・1両の Mesh の数の上限(まとめる前の 中間車15・パンタ付き19・先頭車26〜27 から 3〜4 減らした数。先頭車は前照灯と
     識別灯の暈けを含む)
   ・頂点カラーの部品と車内の頂点の集まりが、部品の形(K8GEO/K9GEO)を v4 の組み立て方で置いたものと同じ
     (まとめで部品が欠けた・向きや位置がずれた、を見る)。組み立て方:シェルに付く物(側面の小物・前面のケースと
     頂点カラー・内装・乗客)は最後尾の運転台の車両で y 回りに180°、幌は新宿方の妻(−(車体長/2+0.25))で最後尾の
     運転台の車両には無い、床下・冷房は車体の中心、パンタの台座の小物は京王八王子方へ 5.1m */
{
  const MAXM = { mid: 12, panto: 15, cab: 23 };
  const key = (x, y, z) => x.toFixed(3) + ',' + y.toFixed(3) + ',' + z.toFixed(3);
  const pts = (geo, rot, dx) => { const P = geo.attributes.position.array, L = [], c = rot ? -1 : 1;
    for (let i = 0; i < P.length; i += 3) L.push(key(c * P[i] + dx, P[i + 1], c * P[i + 2])); return L; };
  // 車両の中の頂点を車体ローカルへ(親をたどる。回転は y 回りの180°だけ)
  const local = (c, mat) => { const L = [];
    c.traverse((o) => { if (!o.isMesh || o.material !== mat) return;
      const chain = []; for (let q = o; q && q !== c; q = q.parent) chain.push(q);
      const rl = c.userData.roomLod, P = (rl && rl.m === o ? rl.far : o.geometry).attributes.position.array;   // カメラの近くの車両は細かい車内(㉑が見る)に替わっているので、遠くの形で比べる
      for (let i = 0; i < P.length; i += 3) { let x = P[i], y = P[i + 1], z = P[i + 2];
        for (const n of chain) { if (n.rotation && Math.abs(n.rotation.y) > 1e-9) { x = -x; z = -z; } x += n.position.x; y += n.position.y; z += n.position.z; }
        L.push(key(x, y, z)); } });
    return L; };
  const same = (a, b) => { if (a.length !== b.length) return false; a.sort(); b.sort(); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  const cars = []; for (const t of X.trains) cars.push(...t.cars); cars.push(...X.parkedCars);
  let badN = null, badG = null, n = 0;
  for (const c of cars) {
    const o = c.userData.k8, G = X.SERIES[o.series].GEO, turn = o.series !== '8000' && o.hachi > 0, cab = !!(o.cabF || o.cabR), tail = !!o.cabR;
    let m = 0; c.traverse((q) => { if (q.isMesh) m++; });
    const lim = cab ? MAXM.cab : o.panto ? MAXM.panto : MAXM.mid;
    if (m > lim && !badN) badN = [o.num, m + '>' + lim];
    const s7 = o.series === '7000', west = tail ? o.hachi < 0 : o.hachi > 0;     // 7000系:スカートの角窓は編成の同じ側だけ=京王八王子方の先頭車は鏡像の形/避雷器は京王八王子方の端
    const ev = [].concat(pts(G.sideFit, tail, 0), cab ? pts(G.front.case, tail, 0).concat(pts(s7 && west ? G.front.vcR : G.front.vc, tail, 0)) : [],
      o.cabR ? [] : pts(G.gang, false, -(REF.LEN / 2 + 0.25)), pts(G.under, false, 0), pts(G.ac, turn, 0),   // 三菱の冷房装置は平らな蓋の側が京王八王子方
     
      o.panto ? pts(G.pantoBits, s7 && o.hachi < 0, o.hachi * 5.1) : []);
    const pp = cab ? G.peopleCab : G.people;
    const er = [].concat(pts(cab ? G.roomCab : G.room, tail, 0), o.crowd === null ? [] : pts(pp[(o.crowd | 0) % pp.length], tail, 0));
    n++;
    const av = local(c, X.K8M.vc), ar = local(c, X.K8M.room);
    if (!same(ev, av) && !badG) badG = [o.num, '頂点カラー ' + av.length + '/' + ev.length + '頂点'];
    if (!same(er, ar) && !badG) badG = [o.num, '車内 ' + ar.length + '/' + er.length + '頂点'];
  }
  ok('1両の描画の呼び出し(部品のまとめ)', badN === null && n > 0, '中間車≤' + MAXM.mid + '・パンタ付き≤' + MAXM.panto + '・先頭車≤' + MAXM.cab, badN ? badN.join(' ') : n + '両');
  ok('部品をまとめても形は同じ', badG === null && n > 0, '頂点カラーの部品・車内=部品の形を組み立て方どおりに置いたもの', badG ? badG.join(' ') : n + '両');
}

/* ---- 6. 車両の置き方(レール面・連結面間) -------------------------------------- */
{
  // 車体の原点=レール頭頂面(v4 の z=0)。車輪の下端がレールの上に載る
  const t = X.trains[0];
  const c = t.cars[3];
  const s = t.x - t.dir * 3 * REF.PITCH;
  const want = X.railY(s) + X.RAIL_TOP;
  ok('車体の原点=レール頭頂面', near(c.position.y, want, 0.02), want.toFixed(3) + 'm', c.position.y.toFixed(3) + 'm');
  // 隣の車両との間(連結面間20.0 − 車体長19.5 = 0.5m)
  const a = t.cars[0].position, b = t.cars[1].position;
  const d = Math.hypot(a.x - b.x, a.z - b.z);
  ok('車両の間隔', near(d, REF.PITCH, 0.05), REF.PITCH + 'm', d.toFixed(3) + 'm');
}

/* ---- 7. 扉の開閉(ホーム側の面だけ) ------------------------------------------- */
{
  const c = X.trains[0].cars[4];
  X.setCarDoors(c, 1, 1);
  const U = c.userData.bodyMat.userData.k8.uni.uOpen.value;
  const u1 = [U.x, U.y];
  X.setCarDoors(c, 1, -1);
  const u2 = [U.x, U.y];
  X.setCarDoors(c, 0, 1);
  const u0 = [U.x, U.y];
  ok('開くのは片面だけ', (u1[0] + u1[1] === 1) && (u2[0] + u2[1] === 1) && u1[0] !== u2[0],
    '+z面と−z面で別の面', '+z→' + u1.join('/') + ' −z→' + u2.join('/'));
  ok('閉じると両面とも0', u0[0] === 0 && u0[1] === 0, '0/0', u0.join('/'));
}

/* ---- 出力 ---------------------------------------------------------------------- */
console.log('=== 京王8000系(v4):実ジオメトリ ⇄ 実測値 ===');
const pad = (s, n) => s + ' '.repeat(Math.max(1, n - [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 ? 2 : 1), 0)));
console.log(pad('項目', 30) + pad('期待', 34) + pad('実測', 36) + '判定');
for (const r of rows) console.log(pad(r[0], 30) + pad(r[1], 34) + pad(r[2], 36) + r[3]);
console.log(ng ? '\nRESULT: FAIL(' + ng + '項目NG)' : '\nRESULT: PASS');
process.exit(ng ? 1 : 0);
