// 高架橋の桁幅と架線を、全線10m刻みでスキャンして検査する。
//
//   桁幅は「広すぎても狭すぎても」まずい。狭ければ車両が桁からはみ出し(防御的設計の
//   違反)、広ければ現実には有り得ない構造物になる。どちらも見た目では判断しづらいので
//   線路とホームの実態から必要幅を独立に計算し、その通りかを数値で確かめる。
//   架線は「線路の上に必ずあること」「吊り点が架線柱の真下にあること」に加え、
//   インテグレート架線としての形(き電ちょう架線2条+トロリ線・偏位の交互・ハンガの間隔・
//   パンタに当たらない支持物・柱の建築限界)を、登録簿と実際に描いた電線の頂点で見る。
//
//   使い方: node tools/verify_line.js [keio_elevated_3d.html]
const path = process.argv[2] || 'keio_elevated_3d.html';
const X = require('./stub_three')(path,
  'deckHalf:deckHalf,outerOff:outerOff,platOuter:platOuter,mainOff:mainOff,' +
  'poleStep:poleStep,TURNOUTS:TURNOUTS,STA:STA,DOM:DOM,DECK_END:DECK_END,frame:frame,RAIL_TOP:RAIL_TOP,' +
  'DECK_MIN:DECK_MIN,railY:railY,platRange:platRange,PLAT_EDGE:PLAT_EDGE,' +
  'TRACKS:(typeof TRACKS!=="undefined"?TRACKS:null),' +
  'WIRES:(typeof WIRES!=="undefined"?WIRES:null),' +
  'POLE_S:(typeof POLE_S!=="undefined"?POLE_S:[]),' +
  'PIERS:(typeof PIERS!=="undefined"?PIERS:[]),' +
  'parkedCars:parkedCars,PARKS:PARKS,YARD_A:YARD_A,YARD_B:YARD_B,YARD_E:YARD_E,YARD_W:YARD_W,K8:K8,' +
  'INOKASHIRA_X:INOKASHIRA_X,SETAGAYA_X:SETAGAYA_X,BRIDGE:BRIDGE,KAN7_X:KAN7_X,' +
  'KANPACHI_X:KANPACHI_X,XINGS:XINGS,' +
  'WIRE_CAT:WIRE_CAT,WIRE_TRO:WIRE_TRO,BEAM_LOW:BEAM_LOW,POLE_TOP:POLE_TOP,' +
  'VIA_COLS:(typeof VIA_COLS!=="undefined"?VIA_COLS:[]),STRUCT:(typeof STRUCT!=="undefined"?STRUCT:[]),' +
  'ROAD_SKIP:ROAD_SKIP,PS0:PS0,PLATS:PLATS,VIA_CH:VIA_CH,scene:scene,wireMat:wireMat,' +
  'CATN:CATN,catnDraw:catnDraw,camera:camera,' +
  'CHAINS:(typeof CHAINS!=="undefined"?CHAINS:[]),SUPS:(typeof SUPS!=="undefined"?SUPS:[]),' +
  'POLES:(typeof POLES!=="undefined"?POLES:[]),BEAMS:(typeof BEAMS!=="undefined"?BEAMS:[]),' +
  'POLE_LAMPS:(typeof POLE_LAMPS!=="undefined"?POLE_LAMPS:[]),PSD:(typeof PSD!=="undefined"?PSD:[]),stepPSD:stepPSD,' +
  'KMPOSTS:(typeof KMPOSTS!=="undefined"?KMPOSTS:null),floorY:floorY,scene:scene,' +
  'ANCHORS:(typeof ANCHORS!=="undefined"?ANCHORS:null),ANC_GUYS:(typeof ANC_GUYS!=="undefined"?ANC_GUYS:[]),' +
  'CUT_DECKS:(typeof CUT_DECKS!=="undefined"?CUT_DECKS:[])');

/* ---- 設計上の要件(検証側が独立して持つ) ---------------------------------- */
const REQ = {
  CLEAR: 2.45,       // 最外軌道から桁端までの最小距離[m](建築限界+柱)
  PLAT_MARGIN: 0.6,  // ホーム外縁から桁端までの最小距離[m]
  DECK_MIN: 4.45,    // 複線区間の標準半幅[m]
  SLACK: 0.05,       // 必要幅に対して許容する余剰[m]
  GRAD: 1.30,        // 桁幅の変化率の上限[m / 5m]
  STEP: 5,
  // 側ごとの幅(2026-11 利用者指摘「桜上水駅前後について、高架橋が広すぎる。線路のある部分だけでよい」):その側に敷いた線路(登録簿 TRACKS)と
  // ホームの縁から求めた必要幅を、前後 TAPER m の内の最大まで許す(幅の擦り付け)。大屋根の駅の中心から ROOF_SYM m の内は左右の大きい方まで
  // (屋根と外装を左右対称に作る)
  TAPER: 95, ROOF_SYM: 120,
};

/* ---- インテグレート架線の基準(検証側が独立して持つ) ---------------------------- */
const CATREF = {
  TRO: 4.95,           // トロリ線の高さ(レール面から)=8000系のパンタのすり板の上面
  SYS: [0.85, 1.05],   // 支持点でのき電ちょう架線とトロリ線の間隔
  TWIN: [0.12, 0.18],  // き電ちょう架線2条の間隔
  STAG: [0.15, 0.25],  // 偏位(支持点でのトロリ線の振れ)
  BEND: 0.06,          // 線路が柱間の弦からこれ以上膨らむ支持点を「曲線」とみなす[m]
  DEV: 0.30,           // 柱間のどこでもトロリ線は線路中心からこれ以内(パンタの集電範囲)
  HANG: 5.5,           // ハンガの間隔の上限
  HANG_END: 3.0,       // 支持点から最初のハンガまでの上限
  HANG_MIN: 0.5,       // 最も短いハンガ(垂れの最下点)の長さの下限
  DROP_CLEAR: 1.25,    // ブラケットの付け根(柱の面・吊りパイプ)は線路中心からこれ以上(パンタの半幅1.1+余裕)
  STEADY_SLOPE: 0.12,  // 振止め金具の上り勾配の下限(トロリ線から離れるほど高く)
  POLE_CLEAR: 1.70,    // 架線柱の面は線路中心からこれ以上(車体の半幅1.385+余裕)
  POLE_EDGE: 1.0,      // ホームの上に立つ柱は線路側の縁からこれ以上
  BEAM_OVER: 0.5,      // ビームの下端はき電ちょう架線よりこれ以上上
};

const rows = [];
let ng = 0;
function ok(name, cond, expect, got) { if (!cond) ng++; rows.push([name, expect, got, cond ? 'OK' : 'NG']); }

/* ---- 1. 桁幅 ------------------------------------------------------------- */
const need = (s) => Math.max(REQ.DECK_MIN, X.outerOff(s) + REQ.CLEAR, X.platOuter(s) + REQ.PLAT_MARGIN);
{
  let narrow = null, wide = null, steep = null, prev = null, sum = 0, n = 0;
  for (let s = X.DOM.x0; s < X.DECK_END; s += REQ.STEP) {
    const h = X.deckHalf(s), w = need(s);
    if (h < X.outerOff(s) + REQ.CLEAR - 1e-9 && !narrow) narrow = [s, (h - X.outerOff(s)).toFixed(2)];
    if (h < X.platOuter(s) + REQ.PLAT_MARGIN - 1e-9 && !narrow) narrow = [s, 'ホーム外'];
    if (h - w > REQ.SLACK && (!wide || h - w > wide[1])) wide = [s, h - w];
    if (prev !== null && Math.abs(h - prev) > REQ.GRAD && !steep) steep = [s, (h - prev).toFixed(2)];
    prev = h; sum += h - w; n++;
  }
  ok('桁が最外軌道から2.45m以上', narrow === null, '違反なし', narrow ? 's=' + narrow[0] + ' ' + narrow[1] + 'm' : '違反なし');
  ok('桁に無駄な幅がない', wide === null, '余剰≤' + REQ.SLACK + 'm',
    wide ? 's=' + wide[0].toFixed(0) + ' +' + wide[1].toFixed(2) + 'm' : '余剰 0.00m');
  ok('桁幅が急変しない', steep === null, '≤' + REQ.GRAD + 'm/' + REQ.STEP + 'm',
    steep ? 's=' + steep[0] + ' ' + steep[1] + 'm' : '滑らか');
  rows.push(['平均余剰', '0.00m', (sum / n).toFixed(3) + 'm', 'OK']);
}
// 駅ごとに必要幅が確保されているか(ホームが桁からはみ出さない)
{
  let bad = null;
  // 描いたホーム(登録簿 PLATS。待避線に沿って曲がる縁も edge(s) で)の外縁を 5m ごとに桁の半幅と比べる(2026-10-13:駅の中心の表の値だけでは
  // 芦花公園の拡幅や曲がる縁を見ない)
  let n = 0;
  for (const q of X.PLATS) for (let s = q.x0; s <= q.x1 + 1e-6; s += 5) {
    if (s > X.DECK_END) continue;                       // 仙川は地上区間
    for (const sg of [-1, 1]) { const e = sg * (q.edge ? q.edge(s, sg) : q.off + sg * q.hw); if (!(e > 0)) continue;
      const h = X.deckHalf(s, sg); n++;
      if (h < e + REQ.PLAT_MARGIN - 1e-9 && !bad) bad = ['s=' + s.toFixed(0), (sg > 0 ? '北 ' : '南 ') + (h - e).toFixed(2)]; }
  }
  ok('全駅でホームが桁に載る', bad === null && n > 300, '違反なし(5m ごと・側ごと)', bad ? bad.join(' ') + 'm' : n + '点とも');
}
// 側ごとの桁の幅:その側の線路(TRACKS の最も外)とホームの縁から求めた必要幅に対して、狭すぎず、前後 TAPER m の必要幅の最大より広くない
{
  const S0 = X.DOM.x0, N = Math.floor((X.DECK_END - S0) / REQ.STEP);
  const needS = (s, sg) => { let o = 0;
    for (const t of X.TRACKS) if (s >= t.x0 && s <= t.x1) { const v = sg * t.zf(s); if (v > o) o = v; }
    let e = 0; for (const q of X.PLATS) if (s >= q.x0 && s <= q.x1) { const v = sg * (q.edge ? q.edge(s, sg) : q.off + sg * q.hw); if (v > e) e = v; }
    return Math.max(REQ.DECK_MIN, o > 0 ? o + REQ.CLEAR : 0, e > 0 ? e + REQ.PLAT_MARGIN : 0); };
  const NS = { '-1': [], '1': [] }; for (const sg of [-1, 1]) for (let i = 0; i <= N; i++) NS[sg].push(needS(S0 + i * REQ.STEP, sg));
  const roofs = X.STA.filter((st) => st.x < X.DECK_END && ['quad', 'isl', 'hachi', 'side', 'ctx'].includes(st.t)).map((st) => st.x);
  const symAt = (k) => roofs.some((c) => Math.abs(S0 + k * REQ.STEP - c) < REQ.ROOF_SYM);
  // 前後 TAPER m の内の必要幅の最大(大屋根の駅の範囲の点は左右の大きい方を必要幅とする)
  const K = Math.round(REQ.TAPER / REQ.STEP), env = (i, sg) => { let m = 0; for (let k = Math.max(0, i - K); k <= Math.min(N, i + K); k++) m = Math.max(m, symAt(k) ? Math.max(NS[1][k], NS[-1][k]) : NS[sg][k]); return m; };
  let narrow = null, wide = null, nSak = 0, sakS = null;
  for (let i = 0; i <= N; i++) { const s = S0 + i * REQ.STEP;
    for (const sg of [-1, 1]) { const h = X.deckHalf(s, sg), lim = env(i, sg);
      if (h < NS[sg][i] - 1e-6 && !narrow) narrow = 's=' + s.toFixed(0) + (sg > 0 ? ' 北 ' : ' 南 ') + h.toFixed(2) + '<' + NS[sg][i].toFixed(2);
      if (h > lim + REQ.SLACK && (!wide || h - lim > wide[1])) wide = ['s=' + s.toFixed(0) + (sg > 0 ? ' 北' : ' 南'), h - lim]; }
    if (Math.abs(s - X.STA[4].x) > 200 && Math.abs(s - X.STA[4].x) < 330) { nSak++; const h = X.deckHalf(s, -1); if (!sakS || h > sakS) sakS = h; } }
  ok('桁の幅は側ごとに線路のある所だけ', narrow === null && wide === null, '側の必要幅以上・前後 ' + REQ.TAPER + 'm の必要幅の最大+' + REQ.SLACK + 'm 以下(大屋根の駅の ±' + REQ.ROOF_SYM + 'm は左右の大きい方)',
    narrow || (wide ? wide[0] + ' +' + wide[1].toFixed(2) + 'm' : '違反なし'));
  ok('桜上水の前後の南の桁は複線の幅', nSak > 20 && sakS !== null && sakS < REQ.DECK_MIN + 1.0, '駅の中心から 200〜330m の南の半幅 < ' + (REQ.DECK_MIN + 1.0) + 'm(留置線は北だけ)', nSak + '点・最大 ' + (sakS === null ? '-' : sakS.toFixed(2)) + 'm');
}

