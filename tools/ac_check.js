/* 冷房装置(屋上集中式)の形の検査。④⑭⑲が使う。基準は写真と模型の部品から読んだ値(reference/keio9000/measured_9000.md「冷房装置」)で、検証側が持つ。
   どの形式も:断面は側壁の上に丸い屋根が載るかまぼこ形・両端は平らな面(以前の四方を斜めに落とした箱ではない)。
   HRB=日立 HRB504-4(ファン2つ・両端の区画に縦のよろい戸)、CU=三菱 CU711 系(ファン1つ・片側4割は平らな蓋) */
const REF = {
  HRB: { FAN: [-0.36, 0.36], FAN_R: 0.44, PLAIN: [[-0.20, 0.20]] },     // ファンの中心(長さに対する割合)・半径・よろい戸の無い所(割合)
  CU: { FAN: [0.21], FAN_R: 0.45, PLAIN: [[-0.49, -0.08]] },
  RPU: { FAN: [], FAN_R: 0, PLAIN: [[-0.24, 0.24]] },                   // 7000系の屋上集中式:肩の長い穴は両端だけ・ファンは描かない(上から見た写真が無い)
  RISE: 0.255,                                                          // 側壁の上端から頂部まで
};
module.exports = function (ok, name, near, far, kind, spec) {           // near・far=形、spec={L,TOP,W(半幅)}
  const RISE = spec.RISE || REF.RISE, R = REF[kind], V = (g) => { const P = g.attributes.position.array, C = g.attributes.color.array, o = []; for (let i = 0; i < P.length; i += 3) o.push([P[i], -P[i + 2], P[i + 1], (C[i] + C[i + 1] + C[i + 2]) / 3]); return o; };
  const mm = (a) => [Math.min(...a), Math.max(...a)];
  for (const [tag, g] of [['近く', near], ['遠く', far]]) {
    const v = V(g), xr = mm(v.map((p) => p[0])), zt = Math.max(...v.filter((p) => p[3] > 0.2).map((p) => p[2]));
    // 屋根の断面:端の面の頂点が円弧(頂部 TOP・側壁の上端 TOP−RISE・半幅 W)に載り、両端で同じ高さ(平らな端)
    const rad = (spec.W * spec.W + RISE * RISE) / (2 * RISE), arc = (y) => spec.TOP - rad + Math.sqrt(rad * rad - y * y);
    let worst = 0, n = 0; for (const s of [-1, 1]) for (const p of v) if (Math.abs(p[0] - s * spec.L / 2) < 1e-4 && p[2] > spec.TOP - RISE - 1e-6) { n++; worst = Math.max(worst, Math.abs(p[2] - arc(p[1]))); }
    ok(name + ':断面はかまぼこ形・端は平ら(' + tag + ')', n >= 2 * 8 && worst < 0.002 && Math.abs(xr[1] - xr[0] - spec.L) < 0.01 && Math.abs(zt - spec.TOP) < 0.02,
      '長さ ' + spec.L + '・上端 ' + spec.TOP + '・円弧から2mm以内', '長さ ' + (xr[1] - xr[0]).toFixed(3) + '・上端 ' + zt.toFixed(3) + '・差 ' + (worst * 1000).toFixed(1) + 'mm(' + n + '点)');
    // ファンの網(暗い穴)の位置と大きさ:屋根の中ほど |y|<0.5
    const dk = v.filter((p) => p[3] < 0.06 && Math.abs(p[1]) < 0.5 && p[2] > spec.TOP - 0.12).map((p) => p[0]).sort((a, b) => a - b), cl = [];
    for (const x of dk) if (!cl.length || x - cl[cl.length - 1][1] > 0.6) cl.push([x, x]); else cl[cl.length - 1][1] = x;
    const okF = cl.length === R.FAN.length && cl.every((c, i) => Math.abs((c[0] + c[1]) / 2 - R.FAN[i] * spec.L) < 0.03 && Math.abs((c[1] - c[0]) / 2 - R.FAN_R) < 0.08);
    ok(name + ':ファンの網(' + tag + ')', okF, R.FAN.map((f) => (f * spec.L).toFixed(2)).join('・') + '・半径 ' + R.FAN_R, cl.map((c) => ((c[0] + c[1]) / 2).toFixed(2) + '(半径 ' + ((c[1] - c[0]) / 2).toFixed(2) + ')').join('・') || '無い');
    // よろい戸:肩(|y| 0.6〜0.95W)に暗い隙間が両側にあり、平らな蓋の所には無い
    const lv = v.filter((p) => p[3] < 0.06 && Math.abs(p[1]) > 0.58 * spec.W && Math.abs(p[1]) < 0.96 * spec.W && p[2] > spec.TOP - RISE + 0.01 && Math.abs(p[0]) > (kind === 'HRB' ? 0.12 * spec.L : 0));
    const inPlain = lv.filter((p) => R.PLAIN.some((q) => p[0] > q[0] * spec.L && p[0] < q[1] * spec.L)).length;
    ok(name + ':肩のよろい戸(' + tag + ')', lv.some((p) => p[1] > 0) && lv.some((p) => p[1] < 0) && inPlain === 0, '両側にあり・平らな蓋の所に無い', '左 ' + lv.filter((p) => p[1] < 0).length + '・右 ' + lv.filter((p) => p[1] > 0).length + '点・蓋に ' + inPlain + '点');
  }
  const nf = [far, near].map((g) => g.attributes.position.array.length / 9);
  ok(name + ':細かい形は近くだけ', nf[0] < 160 && nf[1] > 500, '遠く<160三角形・近く>500', nf.join(' / '));
};
