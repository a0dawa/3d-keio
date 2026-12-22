// ⑳の続き:京王7000系の描画を画素で(verify_knrender.js から呼ぶ)。基準は tools/kn_ref.js の '7000'(写真の実測)
module.exports = function (res, R, ok, px) {
  const T = (s) => '7000系 ' + s, Sx = (k) => (x, z) => px(res['7000' + k], 2400, Math.round(1200 + (-9 - x) * 60 - .5), Math.round(150 + (2.5 - z) * 60 - .5)), S = Sx('side'), O = Sx('open');
  const Fx = (k) => (y, z) => px(res['7000' + k], 480, Math.round((y + 1.6) * 150 - .5), Math.round((4.2 - z) * 150 - .5)), F = Fx('front'), F2 = Fx('front2');
  const mx = (c) => Math.max(...c), mn = (c) => Math.min(...c), sum = (c) => c[0] + c[1] + c[2];
  const IS = { red: (c) => c[0] > 150 && c[1] < 70 && c[2] > 40 && c[2] < 175, navy: (c) => c[2] > 70 && c[0] < 70 && c[1] < 80, steel: (c) => mx(c) - mn(c) < 18 && c[0] > 150 && c[0] < 215, cream: (c) => c[0] > 215 && c[1] > 200 && c[0] - c[2] > 30 && c[2] > 140,
    thru: (c) => sum(c) < 420, dark: (c) => sum(c) < 230, white: (c) => mn(c) > 215, roof: (c) => c[0] - c[2] > 8 && c[0] > 90 && c[0] < 160, grey: (c) => mn(c) > 170 && mx(c) < 235 && c[2] >= c[0], maroon: (c) => c[0] > 60 && c[1] < 40 && c[2] < 40 };
  IS.inside = (c) => sum(c) < 420 || c[0] - c[1] > 10; IS.pocket = (c) => mx(c) - mn(c) < 18 && c[0] > 95 && c[0] < 170;      // 隙間=車内(向かいの壁の裏は薄い桃色)/戸袋窓の奥の戸(陰で暗い)
  const see = (name, get, list) => { let bad = null; for (const [a, b, k] of list) { const c = get(a, b); if (!IS[k](c) && !bad) bad = '(' + a.toFixed(2) + ',' + b.toFixed(2) + ') ' + k + ' でない ' + c.join(','); } ok(T(name), !bad, list.length + '点の色', bad || list.length + '点'); };
  const mid = (a) => (a[0] + a[1]) / 2, zr = mid(R.RED), zb = mid(R.BLUE);
  // 1列の画素で色の続く範囲[m](60px/m・150px/m の画素の数で)
  const run = (get, u, z0, z1, k, st) => { const h = [], a = Math.ceil(z0 / st); for (let j = a; (j + .5) * st < z1; j++) if (IS[k](get(u, (j + .5) * st))) h.push(j); return h.length ? [Math.min(...h) * st, (Math.max(...h) + 1) * st] : [NaN, NaN]; };   // 画素の中心は (j+.5)×st(側面 2.5・前面 4.2 がどちらも画素の境)
  const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t), fx = (a) => a.map((v) => v.toFixed(3)).join('〜');
  see('側面:赤と青の帯は扉も通る', S, [-8.9, -7.4, -6.7, -4.7, -2.0, 0, 2.7, 4.7, 6.7, 7.4, 8.0, 8.8, 9.3, -15.3, -20, -22.7, -27.4].flatMap((x) => [[x, zr, 'red'], [x, zb, 'navy']]));
  see('側面:帯は扉の両脇の枠で切れる', S, R.DOORX.flatMap((d) => [[d - .678, zr, 'steel'], [d + .678, zr, 'steel'], [d - .678, zb, 'steel']]));
  { const a = run(S, 4.7, 1.55, 2.02, 'red', 1 / 60), b = run(S, 4.7, 1.55, 1.79, 'navy', 1 / 60); ok(T('側面:帯の高さ'), near(a, R.RED, .02) && near(b, R.BLUE, .02), fx(R.RED) + '・' + fx(R.BLUE) + ' ±2cm', fx(a) + '・' + fx(b)); }
  see('側面:下降窓・戸袋窓・扉の窓が透ける', S, [-4.7, 0, 4.7].flatMap((g) => [[g - .5, 2.8, 'thru'], [g + .5, 2.8, 'thru'], [g, 2.5, 'steel']]).concat(R.DOORX.flatMap((d) => [[d - .32, 2.85, 'thru'], [d + .32, 2.85, 'thru'], [d - 1.03, 2.85, 'thru'], [d + .79, 2.6, 'steel']]), [[2.35 + 1.03, 2.85, 'thru'], [7.05 + 1.03, 2.5, 'steel'], [-8.9, 2.85, 'thru'], [8.77, 2.85, 'thru']]));
  // ビードプレス:筋の画素は上下の外板より暗い。扉には無い
  { const L = (x, z) => sum(S(x, z)), dip = (x, z) => { let m = 999; for (let k = -1; k <= 1; k++) m = Math.min(m, L(x, z + k / 60)); return (L(x, z - 3 / 60) + L(x, z + 3 / 60)) / 2 - m; }; const on = R.BEAD.map((z) => dip(4.7, z)).concat(R.BEADU.map((z) => dip(4.7, z))), off = R.BEAD.map((z) => dip(7.05 + .3, z));
    ok(T('側面:横筋(窓下3本・幕板2本。扉には無い)'), on.every((d) => d > 60) && off.every((d) => d < 20), '外板より暗い(>60)・扉 <20', on.map(Math.round).join(',') + ' / ' + off.map(Math.round).join(',')); }
  see('側面:角のカバーと屋根', S, [[9.55, 2.5, 'cream'], [9.55, 1.4, 'cream'], [9.55, 3.4, 'cream'], [9.36, 2.5, 'steel'], [0, 3.65, 'roof'], [-20, 3.65, 'roof']].filter((q) => q[0] || q[1] !== 3.65 || true).map((q) => q[2] === 'roof' ? [q[0] - 4.5, q[1], q[2]] : q));
  see('側面:半分開けた扉(隙間と、戸袋窓の奥の戸)', O, R.DOORX.flatMap((d) => [[d + .1, 1.5, 'inside'], [d - .1, 1.5, 'inside'], [d + .5, 1.5, 'steel']].concat(d < 7 ? [[d + .935, 2.5, 'pocket'], [d + 1.1, 2.85, 'thru']] : [])));
  see('前面:帯とステンレスと塗装', F, [-1.1, -.6, 0.1, .45, 1.2].map((y) => [y, mid(R.FRED), 'red']).concat([-1.1, -.6, 0, .6, 1.1].map((y) => [y, mid(R.FBLUE), 'navy']), [[-.6, 2.03, 'steel'], [.345, 2.6, 'steel'], [-.345, 2.6, 'steel'], [-.7, 1.45, 'cream'], [.7, 1.45, 'cream'], [.15, 1.35, 'cream'], [-1.33, 2.4, 'cream'], [1.33, 2.4, 'cream'], [0, 3.14, 'cream'], [0, 3.63, 'cream'], [-1.0, 1.115, 'steel'], [1.0, 1.115, 'steel'], [0, 1.08, 'dark']]));
  { const a = run(F, .43, 1.60, 2.0, 'red', 1 / 150), b = run(F, .43, 1.60, 2.0, 'navy', 1 / 150); ok(T('前面:帯の高さ'), near(a, R.FRED, .012) && near(b, R.FBLUE, .012), fx(R.FRED) + '・' + fx(R.FBLUE), fx(a) + '・' + fx(b)); }
  { const W = R.FWIN, D = R.FDWIN, xs = (z, a, b) => { const h = []; for (let y = a; y < b; y += 1 / 150) if (IS.dark(F(y, z))) h.push(y); return [Math.min(...h), Math.max(...h) + 1 / 150]; }, l = xs(3.0, -1.30, -.41), r = xs(3.0, .41, 1.27), d = xs(2.8, -.29, .29);
    ok(T('前面:窓3枚の幅'), near(l, [-W[1], -W[0]], .014) && near(r, [W[0], W[1]], .014) && near(d, [-D[0], D[0]], .014), '±' + W[0] + '〜' + W[1] + '・±' + D[0], fx(l) + ' ' + fx(r) + ' ' + fx(d)); }
  { const P = R.PANEL, c = run(F, .33, 3.1, 3.62, 'dark', 1 / 150), e = run(F, -1.06, 3.1, 3.62, 'dark', 1 / 150); ok(T('前面:黒い表示器の窓は上の縁が弓なり'), near(c, [P[1], P[2]], .015) && near([e[0]], [P[1]], .015) && c[1] - e[1] > .03 && c[1] - e[1] < .08, P[1] + '〜' + P[2] + '・端は 3〜8cm 低い', fx(c) + '・' + fx(e)); }
  see('前面:灯火(前照灯・識別灯が点き、尾灯は暗い赤)', F, [-1, 1].flatMap((s) => [[s * mid(R.HL), 1.56, 'white'], [s * mid(R.PASS), 3.31, 'white'], [s * mid(R.TL), 1.39, 'maroon']]));
  const cnt = (g, r, t) => { let n = 0; for (let y = r[0]; y < r[1]; y += 1 / 150) for (let z = r[2]; z < r[3]; z += 1 / 150) if (t(g(y, z))) n++; return n; }, wh = (c) => mn(c) > 170;
  { const n = cnt(F, R.NUM, wh), m = cnt(F, [-R.NUM[1], -R.NUM[0], R.NUM[2], R.NUM[3]], IS.red), d = cnt(F, R.DEST, wh), k = cnt(F, R.KIND, wh), l = cnt(F, R.LOGO, IS.navy), lw = cnt(F, R.LOGO, (c) => c[0] > 200 && c[1] > 180);
    ok(T('前面:車号・行先・種別・KEIO'), n > 150 && m > 400 && d > 100 && k > 80 && l > 120 && lw > 250, '車号>150・種別の地>400・行先>100・種別の字>80・紺の字>120・板>250', [n, m, d, k, l, lw].join('/')); }
  { const H = R.SKIRT.HOLE, y = mid(H), z = .82; const c = [F(y, z), F(-y, z), F2(y, z), F2(-y, z)]; ok(T('前面:スカートの角窓は編成の同じ側'), IS.dark(c[0]) && IS.grey(c[1]) && IS.grey(c[2]) && IS.dark(c[3]), '新宿方=向かって右・京王八王子方=左', c.map((q) => q.join(',')).join(' ')); }
  see('前面:スカートと開口', F, [[-.85, .55, 'grey'], [.85, .55, 'grey'], [0, .36, 'grey'], [-.5, .55, 'dark'], [.5, .55, 'dark']]);
  { const w = [0, 1].map((k) => { for (let i = k ? 479 : 0; i >= 0 && i < 480; i += k ? -1 : 1) if (mn(px(res['7000front'], 480, i, Math.round((4.2 - 2.2) * 150))) < 250) return (i + (k ? 1 : 0)) / 150 - 1.6; return 9; }), w2 = [0, 1].map((k) => { for (let i = k ? 479 : 0; i >= 0 && i < 480; i += k ? -1 : 1) if (mn(px(res['7000front'], 480, i, Math.round((4.2 - 3.55) * 150))) < 250) return (i + (k ? 1 : 0)) / 150 - 1.6; return 9; });
    ok(T('前面:車体の幅(手すり・雨どいで広がらない)'), Math.abs(w[1] - w[0] - 2 * R.HWB) <= 2.1 / 150 && w2[1] - w2[0] < 2 * R.HWB - .06, 2 * R.HWB + '・肩は内側', (w[1] - w[0]).toFixed(3) + '・' + (w2[1] - w2[0]).toFixed(3)); }
};