/* ---- 2. 架線:線路の上にあるか / 吊り点が柱の真下か ------------------------ */
if (X.TRACKS && X.WIRES) {
  // 2-1 架線の無い線路が無いこと
  const uncovered = X.TRACKS.filter((t) => !X.WIRES.some((w) => w.id === t.id));
  ok('全ての線路に架線がある', uncovered.length === 0, '0本',
    uncovered.length ? uncovered.map((t) => t.id).join(',') : '0本');
  // 2-2 架線の横位置が線路の中心と一致すること
  {
    let bad = null;
    for (const w of X.WIRES) {
      const t = X.TRACKS.find((q) => q.id === w.id);
      if (!t) continue;
      for (let s = w.x0; s <= w.x1; s += 25) {
        const d = Math.abs(w.zf(s) - t.zf(s));
        if (d > 0.01 && (!bad || d > bad[1])) bad = [w.id, d];
      }
    }
    ok('架線が線路の真上にある', bad === null, 'ずれ≤0.01m', bad ? bad[0] + ' ' + bad[1].toFixed(3) + 'm' : 'ずれ 0.000m');
  }
  // 2-3 吊り点(垂れ0の点)が架線柱の位置と一致すること
  {
    let bad = null;
    for (const w of X.WIRES) {
      for (const h of w.sup) {
        if (!X.POLE_S.some((p) => Math.abs(p - h) < 0.01)) { bad = bad || [w.id, h.toFixed(1)]; }
      }
    }
    ok('吊り点が架線柱の真下', bad === null, '全て一致', bad ? bad.join(' @s=') : '全て一致');
  }
  // 2-4 架線が線路の全長をカバーすること
  {
    let bad = null;
    for (const t of X.TRACKS) {
      const w = X.WIRES.find((q) => q.id === t.id);
      if (!w) continue;
      const gap = Math.max(w.x0 - t.x0, t.x1 - w.x1);
      if (gap > 1 && (!bad || gap > bad[1])) bad = [t.id, gap];
    }
    ok('架線が線路の全長を覆う', bad === null, '未架設≤1m', bad ? bad[0] + ' ' + bad[1].toFixed(0) + 'm' : '全長を覆う');
  }
  // 2-4b 架線は架線柱の間で直線であること
  //      線路のように滑らかな曲線にしてはいけない(実物は吊り点を結んだ折れ線)。
  //      節点が「鎖の両端と柱の真下」だけであることと、描いた電線(区画の LineSegments)に
  //      支持点から次の支持点までの1本の線分が、トロリ線の高さ(レール面+4.95m)で
  //      そのまま入っていることを確かめる(中間点があれば1本の線分にならない)。
  {
    const poleSet = new Set(X.POLE_S.map((v) => v.toFixed(3)));
    const key = (a, b) => { const k = (p) => p.map((v) => Math.round(v * 200)).join(','); const x = k(a), y = k(b); return x < y ? x + '|' + y : y + '|' + x; };
    const segs = new Set();
    for (const C of X.VIA_CH) for (let i = 0; i + 5 < C.wl.length; i += 6)
      segs.add(key([C.wl[i], C.wl[i + 1], C.wl[i + 2]], [C.wl[i + 3], C.wl[i + 4], C.wl[i + 5]]));
    // 描いた線分は 5m 以下に切ってある(2026-12。径間いっぱいの1本だと、片端が画面の遠く外にある近くの電線が描かれない)。
    // 長さの合計は登録(C.wl・C.wd)と同じ
    { let lr = 0, ld = 0, mx = 0; const add = (P) => { for (let i = 0; i + 5 < P.length; i += 6) { const d = Math.hypot(P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]); ld += d; mx = Math.max(mx, d); } };
      for (const C of X.VIA_CH) for (const W of [C.wl, C.wd]) for (let i = 0; i + 5 < W.length; i += 6) lr += Math.hypot(W[i + 3] - W[i], W[i + 4] - W[i + 1], W[i + 5] - W[i + 2]);
      const xw = new Set(), seen = []; for (const g of X.scene.children) if (g.userData && g.userData.xwire === true) g.traverse((o) => xw.add(o)); X.scene.traverse((o) => { if (o.isLineSegments && o.material === X.wireMat) { const x = xw.has(o); const a = o.geometry.attributes.position; if (a && !x) { seen.push(o); add(a.array); } } });
      ok('描いた電線は5m以下に切る', seen.length > 10 && mx < 5.1 && Math.abs(ld - lr) < lr * 0.002, '最大5.1m・長さの合計は登録と同じ', '最大' + mx.toFixed(2) + 'm・' + ld.toFixed(0) + '/' + lr.toFixed(0) + 'm'); }
    let bad = null, spans = 0;
    for (const c of X.CHAINS) {
      for (let i = 1; i < c.nodes.length - 1; i++)
        if (!poleSet.has(c.nodes[i].toFixed(3)) && !bad) bad = [c.ids[0], 's=' + c.nodes[i].toFixed(1) + ' は柱の位置でない'];
      const P = c.nodes.map((s, k) => { const f = X.frame(s, c.zf(s) + c.d[k]); return [f.x, X.railY(s) + X.RAIL_TOP + CATREF.TRO, f.z]; });
      for (let k = 0; k < P.length - 1; k++) {
        if (c.nodes[k + 1] - c.nodes[k] < 0.05) continue;
        spans++;
        if (!segs.has(key(P[k], P[k + 1])) && !bad) bad = [c.ids[0], 's=' + c.nodes[k].toFixed(1) + '〜' + c.nodes[k + 1].toFixed(1) + ' に1本のトロリ線が無い'];
      }
    }
    ok('架線柱間が直線(トロリ線)', bad === null, '支持点間=1本の線分・レール面+' + CATREF.TRO + 'm',
      bad ? bad.join(' ') : spans + 'スパンすべて');
  }
  /* 2-4c 高架下に構造物がある位置に橋脚を立てないこと。
     横断する道路・鉄道・河川の上には立てない。高架下駅舎の範囲では柱の列は通してよいが、
     柱は駅舎の壁より内側に収まること(壁を貫いて見えない)。駅舎の壁の位置は登録簿 STRUCT の
     '駅舎' から、柱の太さは検証側の値で測る。期待値(横断部の幅)は検証側が独立に持つ。 */
  {
    // 駅舎の範囲は登録簿 STRUCT の '駅舎' から読む(駅の中心とは限らない。下高井戸は駅の西端部)
    // 高架下を横切るもの [名称, s, 柱を立てない半幅[m]]
    const CROSS = [['井の頭線', X.INOKASHIRA_X, 12], ['世田谷線', X.SETAGAYA_X, 8],
    ['仙川', X.BRIDGE.s, 12], ['環七', X.KAN7_X, 16], ['環八', X.KANPACHI_X, 18]];
    for (const g of X.XINGS) CROSS.push(['踏切道 ' + g[0], g[1], 6]);
    let bad = null;
    const COL_HALF = 0.48;                                   // 柱の半幅(面取りした角柱の外接)
    const BLDGS = X.STRUCT.filter((q) => q.tag === '駅舎');
    const nB = X.STA.filter((st) => st.t !== 'ctx' && st.t !== 'gnd').length;
    if (BLDGS.length < nB && !bad) bad = ['駅舎の登録', BLDGS.length + '件(' + nB + '駅)'];
    for (const x of X.PIERS) {
      for (const b of BLDGS) {
        if (x < b.s0 - 1 || x > b.s1 + 1) continue;
        const c = X.VIA_COLS.find((q) => Math.abs(q.s - x) < 0.01);
        if (!c) { if (!bad) bad = ['駅舎の範囲の柱', '柱の登録なし s=' + x.toFixed(0)]; continue; }
        for (const o of c.offs)
          if ((o - COL_HALF < b.o0 || o + COL_HALF > b.o1) && !bad)
            bad = ['駅舎の壁を柱が貫く', 's=' + x.toFixed(0), 'off=' + o.toFixed(2)];
      }
      for (const c of CROSS)
        if (Math.abs(x - c[1]) < c[2] && !bad) bad = [c[0] + 'の直上', 's=' + x.toFixed(0)];
    }
    ok('構造物の上に橋脚が無い', bad === null, '横断部に0本・駅舎の壁の内側',
      bad ? bad.join(' ') : X.PIERS.length + '本すべて');
  }
  /* 2-4d 桜上水の留置線:2本とも東端から西端まで通しで敷かれていること。
     内側は待避線(副本線北)と同じ位置なので、その一定区間は副本線が受け持つ。
     区間の継ぎ目に隙間があると「線路が途切れて見える」。 */
  {
    const PARK_CARS = 10;                                     // 滞泊は上下方とも10両(指示)
    const LEN = (PARK_CARS - 1) * X.K8.PITCH + X.K8.LEN;      // 編成長[m]
    /* そのオフセットに線路がある区間を2m刻みで塗り、途切れ(隙間)を探す。
       内側は待避線(副本線北)が中央を受け持つので、区間の合成ではなく被覆で見る。 */
    const cover = (off) => {
      const seg = []; let run = null;
      for (let s = X.YARD_E; s <= X.YARD_W + 1e-6; s += 2) {
        const on = X.TRACKS.some((t) => s >= t.x0 - 1 && s <= t.x1 + 1 && Math.abs(t.zf(s) - off) < 0.15);
        if (on) { if (!run) { run = [s, s]; seg.push(run); } else run[1] = s; }
        else run = null;
      }
      return seg;
    };
    const inner = cover(X.YARD_A), outer = cover(X.YARD_B);
    const spans = (list) => list.some((q) => q[0] <= X.YARD_E + 2 && q[1] >= X.YARD_W - 2);
    const show = (list) => list.map((q) => q[0].toFixed(0) + '〜' + q[1].toFixed(0)).join(' / ') || 'なし';
    ok('留置線(外側)が通しで敷かれる', spans(outer),
      X.YARD_E.toFixed(0) + '〜' + X.YARD_W.toFixed(0) + 'm', show(outer));
    ok('留置線(内側)が通しで敷かれる', spans(inner),
      X.YARD_E.toFixed(0) + '〜' + X.YARD_W.toFixed(0) + 'm', show(inner));
    const sak = X.PARKS.filter((q) => /桜上水/.test(q.name));
    ok('滞泊編成の両数(桜上水)', sak.length === 2 && sak.every((q) => q.cars.length === PARK_CARS),
      PARK_CARS + '両×2本', sak.map((q) => q.cars.length + '両').join('・') || 'なし');
    // 編成が収まる長さがあるか(内側は副本線の一定区間より東/西の区間に停める)
    const fitI = inner.some((q) => q[1] - q[0] >= LEN), fitO = outer.some((q) => q[1] - q[0] >= LEN);
    ok('留置線に10両が収まる', fitI && fitO, '≥' + LEN.toFixed(0) + 'm',
      (fitI ? '内側OK' : '内側不足') + ' / ' + (fitO ? '外側OK' : '外側不足'));
  }
  /* 2-4e 笹塚の西側の留置線に 9000系10両(利用者指示)。基準は検証側で持つ:
       編成 9732F(30番台は下2桁が編成番号。新宿方から 9732・9032・9082・9532・9132・9582・9682・9232・9282・9782)、
       置き場所は笹塚の内側の留置線(±2m)のうちホームより西。
     守ること:①車両がその線路の上(|off|=2)②ホームと重ならない ③線路の端(車止め)の手前
     ④ほかの線路(渡り線・本線)が車体の幅に入ってこない(=分岐の先に置く。離れ3.0m 以上)⑤運転台が外を向き、灯火は消灯 */
  {
    const REF_9732F = ['9732', '9032', '9082', '9532', '9132', '9582', '9682', '9232', '9282', '9782'];
    const sasa = X.STA.find((s) => s.n === '笹塚');
    const P = X.PARKS.find((q) => /笹塚/.test(q.name) && /留置/.test(q.name));
    if (!P) ok('笹塚の留置線に9000系', false, '10両', '無い');
    else {
      const nums = P.cars.map((c) => c.userData.k8.num), ser = P.cars.every((c) => c.userData.k8.series === '9000');
      ok('笹塚の留置線に9000系10両', P.cars.length === 10 && ser && JSON.stringify(nums) === JSON.stringify(REF_9732F),
        '9732F(新宿方から)', P.cars.length + '両・' + (ser ? '9000系' : '形式違い') + '・' + nums.join(' '));
      const half = (X.K8.LEN) / 2, ss = P.cars.map((c) => c.userData.s);
      const e0 = Math.min(...ss) - half, e1 = Math.max(...ss) + half;
      const pr = X.platRange(sasa);
      const tr = X.TRACKS.filter((t) => Math.abs(t.zf(e0 + 5) - P.off) < 0.05 && e0 >= t.x0 && e1 <= t.x1);
      let badOn = null;
      for (const c of P.cars) {
        const q = X.frame(c.userData.s, P.off), d = Math.hypot(c.position.x - q.x, c.position.z - q.z);
        if (d > 0.3 && !badOn) badOn = c.userData.k8.num + ' ずれ' + d.toFixed(2) + 'm';
      }
      ok('笹塚の留置:線路の上・ホームより西', Math.abs(Math.abs(P.off) - 2) < 1e-6 && tr.length > 0 && !badOn && e0 > pr[1],
        '|off|=2 の線路の上・東端 > ホーム西端 ' + pr[1].toFixed(0), (badOn || ('off ' + P.off)) + '・東端 ' + e0.toFixed(1) + '・線路' + tr.length);
      const end = tr.length ? Math.min(...tr.map((t) => t.x1)) : -1e9;
      ok('笹塚の留置:車止めの手前', tr.length > 0 && e1 <= end - 2.0 && e1 >= end - 6.0, '線路の端の2〜6m 手前',
        tr.length ? (end - e1).toFixed(1) + 'm 手前' : '-');
      // ほかの線路が車体の幅に入ってこない(渡り線の分岐の先に置く)
      let foul = null;
      for (let s = e0; s <= e1; s += 1) for (const t of X.TRACKS) {
        if (tr.indexOf(t) >= 0 || s < t.x0 || s > t.x1) continue;
        const d = Math.abs(t.zf(s) - P.off);
        if (d < 3.0 && (!foul || d < foul[1])) foul = [t.id + ' s=' + s.toFixed(0), d];
      }
      ok('笹塚の留置:ほかの線路と離れる', !foul, '離れ3.0m 以上(東端は分岐の先)', foul ? foul[0] + ' 離れ' + foul[1].toFixed(2) + 'm' : 'すべて3.0m 以上');
      const lit = P.cars.filter((c) => c.userData.k8.lights !== 'off' || c.userData.k8.sign).length;
      const cabs = P.cars[0].userData.k8.cabR && P.cars[9].userData.k8.cabF && P.cars.slice(1, 9).every((c) => !c.userData.k8.cabF && !c.userData.k8.cabR);
      ok('笹塚の留置:運転台は両端・消灯', cabs && lit === 0, '両端に運転台・灯火と表示は消灯', (cabs ? '両端' : '運転台の位置違い') + '・点灯' + lit + '両');
    }
  }
  /* 2-4f 笹塚の3番線に 9000系10両(利用者指示)。基準は検証側で持つ:
       編成 9734F(新宿方から 9734・9034・9084・9534・9134・9584・9684・9234・9284・9784)、
       3番線=笹塚のホームに面する線路を南から数えて3番目(京王の番線の数え方)。
     守ること:①その線路の上 ②ホームの範囲に収まる ③ほかの線路(本線へ渡る分岐)が車体の幅に入ってこない
     ④上りの向き(新宿方=東端が先頭で前照灯、西端が尾灯)・表示器が点いている(各停 本八幡=利用者指示)
     ⑤40か所の扉がホームドアの開口に合う ⑥扉とホームドアはホーム側が開いている(利用者指示) */
  {
    const REF_9734F = ['9734', '9034', '9084', '9534', '9134', '9584', '9684', '9234', '9284', '9784'];
    const DOORX = [-7.05, -2.35, 2.35, 7.05];                 // 扉の中心(車両中心から。8000系・9000系とも)
    const sasa = X.STA.find((s) => s.n === '笹塚'), pr = X.platRange(sasa);
    // ホームの全長に掛かる線路を南(off の小さい側)から並べる
    const offs = [];
    for (const t of X.TRACKS) {
      if (t.x0 > pr[0] || t.x1 < pr[1]) continue;
      const o = t.zf(sasa.x); if (!offs.some((v) => Math.abs(v - o) < 0.5)) offs.push(o);
    }
    offs.sort((a, b) => a - b);
    const off3 = offs[2];
    const P = X.PARKS.find((q) => /笹塚/.test(q.name) && /3番線/.test(q.name));
    if (!P || offs.length !== 4) ok('笹塚の3番線に9000系', false, '10両(ホームの線路4本)', P ? '線路' + offs.length + '本' : '無い');
    else {
      const nums = P.cars.map((c) => c.userData.k8.num), ser = P.cars.every((c) => c.userData.k8.series === '9000');
      ok('笹塚の3番線に9000系10両', P.cars.length === 10 && ser && JSON.stringify(nums) === JSON.stringify(REF_9734F),
        '9734F(新宿方から)', P.cars.length + '両・' + (ser ? '9000系' : '形式違い') + '・' + nums.join(' '));
      const half = X.K8.LEN / 2, ss = P.cars.map((c) => c.userData.s);
      const e0 = Math.min(...ss) - half, e1 = Math.max(...ss) + half;
      let badOn = null;
      for (const c of P.cars) {
        const q = X.frame(c.userData.s, off3), d = Math.hypot(c.position.x - q.x, c.position.z - q.z);
        if (d > 0.3 && !badOn) badOn = c.userData.k8.num + ' ずれ' + d.toFixed(2) + 'm';
      }
      const tr = X.TRACKS.filter((t) => Math.abs(t.zf(sasa.x) - off3) < 0.05 && e0 >= t.x0 && e1 <= t.x1);
      ok('笹塚の3番線:線路の上・ホームに収まる', !badOn && tr.length > 0 && e0 >= pr[0] && e1 <= pr[1],
        '南から3番目の線路(off ' + off3.toFixed(2) + ')・ホーム ' + pr[0].toFixed(0) + '〜' + pr[1].toFixed(0),
        (badOn || 'ずれ0.3m 以内') + '・' + e0.toFixed(1) + '〜' + e1.toFixed(1));
      let foul = null;
      for (let s = e0; s <= e1; s += 1) for (const t of X.TRACKS) {
        if (tr.indexOf(t) >= 0 || s < t.x0 || s > t.x1) continue;
        const d = Math.abs(t.zf(s) - off3);
        if (d < 3.0 && (!foul || d < foul[1])) foul = [t.id + ' s=' + s.toFixed(0), d];
      }
      ok('笹塚の3番線:ほかの線路と離れる', !foul, '離れ3.0m 以上(西端は分岐の手前)', foul ? foul[0] + ' 離れ' + foul[1].toFixed(2) + 'm' : 'すべて3.0m 以上');
      // 向き:東端(s の小さい側)の車両が先頭(運転台・前照灯)、西端が最後尾(尾灯)。表示は全車で点く
      const byS = P.cars.slice().sort((a, b) => a.userData.s - b.userData.s), E = byS[0].userData.k8, W = byS[9].userData.k8;
      const head = (E.cabF || E.cabR) && E.lights === 'head' && (W.cabF || W.cabR) && W.lights === 'tail';
      const signs = P.cars.filter((c) => c.userData.k8.sign && c.userData.k8.sign.kind === '各停' && c.userData.k8.sign.dest === '本八幡').length;
      ok('笹塚の3番線:新宿方が先頭・各停 本八幡', head && signs === 10 && E.num === REF_9734F[0],
        '東端 ' + REF_9734F[0] + '=前照灯・西端=尾灯・各停 本八幡10両', (head ? '東端 ' + E.num + ' 前照灯' : '向き違い') + '・各停 本八幡' + signs + '両');
      // 扉:その線に面したホームドアの列の開口に、40か所の扉が合う
      const row = X.PSD.find((q) => q.st === sasa && Math.abs(q.off - off3) < 2.5);
      let worst = 0, nd = 0;
      if (row) for (const c of P.cars) for (const dx of DOORX) {
        const x = c.userData.s + dx; nd++;
        worst = Math.max(worst, Math.min(...row.open.map((o) => Math.abs(o - x))));
      }
      ok('笹塚の3番線:扉がホームドアの開口に合う', !!row && nd === 40 && worst < 0.3, '40か所・ずれ0.3m 未満',
        row ? nd + 'か所・最大のずれ ' + worst.toFixed(2) + 'm' : 'ホームドアの列なし');
      // 扉とホームドアが開いている。開く面は検証側で求める:上りの向き(東へ)の前 F と上 UP から R=F×UP、
      // 車体ローカル+z が +off(北)を向くか(seatCar と同じ式)。ホーム(列)が線路のどちら側かで正しい面が決まる
      const s = sasa.x, pA = X.frame(s - 1, 0), pB = X.frame(s + 1, 0), pO = X.frame(s, 0), pN = X.frame(s, 1);
      const fx = -(pB.x - pA.x), fz = -(pB.z - pA.z), lz = ((-fz) * (pN.x - pO.x) + fx * (pN.z - pO.z)) > 0 ? 1 : -1;
      const wantSide = row ? (row.off > off3 ? 1 : -1) * lz : 0;
      for (let i = 0; i < 100; i++) X.stepPSD(0.05);          // 5秒動かしても開いたまま(列車が停まらない列は閉じようとする)
      const doorsOK = P.cars.filter((c) => c.userData.doors && c.userData.doors.r === 1 && c.userData.doors.side === wantSide).length;
      ok('笹塚の3番線:扉とホームドアがホーム側で開く', !!row && row.r === 1 && doorsOK === 10,
        'ホームドア開・10両の扉がホーム側(' + (row && row.off > off3 ? '北' : '南') + ')で開く',
        row ? 'ホームドア ' + row.r + '・扉 ' + doorsOK + '両' : 'ホームドアの列なし');
    }
  }
  // 2-5 架線の高さの順序:トロリ線 < ちょう架線 < ビーム下弦(部材と干渉しない)
  {
    const good = X.WIRE_TRO < X.WIRE_CAT && X.WIRE_CAT < X.BEAM_LOW && X.BEAM_LOW < X.POLE_TOP;
    ok('架線とビームの高さ関係', good, 'トロリ<ちょう架<下弦<上弦',
      [X.WIRE_TRO, X.WIRE_CAT, X.BEAM_LOW, X.POLE_TOP].map((v) => v.toFixed(2)).join(' < '));
  }
  // 2-5b インテグレート架線の形(基準値は検証側が持つ)
  {
    // 電線の構成:き電ちょう架線2条+トロリ線1条。き電線は別に張らない
    let bad = null;
    const want = ['き電ちょう架線', 'き電ちょう架線', 'トロリ線'].join();
    for (const c of X.CHAINS) {
      if ((c.cond || []).join() !== want && !bad) bad = [c.ids[0], (c.cond || []).join('・') || '構成の記録なし'];
      if (!(c.twin >= CATREF.TWIN[0] && c.twin <= CATREF.TWIN[1]) && !bad) bad = [c.ids[0], '2条の間隔 ' + c.twin];
    }
    if (/function\s+feeder\s*\(/.test(X.__html) && !bad) bad = ['き電線(feeder)が別に張られている'];
    ok('電線=き電ちょう架線2条+トロリ線', bad === null && X.CHAINS.length > 0,
      '間隔' + CATREF.TWIN.join('〜') + 'm・き電線なし', bad ? bad.join(' ') : X.CHAINS.length + '本すべて');
  }
  {
    /* 偏位:直線では支持点ごとに左右へ交互(ジグザグ)、0.15〜0.25m。
       曲線(線路が柱間の弦から膨らむ所)では膨らむ側=曲線の外側へ寄せる(大きさ≤0.25m)。
       膨らみは検証側が線路の式と frame から独立に求める */
    const bulge = (zf, a, b) => {
      const fa = X.frame(a, zf(a)), fb = X.frame(b, zf(b));
      let m = 0;
      for (let u = 0.05; u < 0.96; u += 0.05) {
        const s = a + (b - a) * u, f = X.frame(s, zf(s)), g = X.frame(s, zf(s) + 1);
        const e = (f.x - fa.x - (fb.x - fa.x) * u) * (g.x - f.x) + (f.z - fa.z - (fb.z - fa.z) * u) * (g.z - f.z);
        if (Math.abs(e) > Math.abs(m)) m = e;
      }
      return m;
    };
    let bad = null, nS = 0, nC = 0;
    for (const c of X.CHAINS) {
      let prev = 0;
      for (let k = 1; k < c.nodes.length - 1; k++) {
        const d = c.d[k], s = c.nodes[k];
        const b = (bulge(c.zf, c.nodes[k - 1], s) + bulge(c.zf, s, c.nodes[k + 1])) / 2;
        if (Math.abs(b) < CATREF.BEND) {
          nS++;
          if ((Math.abs(d) < CATREF.STAG[0] || Math.abs(d) > CATREF.STAG[1]) && !bad) bad = [c.ids[0], 's=' + s.toFixed(0), '偏位 ' + d.toFixed(3)];
          if (prev && Math.sign(prev) === Math.sign(d) && !bad) bad = [c.ids[0], 's=' + s.toFixed(0), '直線で同じ側が続く'];
          prev = d;
        } else {
          nC++;
          if ((Math.sign(d) !== Math.sign(b) || Math.abs(d) > CATREF.STAG[1]) && !bad)
            bad = [c.ids[0], 's=' + s.toFixed(0), '曲線で外側へ寄っていない(偏位' + d.toFixed(3) + '・膨らみ' + b.toFixed(3) + ')'];
          prev = 0;
        }
      }
    }
    ok('トロリ線の偏位(直線は交互・曲線は外側)', bad === null && nS > 0, '±' + CATREF.STAG.join('〜') + 'm',
      bad ? bad.join(' ') : '直線' + nS + '・曲線' + nC + '支持点');
  }
  {
    /* 柱間のどこでもトロリ線が線路中心からパンタの集電範囲内(曲線では弦が内へ寄る)。電線の位置は、その点の線路の断面(線路に直角)と
       電線(支持点の間の直線)の交点で測る。2026-12(架線の引留め):分岐器の先端の付近では分岐線の電線が本線の電線と交わる(交差。
       分岐線の電線は先端の外の支持点へ向かって本線の反対の側へ抜ける)ので、その線路の電線のほかに、接触の高さを通るほかの電線
       (ほかの鎖の柱間)が集電範囲にあれば良い(パンタはどちらの電線にも触れる)。ほかの電線に頼る点の数も出す */
    const SP = X.CHAINS.map((c) => { const L = [];
      for (let k = 0; k < c.nodes.length - 1; k++) { const s0 = c.nodes[k], s1 = c.nodes[k + 1]; if (s1 - s0 < 0.05) continue;
        L.push({ s0: s0, s1: s1, A: X.frame(s0, c.zf(s0) + c.d[k]), B: X.frame(s1, c.zf(s1) + c.d[k + 1]) }); }
      return L; });
    const devOf = (q, s, f, tx, tz, nx, nz) => {            // 電線 q と断面(f を通り線路に直角)の交点の、断面に沿う f からの距離
      const bx = q.B.x - q.A.x, bz = q.B.z - q.A.z, den = bx * tx + bz * tz; if (Math.abs(den) < 1e-9) return null;
      const t = ((f.x - q.A.x) * tx + (f.z - q.A.z) * tz) / den; if (t < -0.01 || t > 1.01) return null;
      return (q.A.x + bx * t - f.x) * nx + (q.A.z + bz * t - f.z) * nz; };
    let worst = 0, at = null, nOther = 0, nAll = 0, worstOwn = 0;
    X.CHAINS.forEach((c, ci) => {
      for (const q of SP[ci]) for (let u = 0; u <= 1.0001; u += 0.05) {
        const s = q.s0 + (q.s1 - q.s0) * u, o = c.zf(s), f = X.frame(s, o), g = X.frame(s, o + 1);
        const nx = g.x - f.x, nz = g.z - f.z, tx = nz, tz = -nx;
        const own = devOf(q, s, f, tx, tz, nx, nz); let best = own === null ? 9 : Math.abs(own);
        nAll++; worstOwn = Math.max(worstOwn, Math.min(best, 9));
        if (best > CATREF.DEV) {
          for (let cj = 0; cj < SP.length; cj++) { if (cj === ci) continue;
            for (const r of SP[cj]) { if (s < Math.min(r.s0, r.s1) - 1 || s > Math.max(r.s0, r.s1) + 1) continue;
              const d = devOf(r, s, f, tx, tz, nx, nz); if (d !== null && Math.abs(d) < best) best = Math.abs(d); } }
          if (best <= CATREF.DEV) nOther++;
        }
        if (best > worst) { worst = best; at = [c.ids[0], 's=' + s.toFixed(0)]; }
      }
    });
    ok('トロリ線が集電範囲内', worst <= CATREF.DEV && nAll > 1000, '線路中心から≤' + CATREF.DEV + 'm(分岐器の先端の付近はほかの電線でも)',
      worst.toFixed(3) + 'm' + (at ? '(' + at.join(' ') + ')' : '') + '・' + nAll + '点(ほかの電線で ' + nOther + '点・その線路の電線だけなら最大 ' + worstOwn.toFixed(2) + 'm)');
  }
  {
    // ハンガ:約5m間隔。支持点から最初のハンガまでも離れすぎない。最短のハンガの長さ
    let bad = null, n = 0, maxSag = 0;
    for (const c of X.CHAINS) {
      const H = c.hang.slice().sort((a, b) => a - b);
      for (let k = 0; k < c.nodes.length - 1; k++) {
        const s0 = c.nodes[k], s1 = c.nodes[k + 1];
        if (s1 - s0 < 2 * CATREF.HANG_END) continue;
        const in_ = H.filter((h) => h > s0 && h < s1);
        n += in_.length;
        const pts = [s0].concat(in_, [s1]);
        for (let i = 1; i < pts.length; i++) {
          const g = pts[i] - pts[i - 1], lim = (i === 1 || i === pts.length - 1) ? CATREF.HANG_END : CATREF.HANG;
          if (g > lim + 1e-6 && !bad) bad = [c.ids[0], 's=' + pts[i - 1].toFixed(1) + '〜' + pts[i].toFixed(1), g.toFixed(2) + 'm'];
        }
        maxSag = Math.max(maxSag, c.sag[k] || 0);
      }
    }
    const minLen = X.WIRE_CAT - maxSag - X.WIRE_TRO;
    ok('ハンガの間隔', bad === null && n > 0, '≤' + CATREF.HANG + 'm(支持点から≤' + CATREF.HANG_END + 'm)',
      bad ? bad.join(' ') : n + '本');
    ok('トロリ線の高さ・ハンガの長さ', Math.abs(X.WIRE_TRO - CATREF.TRO) < 0.005 &&
      X.WIRE_CAT - X.WIRE_TRO >= CATREF.SYS[0] && X.WIRE_CAT - X.WIRE_TRO <= CATREF.SYS[1] && minLen >= CATREF.HANG_MIN,
      'トロリ' + CATREF.TRO + 'm・間隔' + CATREF.SYS.join('〜') + 'm・最短≥' + CATREF.HANG_MIN + 'm',
      'トロリ' + X.WIRE_TRO.toFixed(2) + 'm・間隔' + (X.WIRE_CAT - X.WIRE_TRO).toFixed(2) + 'm・最短' + minLen.toFixed(2) + 'm');
  }
  {
    // 支持点ごとに、その架線を支える可動ブラケット(または懸垂)があること
    let bad = null, n = 0;
    X.CHAINS.forEach((c, ci) => {
      for (let k = 1; k < c.nodes.length - 1; k++) {
        const s = c.nodes[k], o = c.zf(s) + c.d[k];
        n++;
        const q = X.SUPS.find((u) => Math.abs(u.s - s) < 1e-6 && u.ch.indexOf(ci) >= 0 && u.M.some((m) => Math.abs(m - o) < 1e-6));
        if (!q && !bad) bad = [c.ids[0], 's=' + s.toFixed(0)];
      }
    });
    const by = {}; for (const u of X.SUPS) by[u.mount] = (by[u.mount] || 0) + 1;
    ok('支持点に可動ブラケット', bad === null && n > 0, '全支持点', bad ? bad.join(' ') + ' に支持が無い' :
      Object.keys(by).map((k) => k + by[k]).join('・'));
  }
  {
    // 支持物がパンタ・車両に当たらない:付け根(柱の面・吊りパイプ)は線路中心から離す/
    // 振止め金具はトロリ線から離れるほど高い(上り勾配)
    const tracksAt = (s) => X.TRACKS.filter((t) => s >= t.x0 - 0.5 && s <= t.x1 + 0.5).map((t) => t.zf(s));
    let bad = null, nb = 0, ns = 0;
    for (const u of X.SUPS) {
      if (u.b !== undefined) {
        nb++;
        const near = Math.min.apply(null, tracksAt(u.s).map((z) => Math.abs(u.b - z)));
        if (near < CATREF.DROP_CLEAR && !bad) bad = [u.mount, 's=' + u.s.toFixed(0), '付け根が線路中心から' + near.toFixed(2) + 'm'];
      }
      for (const st of u.steady) {
        ns++;
        const dx = Math.abs(st[0][0] - st[1][0]), dy = st[0][1] - st[1][1];
        if ((dx < 0.3 || dy / dx < CATREF.STEADY_SLOPE) && !bad) bad = [u.mount, 's=' + u.s.toFixed(0), '振止めの勾配 ' + (dy / Math.max(dx, 1e-6)).toFixed(3)];
      }
      if (u.mount === 'ビーム' || u.mount === '屋根' || u.mount === '床版' || u.mount === '柱') {
        if (u.h1 === undefined && !bad) bad = [u.mount, 's=' + u.s.toFixed(0), 'ブラケットの記録なし'];
      }
    }
    ok('ブラケットがパンタに当たらない', bad === null && nb > 0, '付け根≥' + CATREF.DROP_CLEAR + 'm・振止め勾配≥' + CATREF.STEADY_SLOPE,
      bad ? bad.join(' ') : '付け根' + nb + '・振止め' + ns);
  }
  /* 近くのブラケットの部品(2026-12 利用者指示「可動ブラケットなどもリアルにして」)。登録(CATN.L=描くインスタンスの行列)を支持点ごとに:
     長幹がいし2本(上は水平・下は斜め上)が付け根から 0.8m 内・ちょう架線の受けの溝が電線の高さ(±0.015m)で架線の真下・曲線引金具の先がトロリ線
     (横 ±0.02m・高さ 0〜+0.05m)で蝶番は 0.15m 以上高い。カメラを置いて数えた描く数が枠を超えない(超えると部品が欠ける) */
  {
    let bad = null, n = 0; const L = X.CATN.L, near = (k, p, r) => L[k].filter((e) => Math.hypot(e[3] - p[0], e[7] - p[1], e[11] - p[2]) < r), at = (e, v) => [0, 1, 2].map((i) => e[4 * i] * v[0] + e[4 * i + 1] * v[1] + e[4 * i + 2] * v[2] + e[4 * i + 3]);
    const W = (s, o, h) => { const f = X.frame(s, o); return [f.x, X.railY(s) + X.RAIL_TOP + h, f.z]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const u of X.SUPS) { const fail = (m) => { bad = bad || (u.mount + ' s=' + u.s.toFixed(0) + ' ' + m); }; n++;
      if (u.b !== undefined) { const I = near('ins', W(u.s, u.b + 0.1 * u.dir, CATREF.TRO + 0.5), 0.8); if (I.filter((e) => Math.abs(e[4]) < 0.05).length < 1 || I.filter((e) => e[4] > 0.2).length < 1) fail('がいしが上下に無い(' + I.length + ')'); }
      for (const m of u.M) {
        const w = W(u.s, m, X.WIRE_CAT), sg = u.b === undefined ? -1 : 1;
        if (!near('yoke2', w, 0.3).some((e) => dist(at(e, [0, 0.10, 0]), w) < 0.015 && Math.sign(e[5]) === sg)) fail('ちょう架線の受けが電線に無い');
        if (u.b === undefined) continue;
        const c = W(u.s, m, CATREF.TRO);
        if (!near('arm', c, 1.4).some((e) => { const q = at(e, [0.95, -0.33, 0]), h = at(e, [0, -0.13, 0]); return Math.hypot(q[0] - c[0], q[2] - c[2]) < 0.02 && q[1] - c[1] > 0 && q[1] - c[1] < 0.05 && h[1] - q[1] > 0.15; })) fail('曲線引金具の先がトロリ線に無い'); } }
    let over = null, top = 0; for (let s = X.DOM.x0; s < X.DOM.x1; s += 90) { const f = X.frame(s, 0); X.camera.position.set(f.x, X.railY(s) + 4, f.z); X.catnDraw();
      for (const k of Object.keys(X.CATN.im)) { const im = X.CATN.im[k]; if (im.count > im.userData.cap) over = k + ' ' + im.count + '>' + im.userData.cap; if (k === 'ins') top = Math.max(top, im.count); } }
    ok('近くのブラケットの部品', bad === null && over === null && n > 500 && top > 10, 'がいし2本・受けと曲線引金具が電線に合う・枠を超えない', bad || over || n + '支持点・がいしは同時に最大 ' + top + '本');
  }
  {
    // 架線柱:建築限界の外(線路中心から柱の面まで)/ホームの上なら線路側の縁から離す/
    // 大屋根の下には建てない(屋根の梁から吊る)/ビームはき電ちょう架線より上
    const ROOF_HALF = 107, ROOF_T = ['isl', 'side', 'quad'];
    const underRoof = (s) => X.STA.some((st) => ROOF_T.indexOf(st.t) >= 0 && Math.abs(s - st.x) < ROOF_HALF);
    let bad = null, minC = 1e9;
    for (const q of X.POLES) {
      for (const t of X.TRACKS) {
        if (q.s < t.x0 - q.r || q.s > t.x1 + q.r) continue;
        const c = Math.abs(q.o - t.zf(q.s)) - q.r;
        minC = Math.min(minC, c);
        if (c < CATREF.POLE_CLEAR && !bad) bad = ['s=' + q.s.toFixed(0), t.id + 'から' + c.toFixed(2) + 'm'];
      }
      for (const pl of X.PLATS) {
        if (q.s < pl.x0 || q.s > pl.x1 || Math.abs(q.o - pl.off) > pl.hw) continue;
        // 線路側の縁(その縁の外に線路がある縁)からの距離
        for (const sg of [-1, 1]) {
          const edge = pl.off + sg * pl.hw;
          const faces = X.TRACKS.some((t) => q.s >= t.x0 && q.s <= t.x1 && sg * (t.zf(q.s) - edge) > 0 && sg * (t.zf(q.s) - edge) < 2.6);
          if (faces && Math.abs(edge - q.o) - q.r < CATREF.POLE_EDGE && !bad) bad = ['s=' + q.s.toFixed(0), 'ホームの縁から' + (Math.abs(edge - q.o) - q.r).toFixed(2) + 'm'];
        }
      }
      if (underRoof(q.s) && !bad) bad = ['s=' + q.s.toFixed(0), '大屋根の下に柱'];
    }
    for (const u of X.SUPS) if (underRoof(u.s) !== (u.mount.indexOf('屋根') === 0) && !bad) bad = ['s=' + u.s.toFixed(0), u.mount + 'が屋根の' + (underRoof(u.s) ? '下' : '外')];
    for (const b of X.BEAMS) {
      const y = X.railY(b.s) + X.RAIL_TOP + X.WIRE_CAT + CATREF.BEAM_OVER;
      if (b.y0 < y && !bad) bad = ['s=' + b.s.toFixed(0), 'ビームの下端が低い ' + (b.y0 - X.railY(b.s) - X.RAIL_TOP).toFixed(2)];
    }
    for (const L of X.POLE_LAMPS) if (!X.POLES.some((q) => Math.abs(q.s - L.s) < 0.01 && Math.abs(q.o - L.o) < 0.7) && !bad) bad = ['s=' + L.s.toFixed(0), '灯りが柱に付いていない'];
    /* 架線柱の灯りは駅部とポイント部だけ(2026-11 利用者指示):灯りの s はホームの範囲(検証側で駅の中心 ±105m、笹塚は −155〜+55)の外 25m 以内か、
       分岐器(TURNOUTS の先端〜かかと)の 20m 以内。駅間の柱(駅の範囲から 150m 以上・分岐器から 60m 以上)には灯りが無い。灯りは 20本以上 */
    { let badL = null, nIn = 0; const inSta = (s, m) => X.STA.some((st, i) => s > (i === 0 ? st.x - 155 : st.x - 105) - m && s < (i === 0 ? st.x + 55 : st.x + 105) + m);
      const inPt = (s, m) => X.TURNOUTS.some((T) => s > Math.min(T.s, T.heel) - m && s < Math.max(T.s, T.heel) + m);
      for (const L of X.POLE_LAMPS) { if (inSta(L.s, 25) || inPt(L.s, 20)) nIn++; else if (!badL) badL = 's=' + L.s.toFixed(0) + ' の灯りが駅部・ポイント部の外'; }
      for (const q of X.POLES) if (!inSta(q.s, 150) && !inPt(q.s, 60) && X.POLE_LAMPS.some((L) => Math.abs(L.s - q.s) < 0.01) && !badL) badL = '駅間の柱 s=' + q.s.toFixed(0) + ' に灯り';
      ok('架線柱の灯りは駅部とポイント部', badL === null && nIn >= 20, '駅の範囲の外 25m・分岐器の 20m 以内だけ・20本以上', badL || nIn + '本'); }
    ok('架線柱の位置', bad === null && X.POLES.length > 0, '線路中心から面まで≥' + CATREF.POLE_CLEAR + 'm・ホームの縁から≥' + CATREF.POLE_EDGE + 'm・大屋根の下に無し',
      bad ? bad.join(' ') : X.POLES.length + '本(最小' + minC.toFixed(2) + 'm)・ビーム' + X.BEAMS.length);
  }
  /* 2-5b 架線の引留め(2026-12 利用者指示「架線の引留め」。以前は分岐線・行き止まりの架線が端で宙に終わっていた)。検証側で独立に:
     ・引き留める端=端どうしでつながる線路(登録簿 TRACKS)の鎖の端(区間の端の 10m 内を除く)。端の線路の中心から 0.05m 内をほかの線路が通れば
       分岐(分岐器の先端)、通らなければ車止め。端ごとに引留め(登録簿 ANCHORS)がちょうど1つで種類が同じ・端は 30 以上
     ・電線の道筋(ANCHORS の path=トロリ線の点・mpath=き電ちょう架線の高さ・ss=点の s):最初の点=鎖の端の節点(接触の高さ・その偏位)、
       平面で Sr(鎖の最後の支持点)のトロリ線・端・次の点が一直線(0.02m。支持点の間の電線は直線)、点はどれも支持点(POLE_S)の断面の上、
       端の外の続いた支持点(分岐は先端の 0.3m 先から最初の点・車止めは端から 5〜60m)、最後の点の前は接触の高さ(レール面+4.95m)で
       き電ちょう架線との間隔はほかの支持点と同じ、振止めの点(端と引き留める点の間)は登録簿 SUPS のその支持点の架線にあり、ほかの架線から 0.2m 以上
     ・引き留める点:トロリ線は接触の高さから 分岐 0.25〜0.8m・車止め 0.15〜0.8m 上、き電ちょう架線はトロリ線より 0.3m 以上上、どの線路の中心からも
       1.3m 以上(パンタ・車両に当たらない)。取り付け=柱(その支持点の柱から 0.35m の内・間に線路なし・柱の頂部はき電ちょう架線より上)/
       ビーム(その支持点のビームの端から 0.15m の内・両端に柱・下端がき電ちょう架線より上)/大屋根の下は屋根(検証側の表)/掘割の床版の下は床版
     ・長幹がいし+ターンバックル=最後の区間の端の 1.0〜1.8m。その区間はどの線路の中心からも横に 1.1m 以上か、接触の高さから 0.25m 以上上
       (パンタががいしに触れない)。ハンガは区間ごとに 5.5m 以下(支持点から 3m 以下)
     ・描いた電線(区画の LineSegments):区間ごとのトロリ線の線分(最後はがいしの手前まで)と、き電ちょう架線2条(間隔 0.12〜0.18m)
     ・支線:柱・ビームで引き留める所は1本以上、その支持点の柱から端の外へ 2.5m 以上(張力と反対へ引く)。上端は柱の頂部から 1m の内で、引き留めた
       き電ちょう架線より上。足元は床版・ケーブルトラフの蓋・掘割の底の面の上(±0.02m。基礎はトラフの蓋の幅に収まるか外)、線路の中心から 1.7m・
       ホームの外・区間の内。支線は線路の中心から 1.5m・大屋根の下を通らない */
  {
    const AN = { DOM: 10, TIP: 0.05, END_MIN: 30, COL: 0.02, SEC: 0.01, GAP: 0.3, BUF: [5, 60], SEP: 0.2, RISE_T: [0.25, 0.8], RISE_B: [0.15, 0.8],
      MSG: 0.3, CLR: 1.3, POLE: 0.35, BEAM_IN: 0.15, INS: [1.0, 1.8], INS_LAT: 1.1, INS_UP: 0.25, GUY_OUT: 2.5, GUY_TOP: 1.0, SEAT: 0.02,
      FOOT: 0.16, GUY_CLR: 1.7, GUY_LINE: 1.5, ROOF_HALF: 107, ROOF_T: ['isl', 'side', 'quad'] };
    const underRoof = (s) => X.STA.some((st) => AN.ROOF_T.indexOf(st.t) >= 0 && Math.abs(s - st.x) < AN.ROOF_HALF);
    const rt = (s) => X.railY(s) + X.RAIL_TOP;
    const latOf = (s, p) => { const f = X.frame(s, 0); return -(p[0] - f.x) * Math.sin(f.a) + (p[2] - f.z) * Math.cos(f.a); };
    const lonOf = (s, p) => { const f = X.frame(s, 0); return (p[0] - f.x) * Math.cos(f.a) + (p[2] - f.z) * Math.sin(f.a); };
    const sOfP = (p, s0) => { let s = s0; for (let i = 0; i < 8; i++) s += lonOf(s, p); return s; };
    const tracksAt = (s) => X.TRACKS.filter((t) => s >= t.x0 - 0.5 && s <= t.x1 + 0.5);
    const lerp = (p, q, t) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t);
    const WL = []; for (const C of X.VIA_CH) for (let i = 0; i + 5 < C.wl.length; i += 6) WL.push(C.wl.slice(i, i + 6));
    const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const segsNear = (p, q, r) => WL.filter((g) => (d3(g.slice(0, 3), p) < r && d3(g.slice(3), q) < r) || (d3(g.slice(0, 3), q) < r && d3(g.slice(3), p) < r));
    // 足元の面:床版・ケーブルトラフの蓋・掘割の底(区間の上端は両端の高い方なので、線路の高さの差で戻す)。基礎がトラフの縁に掛かれば null
    const seatOf = (sf, of) => { let top = null, edge = false; const lo = of - AN.FOOT, hi = of + AN.FOOT;
      for (const e of X.STRUCT) { if (e.tag !== '床版' && e.tag !== 'ケーブルトラフ' && e.tag !== '掘割の底') continue;
        if (sf < e.s0 - 0.01 || sf > e.s1 + 0.01 || hi < e.o0 - 0.01 || lo > e.o1 + 0.01) continue;
        if (e.tag === 'ケーブルトラフ' && (lo < e.o0 - 0.01 || hi > e.o1 + 0.01)) { edge = true; continue; }
        if (of < e.o0 - 0.01 || of > e.o1 + 0.01) continue;
        const h = e.tag === '掘割の底' ? X.floorY : X.railY, y = e.y1 - (Math.max(h(e.s0), h(e.s1)) - h(sf));
        if (top === null || y > top.y) top = { y: y, tag: e.tag }; }
      return edge ? null : top; };
    // 引き留める端(検証側)
    const nxT = new Map(), pvT = new Set();
    for (const a of X.TRACKS) for (const b of X.TRACKS) if (a !== b && Math.abs(b.x0 - a.x1) < 0.01 && Math.abs(b.zf(b.x0) - a.zf(a.x1)) < 0.02) { nxT.set(a, b); pvT.add(b); }
    const ends = [];
    for (const t of X.TRACKS) { if (pvT.has(t)) continue; const L = [t]; for (let c = t; nxT.has(c);) { c = nxT.get(c); L.push(c); }
      for (const end of [0, 1]) { const own = end ? L[L.length - 1] : L[0], E = end ? own.x1 : own.x0;
        if (Math.abs(E - X.DOM.x0) < AN.DOM || Math.abs(E - X.DOM.x1) < AN.DOM) continue;
        const o = own.zf(E), tip = X.TRACKS.some((q) => L.indexOf(q) < 0 && E >= q.x0 - 0.5 && E <= q.x1 + 0.5 && Math.abs(q.zf(E) - o) < AN.TIP);
        ends.push({ id: own.id, E: E, u: end ? 1 : -1, kind: tip ? '分岐' : '車止め' }); } }
    const A = X.ANCHORS || [];
    let bad = null, nVia = 0, minClr = 9, minIns = 9;
    const GU = new Set();
    const by = {}, kinds = {};
    for (const e of ends) {
      const fail = (m) => { if (!bad) bad = [e.id + (e.u > 0 ? ' x1' : ' x0') + ' s=' + e.E.toFixed(1), m]; };
      kinds[e.kind] = (kinds[e.kind] || 0) + 1;
      const m = A.filter((a) => { const ids = X.CHAINS[a.ch].ids; return ids[a.end ? ids.length - 1 : 0] === e.id && Math.abs(a.E - e.E) < 0.01; });
      if (m.length !== 1) { fail('引留めが ' + m.length + 'つ'); continue; }
      const a = m[0], c = X.CHAINS[a.ch], n = c.nodes.length, k = a.end ? n - 1 : 0, kr = a.end ? n - 2 : 1;
      if (a.kind !== e.kind) { fail('種類 ' + a.kind + '≠' + e.kind); continue; }
      const P = a.path, M = a.mpath, S = a.ss, L = P.length - 1;
      if (Math.abs(c.nodes[k] - e.E) > 0.01 || !(L >= 1 && L <= 2 && M.length === P.length && S.length === P.length)) { fail('道筋の記録'); continue; }
      by[a.mount] = (by[a.mount] || 0) + 1;
      // 最初の点=鎖の端の節点・Sr〜端〜次の点が平面で一直線
      const f0 = X.frame(e.E, c.zf(e.E) + c.d[k]);
      if (d3(P[0], [f0.x, rt(e.E) + CATREF.TRO, f0.z]) > 0.005) fail('最初の点が鎖の端の節点でない');
      { const fr = X.frame(c.nodes[kr], c.zf(c.nodes[kr]) + c.d[kr]), dx = P[1][0] - fr.x, dz = P[1][2] - fr.z;
        const d = Math.abs((P[0][0] - fr.x) * dz - (P[0][2] - fr.z) * dx) / Math.hypot(dx, dz);
        if (d > AN.COL) fail('Sr から次の支持点まで電線が折れる ' + d.toFixed(3) + 'm'); }
      // 支持点:断面の上・端の外の続いた点
      if (Math.abs(S[0] - e.E) > 0.01) fail('道筋が端から始まらない');
      for (let i = 0; i <= L; i++) if (Math.abs(lonOf(S[i], P[i])) > AN.SEC) fail('点 ' + i + ' が s=' + S[i].toFixed(1) + ' の断面の上にない');
      for (let i = 1; i <= L; i++) {
        if (!X.POLE_S.some((q) => Math.abs(q - S[i]) < 0.01)) fail('s=' + S[i].toFixed(1) + ' が支持点でない');
        if (e.u * (S[i] - S[i - 1]) <= 0) fail('端の外へ向かわない');
        const lo = i === 1 ? (e.kind === '分岐' ? AN.GAP : null) : 0.01;
        if (lo !== null && X.POLE_S.some((q) => e.u * (q - S[i - 1]) > lo && e.u * (S[i] - q) > 0.01)) fail('s=' + S[i - 1].toFixed(1) + '〜' + S[i].toFixed(1) + ' の間の支持点を飛ばす');
      }
      if (e.kind === '車止め') { const d = e.u * (S[L] - e.E); if (d < AN.BUF[0] || d > AN.BUF[1]) fail('車止めから ' + d.toFixed(1) + 'm で引き留める'); }
      // 高さ
      for (let i = 0; i < L; i++) { if (Math.abs(P[i][1] - rt(S[i]) - CATREF.TRO) > 0.005) fail('点 ' + i + ' が接触の高さでない');
        const g = M[i] - P[i][1]; if (g < CATREF.SYS[0] - 0.005 || g > CATREF.SYS[1] + 0.005) fail('点 ' + i + ' のき電ちょう架線の間隔 ' + g.toFixed(2)); }
      const rise = P[L][1] - rt(S[L]) - CATREF.TRO, RR = e.kind === '分岐' ? AN.RISE_T : AN.RISE_B;
      if (rise < RR[0] || rise > RR[1]) fail('引き留める点のトロリ線の上げ ' + rise.toFixed(2) + 'm');
      if (M[L] < P[L][1] + AN.MSG) fail('き電ちょう架線がトロリ線の ' + (M[L] - P[L][1]).toFixed(2) + 'm 上');
      // 振止め(via)
      if (L === 2) {
        nVia++;
        const sR = S[1], wR = latOf(sR, P[1]), sups = X.SUPS.filter((u) => Math.abs(u.s - sR) < 1e-6);
        if (!sups.some((u) => u.M.some((q) => Math.abs(q - wR) < 0.01))) fail('振止め s=' + sR.toFixed(1) + ' に支持が無い');
        const near = Math.min(9, ...sups.flatMap((u) => u.M).filter((q) => Math.abs(q - wR) >= 0.01).map((q) => Math.abs(q - wR)));
        if (near < AN.SEP) fail('振止めがほかの架線から ' + near.toFixed(2) + 'm');
      }
      // 引き留める点:線路から離れる・取り付け
      const sQ = S[L], oQ = latOf(sQ, P[L]);
      if (Math.abs(oQ - a.om) > 0.01) fail('引き留める点の記録');
      for (const t of tracksAt(sQ)) { const d = Math.abs(t.zf(sQ) - oQ); minClr = Math.min(minClr, d); if (d < AN.CLR) fail('引き留める点が ' + t.id + ' の中心から ' + d.toFixed(2) + 'm'); }
      const deck = sQ > X.DECK_END ? X.CUT_DECKS.find((d) => sQ >= Math.min(d.aS, d.aN) - 0.01 && sQ <= Math.max(d.bS, d.bN) + 0.01) : null;
      const want = underRoof(sQ) ? '屋根' : (deck ? '床版' : null);
      if (want ? a.mount !== want : (a.mount !== '柱' && a.mount !== 'ビーム')) fail('取り付け ' + a.mount + (want ? '(' + want + 'の下)' : ''));
      const poleAt = (o, r) => X.POLES.find((q) => Math.abs(q.s - sQ) < 0.01 && Math.abs(q.o - o) <= r);
      let gPole = [];
      if (a.mount === '柱') {
        const q = poleAt(oQ, AN.POLE);
        if (!q) fail('柱が無い');
        else { gPole = [q.o];
          if (tracksAt(sQ).some((t) => (t.zf(sQ) - q.o) * (t.zf(sQ) - oQ) < 0)) fail('柱との間に線路');
          if (q.y1 < M[L] + 0.2) fail('柱の頂部が低い'); }
      } else if (a.mount === 'ビーム') {
        const b = X.BEAMS.find((b) => Math.abs(b.s - sQ) < 0.01 && oQ >= b.o0 + AN.BEAM_IN && oQ <= b.o1 - AN.BEAM_IN);
        if (!b) fail('ビームが無い');
        else { const p0 = poleAt(b.o0, 0.3), p1 = poleAt(b.o1, 0.3);
          if (!p0 || !p1) fail('ビームの端に柱が無い'); else gPole = [p0.o, p1.o];
          if (b.y0 < M[L] + 0.1) fail('ビームの下端がき電ちょう架線より低い'); }
      } else if (a.mount === '床版' && !(deck && M[L] < deck.bot - 0.1)) fail('床版の下でない');
      // がいし・ターンバックル
      { const p0 = P[L - 1], p1 = P[L], len = d3(p0, p1), il = (1 - a.tW) * len;
        if (Math.abs(len - a.Ll) > 0.01) fail('最後の区間の長さの記録');
        if (il < AN.INS[0] || il > AN.INS[1] || !(a.tW > 0 && a.tI > a.tW && a.tI < 1)) fail('がいしとターンバックル ' + il.toFixed(2) + 'm');
        for (let t = a.tW; t <= 1.0001; t += 0.05) { const p = lerp(p0, p1, t), s = sOfP(p, S[L - 1] + (S[L] - S[L - 1]) * t);
          for (const tr of tracksAt(s)) { const l = Math.abs(latOf(s, p) - tr.zf(s)), up = p[1] - rt(s) - CATREF.TRO;
            minIns = Math.min(minIns, l < AN.INS_LAT ? 9 + up : l);
            if (l < AN.INS_LAT && up < AN.INS_UP) fail('がいしが ' + tr.id + ' のパンタに当たる(横 ' + l.toFixed(2) + '・上 ' + up.toFixed(2) + 'm)'); } } }
      // 描いた電線とハンガ
      for (let i = 0; i < L; i++) {
        const t1 = i === L - 1 ? a.tW : 1, q = lerp(P[i], P[i + 1], t1);
        if (!segsNear(P[i], q, 0.005).length) fail('区間 ' + i + ' のトロリ線を描いていない');
        const mq = M[i] + (M[i + 1] - M[i]) * t1, tw = segsNear([P[i][0], M[i], P[i][2]], [q[0], mq, q[2]], 0.10);
        const sep = tw.length === 2 ? d3(tw[0].slice(0, 3), d3(tw[0].slice(0, 3), tw[1].slice(0, 3)) < d3(tw[0].slice(0, 3), tw[1].slice(3)) ? tw[1].slice(0, 3) : tw[1].slice(3)) : 0;
        if (tw.length !== 2 || sep < CATREF.TWIN[0] || sep > CATREF.TWIN[1]) fail('区間 ' + i + ' のき電ちょう架線 ' + tw.length + '条・間隔 ' + sep.toFixed(3));
        const s0 = S[i], s1 = S[i] + (S[i + 1] - S[i]) * t1, H = a.hang.filter((h) => (h - s0) * (h - s1) < 0).sort((x, y) => e.u * (x - y));
        if (Math.abs(s1 - s0) > 2 * CATREF.HANG_END) { const pts = [s0].concat(H, [s1]);
          for (let j = 1; j < pts.length; j++) { const g = Math.abs(pts[j] - pts[j - 1]), lim = (j === 1 || j === pts.length - 1) ? CATREF.HANG_END : CATREF.HANG;
            if (g > lim + 1e-6) fail('区間 ' + i + ' のハンガの間隔 ' + g.toFixed(2) + 'm'); } }
      }
      // 支線
      if ((a.mount === '柱' || a.mount === 'ビーム') && !a.guys.some((G) => gPole.some((o) => Math.abs(G.o - o) < 0.01))) fail('支線が無い');
      for (const G of a.guys) {
        const q = X.POLES.find((q) => Math.abs(q.s - G.s) < 0.01 && Math.abs(q.o - G.o) < 0.01);
        if (!q || Math.abs(G.s - sQ) > 0.01) { fail('支線が引き留める支持点の柱に無い'); continue; }
        GU.add(G);
        if (e.u * (G.sf - G.s) < AN.GUY_OUT) fail('支線が端の外へ引かない(' + (G.sf - G.s).toFixed(1) + 'm)');
        if (G.y0 > q.y1 + 0.01 || G.y0 < q.y1 - AN.GUY_TOP || G.y0 < M[L]) fail('支線の上端 ' + (G.y0 - q.y1).toFixed(2) + 'm(柱の頂部から)');
        const st = seatOf(G.sf, G.of);
        if (!st || Math.abs(st.y - G.yf) > AN.SEAT) fail('支線の足元 ' + (st ? (G.yf - st.y).toFixed(3) + 'm(' + st.tag + ')' : 'の面が無い・トラフの縁'));
        if (tracksAt(G.sf).some((t) => Math.abs(t.zf(G.sf) - G.of) < AN.GUY_CLR)) fail('支線の足元が線路に近い');
        if (X.PLATS.some((pl) => G.sf > pl.x0 - 1 && G.sf < pl.x1 + 1 && Math.abs(G.of - pl.off) < pl.hw + 0.3)) fail('支線の足元がホームの上');
        if (G.sf < X.DOM.x0 || G.sf > X.DOM.x1) fail('支線の足元が区間の外');
        for (let t = 0; t <= 1.0001; t += 0.1) { const s = G.s + (G.sf - G.s) * t, o = G.o + (G.of - G.o) * t;
          if (underRoof(s)) fail('支線が大屋根の下');
          for (const tr of tracksAt(s)) if (Math.abs(tr.zf(s) - o) < AN.GUY_LINE) fail('支線が ' + tr.id + ' に近い'); }
      }
    }
    if (A.length !== ends.length && !bad) bad = ['全体', '引留め ' + A.length + '・引き留める端 ' + ends.length];
    ok('架線の引留め', X.ANCHORS !== null && bad === null && ends.length >= AN.END_MIN,
      '端(分岐器の先端・車止め)ごとに1つ・交差の道筋・上げ・線路から≥' + AN.CLR + 'm・がいしがパンタに当たらない・柱/ビーム/屋根/床版・支線',
      bad ? bad.join(' ') : ends.length + 'か所(' + Object.keys(kinds).map((t) => t + ' ' + kinds[t]).join('・') + '・振止め ' + nVia + ')・' +
        Object.keys(by).map((t) => t + ' ' + by[t]).join('・') + '・支線 ' + GU.size + '・引き留める点は線路の中心から ' + minClr.toFixed(2) + 'm・がいしは ' + (minIns < 9 ? '横に ' + minIns.toFixed(2) : '上に ' + (minIns - 9).toFixed(2)) + 'm');
  }
  // 2-6 同じ場所に線路(と架線)が二重に敷かれていないこと
  //     副本線や留置線を分岐の終わりより先まで伸ばすと、本線と同じ位置に架線が重なり
  //     「不要な線」として見える。実際にこの検査で12組の重複を検出・除去した。
  {
    const T = X.TRACKS;
    let worst = null, pairs = 0;
    for (let i = 0; i < T.length; i++) {
      for (let j = i + 1; j < T.length; j++) {
        const a = T[i], b = T[j];
        const lo = Math.max(a.x0, b.x0), hi = Math.min(a.x1, b.x1);
        if (hi - lo < 20) continue;
        let run = 0, best = 0;
        for (let s = lo; s <= hi; s += 5) {
          if (Math.abs(a.zf(s) - b.zf(s)) < 0.15) { run += 5; if (run > best) best = run; }
          else run = 0;
        }
        if (best >= 20) { pairs++; if (!worst || best > worst[2]) worst = [a.id, b.id, best]; }
      }
    }
    // ※分岐の見え方を優先し、副本線・留置線は本線と重なる範囲まで敷設する方針に
    //   戻したため、ここは合否ではなく参考値として出す。
    rows.push(['線路の重複(参考)', '-',
      pairs ? pairs + '組 最長' + worst[2] + 'm' : '0組', 'OK']);
  }
  rows.push(['架線柱の本数', '-', X.POLE_S.length + '本', 'OK']);
  rows.push(['敷設した線路', '-', X.TRACKS.length + '本', 'OK']);
} else {
  rows.push(['架線の検査', 'TRACKS/WIRES', '未登録(スキップ)', '--']);
}

/* ---- 3. 高架橋の構造(RCラーメン) -------------------------------------------
   柱・梁・床版・高欄は結合ジオメトリで作るので、登録簿(VIA_COLS・STRUCT)で測る。
   構造上の目安は検証側が持つ(HTMLからは読まない)。 */
{
  const V = {
    COL_IN: 1.0,       // 柱の中心は桁端から1.0m以上内側(側道に出ない)
    COL_GAP: 9.6,      // 1列の柱の間隔の上限[m](横梁の支間)
    SPAN_MAX: 45,      // 柱の列の間隔の上限[m](道路・鉄道を跨ぐ桁の支間)
    PAR_H: 2.1,        // 高欄の上端(レール面から)[m]=従来の防音壁と同じ
    BODY_HW: 1.385 + 0.06, BODY_Y: [0.3, 4.3],
  };
  const C = X.VIA_COLS;
  ok('柱の列がある', C.length > 300, '300列以上', C.length + '列');
  let bIn = null, bGap = null, bSpan = null, bTop = null;
  for (let i = 0; i < C.length; i++) {
    const c = C[i];
    if (c.offs.length < 2 && !bIn) bIn = ['s=' + c.s.toFixed(0), c.offs.length + '本'];
    for (const o of c.offs) { const h = X.deckHalf(c.s, o < 0 ? -1 : 1); if (Math.abs(o) > h - V.COL_IN + 1e-6 && !bIn) bIn = ['s=' + c.s.toFixed(0), 'off=' + o.toFixed(2), '桁端' + h.toFixed(2)]; }
    for (let k = 1; k < c.offs.length; k++) {
      const g = c.offs[k] - c.offs[k - 1];
      if (g > V.COL_GAP && !bGap) bGap = ['s=' + c.s.toFixed(0), g.toFixed(2) + 'm'];
    }
    if (Math.abs(c.top - (X.railY(c.s) - 2.4)) > 0.01 && !bTop) bTop = ['s=' + c.s.toFixed(0), c.top.toFixed(2)];
    if (i > 0) {
      const d = c.s - C[i - 1].s;
      if (d > V.SPAN_MAX && !bSpan) bSpan = [C[i - 1].s.toFixed(0) + '〜' + c.s.toFixed(0), d.toFixed(0) + 'm'];
    }
  }
  ok('柱が桁の下に収まる', bIn === null, '桁端から' + V.COL_IN + 'm以上内側・2本以上', bIn ? bIn.join(' ') : '全て');
  ok('1列の柱の間隔', bGap === null, '≤' + V.COL_GAP + 'm', bGap ? bGap.join(' ') : '全て');
  ok('柱の列の間隔(支間)', bSpan === null, '≤' + V.SPAN_MAX + 'm', bSpan ? bSpan.join(' ') : '全て');
  ok('柱の上端=横梁の下端', bTop === null, 'レール面-2.4m', bTop ? bTop.join(' ') : '全て');
  // 床版と高欄が全線に途切れなく続く(登録簿の区間を合成して隙間を探す)
  const cover = (tag, pred) => {
    const seg = X.STRUCT.filter((q) => q.tag === tag && pred(q)).map((q) => [q.s0, q.s1]).sort((a, b) => a[0] - b[0]);
    let end = X.DOM.x0, gap = null;
    for (const g of seg) { if (g[0] > end + 0.05 && !gap) gap = [end.toFixed(1), g[0].toFixed(1)]; end = Math.max(end, g[1]); }
    if (end < X.DECK_END - 0.05 && !gap) gap = [end.toFixed(1), X.DECK_END.toFixed(1)];
    return gap;
  };
  const gS = cover('床版', () => true), gN = cover('高欄', (q) => q.o0 > 0), gSo = cover('高欄', (q) => q.o1 < 0);
  ok('床版が途切れない', gS === null, X.DOM.x0.toFixed(0) + '〜' + X.DECK_END, gS ? '隙間 ' + gS.join('〜') : '連続');
  ok('高欄が両側で途切れない', gN === null && gSo === null, '北・南とも連続',
    gN ? '北 ' + gN.join('〜') : gSo ? '南 ' + gSo.join('〜') : '連続');
  // 高欄の高さと位置(桁端に立つ)
  let bP = null;
  for (const q of X.STRUCT) {
    if (q.tag !== '高欄') continue;
    const s = (q.s0 + q.s1) / 2, top = q.y1 - Math.max(X.railY(q.s0), X.railY(q.s1));
    const sd = q.o0 + q.o1 < 0 ? -1 : 1, h = Math.max(X.deckHalf(q.s0, sd), X.deckHalf(q.s1, sd)) + 0.06;   // 笠木は外へ6cm張り出す(側ごと)
    if (Math.abs(top - V.PAR_H) > 0.05 && !bP) bP = ['s=' + s.toFixed(0), '高さ' + top.toFixed(2)];
    const outer = Math.max(Math.abs(q.o0), Math.abs(q.o1));
    // 掃引は2m標本・誤差2cmで間引くので、標本の間の曲がり(幅のなめらかな変化)ぶんを8cmまで許す
    // (登録簿は横に動く所を細かく切るので、標本の間の直線の上の点も測る。幅の変わり始めで最大7cm。床版も同じ標本で描く)
    if (Math.abs(outer - h) > 0.08 && !bP) bP = ['s=' + s.toFixed(0), '外面' + outer.toFixed(2) + '≠桁端+笠木' + h.toFixed(2)];
  }
  ok('高欄の高さ・位置', bP === null, 'レール面+' + V.PAR_H + 'm・桁端', bP ? bP.join(' ') : '全て');
  // 高架の部品(高欄・ケーブルトラフ・柱・梁)が車両の通る空間に入らない
  let bC = null, n = 0;
  for (const q of X.STRUCT) {
    if (['高欄', 'ケーブルトラフ', '柱', '横梁', '縦梁'].indexOf(q.tag) < 0) continue;
    n++;
    for (const s of [q.s0, (q.s0 + q.s1) / 2, q.s1]) {
      const y = X.railY(s);
      for (const t of X.TRACKS) {
        if (s < t.x0 || s > t.x1) continue;
        const o = t.zf(s);
        if (q.y1 > y + V.BODY_Y[0] && q.y0 < y + V.BODY_Y[1] && q.o1 > o - V.BODY_HW && q.o0 < o + V.BODY_HW && !bC)
          bC = [q.tag, 's=' + s.toFixed(0), t.id];
      }
    }
  }
  ok('高架の部品が車両に当たらない', bC === null, '0件(' + n + '部品)', bC ? bC.join(' ') : '0件(' + n + '部品)');
}

/* ---- 4. 仙川の掘割(利用者指示 2026-10-11:仙川駅は左右の土地より7m 程度低い掘割の中の駅) ----------------
   擁壁・底・渡る床版・架線柱は登録簿(STRUCT の '擁壁'・'掘割の底'・'掘割を渡る床版'・'橋上駅舎'、POLES)で測る。
   要件は検証側が持つ:深さ・擁壁の内面の余裕(高架の高欄の内面と同じ=最外軌道+2.21m・ホームの外縁+0.36m)・
   床版の下端(き電ちょう架線 5.9m の上) */
{
  const CUT = { DEPTH: [6.0, 8.0], CLEAR: 2.21, PLAT: 0.36, DECK: 6.2, BASE: 0.49, TOL: 0.03 };
  const st = X.STA.find((s) => s.n === '仙川');
  const depth = -(X.railY(st.x) + X.RAIL_TOP);
  ok('仙川は掘割の駅', depth >= CUT.DEPTH[0] && depth <= CUT.DEPTH[1], '地表からレール面まで' + CUT.DEPTH.join('〜') + 'm', depth.toFixed(2) + 'm');
  const W = X.STRUCT.filter((q) => q.tag === '擁壁'), F = X.STRUCT.filter((q) => q.tag === '掘割の底');
  const tracksAt = (s) => X.TRACKS.filter((t) => s >= t.x0 && s <= t.x1).map((t) => t.zf(s));
  // 擁壁の内面:登録簿の区間(6m 以下)ごとに、両端の必要な幅の小さい方より外。上端は地表より上・下端は道床より下
  const needAt = (s, sg) => { let n = Math.max(...tracksAt(s).map((o) => sg * o)) + CUT.CLEAR;
    for (const p of X.PLATS) if (s >= p.x0 && s <= p.x1 && sg * p.off > 0) n = Math.max(n, sg * p.off + p.hw + CUT.PLAT);
    return n; };
  let bW = null;
  for (const q of W) {
    const sg = (q.o0 + q.o1) > 0 ? 1 : -1, inner = sg > 0 ? q.o0 : -q.o1;
    const need = Math.min(needAt(q.s0, sg), needAt(q.s1, sg));
    if (inner < need - CUT.TOL && !bW) bW = ['s=' + q.s0.toFixed(0), sg > 0 ? '北' : '南', '内面' + inner.toFixed(2) + '<' + need.toFixed(2)];
    if (q.y1 < 0 && !bW) bW = ['s=' + q.s0.toFixed(0), '上端' + q.y1.toFixed(2)];
    if (q.y0 > Math.min(X.railY(q.s0), X.railY(q.s1)) - 0.5 && !bW) bW = ['s=' + q.s0.toFixed(0), '下端' + q.y0.toFixed(2)];
  }
  // 掘割(道床が地表より 1m 以上低い所)は 5m ごとに両側の擁壁と底がある
  let bC = null, nS = 0;
  for (let s = X.DECK_END + 2; s < X.DOM.x1 - 2; s += 5) {
    const y = X.railY(s); if (y > -1) continue; nS++;
    const offs = tracksAt(s), at = (L) => L.filter((q) => q.s0 <= s + 1e-6 && q.s1 >= s - 1e-6);
    for (const sg of [-1, 1]) if (!at(W).some((q) => sg * (q.o0 + q.o1) > 0) && !bC) bC = ['s=' + s.toFixed(0), (sg > 0 ? '北' : '南') + 'の擁壁が無い'];
    if (!at(F).some((q) => q.y1 < y && q.o0 < Math.min(...offs) - 1 && q.o1 > Math.max(...offs) + 1) && !bC) bC = ['s=' + s.toFixed(0), '底が無い'];
  }
  ok('掘割の擁壁が線路とホームを囲む', bW === null && W.length > 50, '内面が最外軌道+' + CUT.CLEAR + 'm・ホーム外縁+' + CUT.PLAT + 'm 以上・上端は地表より上', bW ? bW.join(' ') : W.length + '区間');
  ok('掘割の擁壁と底が続く', bC === null && nS > 50, '5m ごとに両側の擁壁と底', bC ? bC.join(' ') : nS + '断面');
  // 渡る床版(道路橋・西端の覆い・橋上駅舎)の下端はき電ちょう架線の上
  const D = X.STRUCT.filter((q) => q.tag === '掘割を渡る床版' || (q.tag === '橋上駅舎' && X.railY((q.s0 + q.s1) / 2) < -1));
  let bD = null;
  for (const q of D) for (const s of [q.s0, q.s1]) { const c = q.y0 - (X.railY(s) + X.RAIL_TOP); if (c < CUT.DECK && !bD) bD = [q.tag, 's=' + s.toFixed(0), c.toFixed(2) + 'm']; }
  ok('掘割を渡る床版はき電ちょう架線の上', bD === null && D.length > 0, 'レール面+' + CUT.DECK + 'm 以上', bD ? bD.join(' ') : D.length + '件');
  // 架線柱:根元は掘割の底(登録簿の底の高さ)・床版の下に立たない
  let bP = null, nP = 0;
  for (const p of X.POLES) {
    if (p.s < X.DECK_END + 1) continue;
    const f = F.find((q) => q.s0 <= p.s + 1e-6 && q.s1 >= p.s - 1e-6); if (!f) continue;
    nP++;
    // 底は西へ下る(区間の東端が上端 y1・西端が下端 y0)ので、柱の位置で補間する
    const fy = f.y1 + (f.y0 - f.y1) * (p.s - f.s0) / Math.max(1e-6, f.s1 - f.s0);
    if (Math.abs(p.y0 - CUT.BASE - fy) > 0.05 && !bP) bP = ['s=' + p.s.toFixed(1), '根元' + (p.y0 - CUT.BASE).toFixed(2) + '≠底' + fy.toFixed(2)];
    for (const q of D) if (p.s > q.s0 - 0.3 && p.s < q.s1 + 0.3 && q.y0 < p.y1 && !bP) bP = ['s=' + p.s.toFixed(1), q.tag + 'の下'];
  }
  ok('掘割の架線柱', bP === null && nP > 10, '根元=掘割の底・床版の下に無い', bP ? bP.join(' ') : nP + '本');
  // 床版の下の支持点は床版から吊る(床版の外は柱・ビーム)。床版の範囲は登録簿の s の範囲
  let bU = null, nU = 0;
  for (const u of X.SUPS) {
    if (u.s < X.DECK_END) continue;
    const under = D.some((q) => u.s > q.s0 && u.s < q.s1), deck = u.mount.indexOf('床版') === 0;
    if (deck) nU++;
    if (under !== deck && !bU) bU = ['s=' + u.s.toFixed(1), u.mount + (under ? '(床版の下)' : '(床版の外)')];
  }
  ok('床版の下の架線は床版から吊る', bU === null && nU > 0, '床版の下=床版から・外=柱/ビーム', bU ? bU.join(' ') : nU + 'か所');
  // 架空地線(柱の頂部どうし)は床版をはさむ柱の間に張らない(床版を突き抜ける)
  let bG = null, nG = 0;
  const segs = []; for (const C of X.VIA_CH) for (let i = 0; i + 5 < C.wl.length; i += 6) segs.push(C.wl.slice(i, i + 6));
  const topOf = (p) => { const f = X.frame(p.s, p.o); return [f.x, p.y1 + 0.06, f.z]; };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.02;
  for (const sg of [-1, 1]) {
    const L = X.POLES.filter((p) => p.sg === sg && p.s > X.DECK_END).sort((a, b) => a.s - b.s);
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i];
      if (!D.some((q) => q.s1 > a.s && q.s0 < b.s && q.y0 < Math.max(a.y1, b.y1))) continue;
      nG++;
      const A = topOf(a), B = topOf(b);
      if (segs.some((g) => (near(g.slice(0, 3), A) && near(g.slice(3), B)) || (near(g.slice(0, 3), B) && near(g.slice(3), A))) && !bG)
        bG = ['s=' + a.s.toFixed(0) + '〜' + b.s.toFixed(0)];
    }
  }
  ok('架空地線は床版の下を通らない', bG === null && nG > 0, '床版をはさむ柱の間に張らない', bG ? bG.join(' ') : nG + 'か所');
}

/* ---- 事業区間の東端(2026-10-11 利用者指示:笹塚駅の東側200mを削除) --------------
   以前の東端は笹塚の中心から480m 東(s=−520)。200m を削って 280m 東。線路・架線・柱・高架の区画は東端より東に無い */
{
  const EAST = 280;                                       // 笹塚の中心から東端まで[m](検証側の値)
  const c0 = X.STA[0].x, e = c0 - X.DOM.x0;
  const tr = (X.TRACKS || []).filter((t) => Math.min(t.x0, t.x1) < X.DOM.x0 - 0.5).length;
  const pl = X.POLE_S.filter((s) => s < X.DOM.x0 - 0.5).length;
  const st = X.STRUCT.filter((q) => q.s1 !== undefined && q.s1 < X.DOM.x0 - 1).length;
  ok('東端=笹塚の中心から' + EAST + 'm 東', Math.abs(e - EAST) < 1 && tr === 0 && pl === 0 && st === 0,
    '±1m・東に線路/柱/構造なし', e.toFixed(1) + 'm・線路' + tr + '・柱' + pl + '・構造' + st);
}

/* ---- 架線柱の間隔(2026-12 利用者指示「基本は50m、カーブや分岐器付近は25mにして。それ以外のもっと狭い間隔は無し」)----
   支持点(POLE_S。柱・ビーム・大屋根と床版の梁)の間隔は 25m か 50m だけ(±0.01m)。検証側で独立に求めた次の所で確かめる:
   ・分岐器(登録簿 TRACKS で線路 B の端が線路 A の上=先端。そこから2本が 2m 離れる所まで)に掛かる柱間は 25m
   ・急な曲線(線形の中心線の向きを 10m の窓で差を取った曲率が半径 1000m 以下)が 25m 以上続く所を含む 50m の柱間は無い
   ・50m の柱間で線路が柱間の弦から 0.18m 以上膨らまない(トロリ線は柱間で直線。集電範囲は別の検査)
   ・25m の柱間は、それを含む 50m(前か後ろ)が分岐器の付近(先端の 15m 手前〜2m 離れる所の 15m 先)・曲線(半径 1500m 以下が前後 40m の内に)・
     線路の膨らみ 0.12m 以上 のどれかに当たる所だけ */
{
  const PS = X.POLE_S, PG = { TOL: 0.01, SEP: 2.0, NEAR: 15, R_REQ: 1000, R_OK: 1500, WIN: 5, BULGE_REQ: 0.18, BULGE_OK: 0.12, ROUND: 40 };
  const head = (s) => { const a = X.frame(s - 0.25, 0), b = X.frame(s + 0.25, 0); return Math.atan2(b.z - a.z, b.x - a.x); };
  const kap = (c) => { let d = head(c + PG.WIN) - head(c - PG.WIN); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d) / (2 * PG.WIN); };
  const bulge = (t, a, b) => { const a2 = Math.max(a, t.x0), b2 = Math.min(b, t.x1); if (b2 - a2 < 8) return 0;
    const A = X.frame(a2, t.zf(a2)), B = X.frame(b2, t.zf(b2)), L = Math.hypot(B.x - A.x, B.z - A.z); let m = 0;
    for (let s = a2 + 0.5; s < b2; s += 0.5) { const P = X.frame(s, t.zf(s)); m = Math.max(m, Math.abs((P.x - A.x) * (B.z - A.z) - (P.z - A.z) * (B.x - A.x)) / L); }
    return m; };
  const maxBulge = (a, b) => X.TRACKS.reduce((m, t) => Math.max(m, bulge(t, a, b)), 0);
  // 分岐器:B の端が A の上(A の内側)。先端から B の内へ、2本が SEP 離れる所まで
  const TO = [];
  for (const B of X.TRACKS) for (const end of [0, 1]) {
    const e = end ? B.x1 : B.x0, f = end ? -1 : 1;
    const A = X.TRACKS.find((q) => q !== B && e > q.x0 + 1 && e < q.x1 - 1 && Math.abs(q.zf(e) - B.zf(e)) < 0.02);
    if (!A) continue;
    let s = e; while (f * (s - e) < 150 && s >= B.x0 && s <= B.x1 && s >= A.x0 && s <= A.x1 && Math.abs(B.zf(s) - A.zf(s)) < PG.SEP) s += f * 0.25;
    TO.push([Math.min(e, s), Math.max(e, s), B.id]);
  }
  const curvy = (a, b) => { for (let c = a; c <= b; c += 0.5) if (kap(c) >= 1 / PG.R_OK) return true; return false; };
  const sharpAll = (a, b) => { for (let c = a; c <= b; c += 0.5) if (kap(c) < 1 / PG.R_REQ) return false; return true; };
  let bad = null, n25 = 0, n50 = 0, nTO = 0, nCv = 0;
  for (let i = 0; i < PS.length - 1; i++) {
    const a = PS[i], b = PS[i + 1], L = b - a, at = 's=' + a.toFixed(1) + '〜' + b.toFixed(1);
    if (Math.abs(L - 25) <= PG.TOL) {
      n25++;
      const why = TO.some((z) => z[1] > a - 25 - PG.NEAR && z[0] < b + 25 + PG.NEAR) ? 'to' : (curvy(a - PG.ROUND, b + PG.ROUND) ? 'cv' :
        (Math.max(maxBulge(a - 25, b), maxBulge(a, b + 25)) >= PG.BULGE_OK ? 'bu' : null));
      if (!why) bad = bad || [at, '25m(分岐器・曲線の付近でない)'];
      else if (why === 'to') nTO++; else if (why === 'cv') nCv++;
    } else if (Math.abs(L - 50) <= PG.TOL) {
      n50++;
      const z = TO.find((q) => q[1] > a && q[0] < b);
      if (z) bad = bad || [at, '50m(分岐器 ' + z[2] + ' ' + z[0].toFixed(1) + '〜' + z[1].toFixed(1) + ')'];
      if (sharpAll(a, a + 25) || sharpAll(a + 12.5, b - 12.5) || sharpAll(a + 25, b)) bad = bad || [at, '50m(半径 ' + PG.R_REQ + 'm 以下の曲線)'];
      const bu = maxBulge(a, b); if (bu >= PG.BULGE_REQ) bad = bad || [at, '50m(線路が弦から ' + bu.toFixed(2) + 'm)'];
    } else bad = bad || [at, '柱間 ' + L.toFixed(2) + 'm'];
  }
  ok('架線柱の間隔(50m・曲線と分岐器の付近は25m)', bad === null && n25 > 0 && n50 > 0 && TO.length > 20,
    '25m か 50m だけ・分岐器は25m・半径' + PG.R_REQ + 'm以下は25m・25m は付近だけ',
    bad ? bad.join(' ') : '50m ' + n50 + '・25m ' + n25 + '(分岐器 ' + nTO + '・曲線 ' + nCv + '・膨らみ ' + (n25 - nTO - nCv) + ')・分岐器 ' + TO.length + '組');
}

/* ---- キロポスト(距離標。2026-12。同月 利用者指示「キロポストを設置して」で小さな板から立てる柱へ)----
   営業キロの 100m ごと・下り線の左(南)。種類と字は検証側で営業キロから決める:1km ごと=km の数字・500m=「1/2」・ほか=百の位の数字。
   柱:1km>500m>100m の順に高い(上端はレール面+0.4m 以上・高欄の上端 2.1m 未満)。立つ所:高架はケーブルトラフの蓋の上・掘割は底の上
   (登録簿 STRUCT の 'ケーブルトラフ'・'掘割の底' の面の高さ±0.02m、柱の足元がその面の幅の内=高欄・擁壁に食い込まない)。
   建築限界の外(線路中心から 1.7m 以上)・架線柱から離す。駅の中も南の高欄の内側が線路なら立てる。南がホームの駅(南のホームの縁が南の端の
   線路より南。検証側で登録簿 PLATS・TRACKS から決める)はホームの範囲の外へ 5m までは柱が無い。柱は営業キロの位置から ±5m までずらしてよい。
   板:±5m の内に柱を置ける所が無い km(南のホームの中ほど)は、そのホームの線路の側の縁の面に板を貼る:営業キロの位置から 0.45m 以内・
   縁の面(登録簿 PLATS の縁)から 0.01m 以内・上下は縁の張出し(ホームの上面から 0.18m。検証側の値)の内・ホームの範囲の内。
   区間の端の 3m を除く 100m ごとの全部に柱か板がちょうど1つ。描いた Mesh '距離標' が柱ごとに 10・板ごとに 2 三角形以上。
   営業キロの s は、駅の営業キロ(京王電鉄の公表。検証側の表)と駅の位置(STA)の区分線形 */
{
  const KM = { STA: [3.6, 4.4, 5.2, 6.1, 7.0, 7.8, 8.4, 9.1, 9.9, 11.5], SHIFT: 5.05, PLAT: 5, POLE: 0.6, VIS: 0.4, H1: 2.1, SEAT: 0.02, TRI: 10,
    PL_SHIFT: 0.45, PL_FACE: 0.01, PLAT_H: 1.10, LIP: 0.18, PL_TRI: 2 };
  const sOf = (km) => { const S = X.STA, K = KM.STA;
    if (km <= K[0]) return S[0].x + (km - K[0]) * 1000;
    for (let i = 0; i < K.length - 1; i++) if (km <= K[i + 1]) return S[i].x + (S[i + 1].x - S[i].x) * (km - K[i]) / (K[i + 1] - K[i]);
    return S[9].x + (km - K[9]) * 1000; };
  const tracksAt = (s) => X.TRACKS.filter((t) => s >= t.x0 && s <= t.x1).map((t) => t.zf(s));
  const southPlatAt = (s) => { const T = tracksAt(s); return T.length ? X.PLATS.find((q) => s >= q.x0 && s <= q.x1 && q.edge(s, -1) < Math.min(...T)) || null : null; };
  const southPlat = X.STA.filter((st) => !!southPlatAt(st.x)).map((st) => X.platRange(st));
  const inPlat = (s) => southPlat.some((r) => s > r[0] - KM.PLAT && s < r[1] + KM.PLAT);
  const inDom = (s) => s >= X.DOM.x0 + 3 && s <= X.DOM.x1 - 3;
  const free = (s) => inDom(s) && !inPlat(s);
  const want = [], post = {};
  for (let k = 30; k <= 120; k++) { const s = sOf(k / 10); if (!inDom(s)) continue; want.push(k);
    let f = false; for (let d = -4.75; d <= 4.751; d += 0.25) f = f || free(s + d); post[k] = f; }
  const kindOf = (k) => (k % 10 === 0 ? 'km' : (k % 10 === 5 ? 'half' : 'm100'));
  const txtOf = (k) => (k % 10 === 0 ? String(k / 10) : (k % 10 === 5 ? '1/2' : String(k % 10)));
  // 立つ面:STRUCT の区間の上端は区間の両端の高い方なので、その区間の中の高さは線路の高さの差で戻す(トラフの蓋は railY、掘割の底は floorY に沿う)
  const seatY = (p) => { let best = null;
    for (const e of X.STRUCT) { if (e.tag !== 'ケーブルトラフ' && e.tag !== '掘割の底') continue;
      if (p.s < e.s0 - 0.01 || p.s > e.s1 + 0.01 || p.oOut < e.o0 - 0.01 || p.oIn > e.o1 + 0.01) continue;
      const h = e.tag === 'ケーブルトラフ' ? X.railY : X.floorY, y = e.y1 - (Math.max(h(e.s0), h(e.s1)) - h(p.s));
      if (best === null || Math.abs(y - p.y0) < Math.abs(best.y - p.y0)) best = { y: y, tag: e.tag }; }
    return best; };
  const P = X.KMPOSTS || [], posts = P.filter((p) => p.on !== 'ホームの縁'), plates = P.filter((p) => p.on === 'ホームの縁');
  let bad = null, minC = 1e9;
  for (const k of want) { const n = P.filter((p) => Math.round(p.km * 10) === k);
    if (n.length !== 1) bad = bad || [(k / 10).toFixed(1) + 'km が ' + n.length + 'つ'];
    else if ((n[0].on === 'ホームの縁') === post[k]) bad = bad || [(k / 10).toFixed(1) + 'km ' + (post[k] ? '柱を置ける所に板' : '柱を置けない所に柱')]; }
  const top = { km: [9, -9], half: [9, -9], m100: [9, -9] }, on = {};
  for (const p of P) {
    const k = Math.round(p.km * 10), s0 = sOf(p.km), at = p.km + 'km s=' + p.s.toFixed(1);
    if (want.indexOf(k) < 0) bad = bad || [at, '区間の外'];
    if (p.kind !== kindOf(k) || p.txt !== txtOf(k)) bad = bad || [at, '種類と字 ' + p.kind + '「' + p.txt + '」≠' + kindOf(k) + '「' + txtOf(k) + '」'];
    if (!(p.oIn < 0 && p.oOut < p.oIn)) bad = bad || [at, '南でない'];
    if (p.on === 'ホームの縁') {                  // 板:南のホームの線路の側の縁の面
      const q = southPlatAt(p.s), yt = q ? q.y + KM.PLAT_H : 0;
      if (Math.abs(p.s - s0) > KM.PL_SHIFT) bad = bad || [at, '営業キロの位置 ' + s0.toFixed(1)];
      if (!q) bad = bad || [at, '南のホームが無い'];
      else { const e = q.edge(p.s, 1);
        if (Math.abs(p.oIn - e) > KM.PL_FACE) bad = bad || [at, '縁の面から ' + (p.oIn - e).toFixed(3) + 'm'];
        if (p.y1 > yt + 0.001 || p.y0 < yt - KM.LIP - 0.001) bad = bad || [at, '上下 ' + (p.y0 - yt).toFixed(2) + '〜' + (p.y1 - yt).toFixed(2) + 'm(縁の張出しの外)'];
        if (p.s - p.w / 2 < q.x0 || p.s + p.w / 2 > q.x1) bad = bad || [at, 'ホームの範囲の外']; }
      on['ホームの縁'] = (on['ホームの縁'] || 0) + 1;
      continue;
    }
    const rt = X.railY(p.s) + X.RAIL_TOP;
    if (Math.abs(p.s - s0) > KM.SHIFT) bad = bad || [at, '営業キロの位置 ' + s0.toFixed(1)];
    if (!free(p.s)) bad = bad || [at, '南がホームの駅の範囲・区間の外'];
    if (X.POLE_S.some((q) => Math.abs(q - p.s) < KM.POLE)) bad = bad || [at, '架線柱に近い'];
    if (p.y1 < rt + KM.VIS || p.y1 > rt + KM.H1) bad = bad || [at, '上端 レール面+' + (p.y1 - rt).toFixed(2) + 'm'];
    const T = top[p.kind] || (top[p.kind] = [9, -9]); T[0] = Math.min(T[0], p.y1 - rt); T[1] = Math.max(T[1], p.y1 - rt);
    const st = seatY(p);
    if (!st || Math.abs(st.y - p.y0) > KM.SEAT) bad = bad || [at, st ? '足元 ' + p.y0.toFixed(2) + '≠' + st.tag + ' ' + st.y.toFixed(2) : '立つ面(トラフ・掘割の底)が無い'];
    else on[st.tag] = (on[st.tag] || 0) + 1;
    for (const t of X.TRACKS) { if (p.s < t.x0 || p.s > t.x1) continue; const c = Math.abs(t.zf(p.s) - p.oIn); minC = Math.min(minC, c);
      if (c < CATREF.POLE_CLEAR) bad = bad || [at, t.id + 'から' + c.toFixed(2) + 'm']; }
  }
  if (!(top.km[0] > top.half[1] && top.half[0] > top.m100[1])) bad = bad || ['高さの順 km ' + top.km[0].toFixed(2) + '・1/2 ' + top.half[1].toFixed(2) + '〜' + top.half[0].toFixed(2) + '・100m ' + top.m100[1].toFixed(2)];
  let tri = 0; X.scene.traverse((o) => { if (o.isMesh && o.name === '距離標' && o.geometry && o.geometry.index) tri += o.geometry.index.count / 3; });
  if (tri < KM.TRI * posts.length + KM.PL_TRI * plates.length) bad = bad || ['描いた三角形 ' + tri + '(柱 ' + posts.length + '本・板 ' + plates.length + '枚)'];
  ok('キロポスト(距離標)', X.KMPOSTS !== null && !bad && P.length === want.length && posts.length > 0,
    '100m ごと ' + want.length + 'か所・南・km/500m/100m の字と高さ・トラフの蓋か掘割の底に立つ・線路中心から≥' + CATREF.POLE_CLEAR + 'm・南のホーム/柱を避ける・置けなければホームの縁に板',
    bad ? bad.join(' ') : P.length + 'か所(km ' + P.filter((p) => p.kind === 'km').length + '・1/2 ' + P.filter((p) => p.kind === 'half').length +
      ')・' + Object.keys(on).map((t) => t + ' ' + on[t]).join('・') + '・柱から最も近い線路まで ' + minC.toFixed(2) + 'm');
}

/* ---- 出力 ---- */
const w = (s, n) => String(s) + ' '.repeat(Math.max(0, n -
  [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0)));
console.log('=== 高架橋の桁幅・架線の検証(全線 ' + REQ.STEP + 'm刻み) ===');
console.log('');
console.log(w('項目', 28) + w('要件', 18) + w('実測', 24) + '判定');
for (const r of rows) console.log(w(r[0], 28) + w(r[1], 18) + w(r[2], 24) + r[3]);
console.log('');
console.log('駅の桁半幅: ' + X.STA.filter((s) => s.x <= X.DECK_END)
  .map((s) => s.n + ' ' + X.deckHalf(s.x).toFixed(1)).join(' / '));
console.log('RESULT: ' + (ng ? 'FAIL(' + ng + '項目NG)' : 'PASS'));
process.exit(ng ? 1 : 0);
