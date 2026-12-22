// ⑳ 京王5000系・2000系の描画(塗り分け・円の模様・前面)を画素で。⑮と同じ条件:正射影・一様な白い光・トーンマッピングなし(画素=材質の色)。
//   側面 2400×300・60px/m(画像の右が −x)に先頭車(X)と中間車(X−20)、前面 480×630・150px/m。基準は tools/kn_ref.js と下の表(HTML からは読まない)。
//   使い方: node tools/verify_knrender.js [--html keio_elevated_3d.html] [--out 出力フォルダ](--playwright --three か K8_PW K8_THREE)
const fs = require('fs');
const path = require('path');
const A = process.argv.slice(2);
const opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const HTML = opt('html', 'keio_elevated_3d.html');
const PW = opt('playwright', process.env.K8_PW || '');
const THREEJS = opt('three', process.env.K8_THREE || '');
const OUT = path.resolve(opt('out', path.join(require('os').tmpdir(), 'knrender')));
if (!PW || !THREEJS) { console.log('SKIP: Playwright / three.min.js の場所が渡されていない(--playwright --three か K8_PW K8_THREE)'); process.exit(0); }
const REF = require('./kn_ref');
// 2000系の円の模様 [新宿方を+とする X, Z, 色](measured_2000.md。円の中で窓・扉に掛からない点)
const DISCS = [[3.27, 2.84, 'blue'], [3.35, 2.25, 'light'], [3.22, 2.03, 'cream'], [-3.55, 2.845, 'pink'], [-3.50, 2.25, 'lpink'], [-3.50, 2.03, 'cream'], [-0.16, 1.45, 'purple'], [-0.16, 1.77, 'cream']];
const DISC5 = [[3.33, 1.72, 'blue'], [3.55, 2.60, 'light'], [3.23, 2.60, 'cream'], [-3.55, 2.845, 'pink'], [8.17, 2.99, 'red'], [-8.17, 2.99, 'red']];

fs.mkdirSync(OUT, { recursive: true });
const page_html = path.join(OUT, 'page.html');
{
  let src = fs.readFileSync(HTML, 'utf8');
  src = src.replace(/<script src="https?:\/\/[^"]*three[^"]*"><\/script>/, '<script src="three.min.js"></script>');
  fs.writeFileSync(page_html, src);
  fs.copyFileSync(THREEJS, path.join(OUT, 'three.min.js'));
  // 沿線の建物データ(別ファイル)。HTML の隣にあれば写す(無いと読み込みのエラーが出る)
  for (const nm of ['plateau_bldg.js', 'plateau_land.js', 'plateau_tex.js', 'plateau_dem.js', 'gsi_trees.js']) {   // 沿線の建物・道路(PLATEAU。あれば)
    const pl = path.join(path.dirname(HTML), nm);
    if (fs.existsSync(pl)) fs.copyFileSync(pl, path.join(OUT, nm));
  }
}
function findChromium() {
  if (opt('chromium')) return opt('chromium');
  for (const base of ['/opt/pw-browsers', process.env.PLAYWRIGHT_BROWSERS_PATH].filter(Boolean)) {
    if (!fs.existsSync(base)) continue;
    for (const d of fs.readdirSync(base)) {
      const p = path.join(base, d, 'chrome-linux', 'chrome');
      if (d.startsWith('chromium') && fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

(async () => {
  const { chromium } = require(path.resolve(PW, 'playwright-core'));
  const b = await chromium.launch({ executablePath: findChromium(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 2400, height: 630 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + page_html, { timeout: 180000 });
  await p.waitForFunction('window.K8API!==undefined', { timeout: 180000 });
  const res = await p.evaluate(() => {
    CINE.begin();
    const { makeCar, renderer } = K8API, T = THREE, out = {};
    const sc = new T.Scene(); sc.background = new T.Color(1, 1, 1); sc.add(new T.AmbientLight(0xffffff, 1.0));
    renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = false; renderer.setPixelRatio(1);
    const cv = renderer.domElement, grab = (w, h) => { const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const x = c2.getContext('2d'); x.drawImage(cv, 0, 0); const q = x.getImageData(0, 0, w, h).data; let t = ''; for (let i = 0; i < q.length; i += 8192) t += String.fromCharCode.apply(null, q.subarray(i, i + 8192)); return { url: c2.toDataURL('image/png'), b: btoa(t) }; };   // 画素は base64 で(数の配列で返すと大きすぎてページが落ちた)
    for (const [ser, lead, mid] of [['5000', '5731', '5181'], ['2000', '2701', '2551'], ['7000', '7721', '7121']]) {
      const mk = (o) => { const c = makeCar(Object.assign({ panto: false, motor: true, hachi: -1, series: ser, sign: { kind: '特急', dest: '新宿' }, crowd: 0 }, o)); c.parent.remove(c); sc.add(c); c.visible = false; return c; };
      // 側面1:新宿方の先頭車+中間車(どちらも+x が新宿方)/側面2:中間車だけ逆向き(+x が京王八王子方)
      const L = mk({ cabF: true, num: lead, lights: 'head' }), M = mk({ num: mid }), N = mk({ num: mid, hachi: 1 }); M.position.x = N.position.x = -20;
      const shot = (w, h, cam, v) => { for (const c of v) c.visible = true; renderer.setSize(w, h, false); renderer.render(sc, cam); for (const c of v) c.visible = false; return grab(w, h); };
      let cam = new T.OrthographicCamera(-20, 20, 2.5, -2.5, 0.3, 200); cam.position.set(-9, 2.5, -30); cam.lookAt(-9, 2.5, 0);
      out[ser + 'side'] = shot(2400, 300, cam, [L, M]); out[ser + 'side2'] = shot(2400, 300, cam, [N]);
      cam = new T.OrthographicCamera(-1.6, 1.6, 2.1, -2.1, 0.3, 200); cam.position.set(30, 2.1, 0); cam.lookAt(0, 2.1, 0);
      out[ser + 'front'] = shot(480, 630, cam, [L]);
      if (ser === '7000') {                                        // 京王八王子方の先頭車(スカートの角窓が反対の側)・扉を開けた側面
        const Q = mk({ cabF: true, num: '7771', lights: 'tail', hachi: 1 }); out['7000front2'] = shot(480, 630, cam, [Q]);
        setCarDoors(L, .5, -1); cam = new T.OrthographicCamera(-20, 20, 2.5, -2.5, 0.3, 200); cam.position.set(-9, 2.5, -30); cam.lookAt(-9, 2.5, 0); out['7000open'] = shot(2400, 300, cam, [L]);
      }
    }
    return out;
  });
  await b.close();
  for (const k in res) res[k].d = Buffer.from(res[k].b, 'base64');
  for (const k in res) fs.writeFileSync(path.join(OUT, k + '.png'), Buffer.from(res[k].url.split(',')[1], 'base64'));
  if (errs.length) console.log('ページのエラー:\n  ' + errs.slice(0, 5).join('\n  ').slice(0, 2000));
  const rows = []; let ng = errs.length ? 1 : 0;
  const ok = (name, cond, e, g) => { if (!cond) ng++; rows.push([name, String(e), String(g), cond ? 'OK' : 'NG']); };
  const px = (img, w, i, j) => { const k = 4 * (j * w + i); return [img.d[k], img.d[k + 1], img.d[k + 2]]; };
  const mx = (c) => Math.max(...c), mn = (c) => Math.min(...c), sum = (c) => c[0] + c[1] + c[2];
  const IS = {
    red: (c) => c[0] > 150 && c[1] < 70 && c[2] > 40 && c[2] < 175, steel: (c) => mx(c) - mn(c) < 18 && c[0] > 150 && c[0] < 215,
    blue5: (c) => c[2] > 130 && c[0] < 90 && c[1] < 100, navy: (c) => c[2] > 80 && c[0] < 60 && c[1] < 80, dark: (c) => sum(c) < 260, thru: (c) => sum(c) < 420,
    cream: (c) => c[0] > 215 && c[1] > 195 && c[0] - c[2] > 14 && c[2] > 150, champ: (c) => c[0] > 140 && c[0] < 190 && c[0] - c[2] > 12 && c[0] - c[2] < 60,
    blue: (c) => c[2] > 200 && c[0] < 150 && c[2] - c[0] > 80, light: (c) => c[2] > 220 && c[0] > 120 && c[0] < 200 && c[1] > 190, pink: (c) => c[0] > 210 && c[1] < 150 && c[2] > 120 && c[0] - c[1] > 90,
    lpink: (c) => c[0] > 225 && c[1] > 150 && c[1] < 215 && c[2] > 190 && c[0] - c[1] > 25, purple: (c) => c[2] > 215 && c[1] < 190 && c[0] > 160 && c[2] - c[1] > 40, white: (c) => mn(c) > 200,
  };
  const see = (name, get, list) => { let bad = null; for (const [a, b2, k] of list) { const c = get(a, b2); if (!IS[k](c) && !bad) bad = '(' + a.toFixed(2) + ',' + b2.toFixed(2) + ') ' + k + ' でない ' + c.join(','); } ok(name, !bad, list.length + '点の色', bad || list.length + '点'); };
  const count = (get, r, st, test) => { let n = 0; for (let y = r[0]; y <= r[1]; y += st) for (let z = r[2]; z <= r[3]; z += st) if (test(get(y, z))) n++; return n; };
  for (const ser of ['5000', '2000']) {
    const R = REF[ser], T = (s) => ser + '系 ' + s, Sx = (k) => (x, z) => px(res[ser + k], 2400, Math.round(1200 + (-9 - x) * 60 - .5), Math.round(150 + (2.5 - z) * 60 - .5)), S = Sx('side'), S2 = Sx('side2');
    const F = (y, z) => px(res[ser + 'front'], 480, Math.round((y + 1.6) * 150 - .5), Math.round((4.2 - z) * 150 - .5));
    const zb = (R.BAND[0] + R.BAND[1]) / 2, g = [-4.7, 0, 4.7], wz = (R.WIN[1] + R.WIN[2]) / 2;
    see(T('側面:窓上の京王レッドの帯'), S, [-6, -2, 1, 5, 7, -14, -20, -26].map((x) => [x, zb, 'red']));
    see(T('側面:窓が透け、柱は新宿方へ寄る'), S, g.concat(ser === '5000' ? g.map((x) => x - 20) : [-4.7 - 20, -20]).flatMap((x) => [[x, wz, 'thru'], [x - .6, wz, 'thru'], [x + .6, wz, 'thru'], [x + R.PIL, wz, 'white']]));
    see(T('側面:扉の窓・車端の窓'), S, R.DOORX.flatMap((d) => [[d - .34, 2.4, 'thru'], [d + .34, 2.4, 'thru']]).concat([[-8.96, 2.4, 'thru']]));
    if (ser === '5000') {
      see(T('側面:青い帯は扉も通る'), S, [-7.05 + .3, -4.7, -2.0, 0, 2.7, 4.7, 8.3, 9.3, -20, -22.05].map((x) => [x, (R.BLUE[0] + R.BLUE[1]) / 2, 'blue5']).concat([[0, 1.5, 'steel'], [4.7, 1.5, 'steel']]));
      see(T('側面:帯が乗務員扉へ斜めに下りる'), S, R.SWEEP.flatMap(([x, z]) => [[x, z + .05, 'red'], [x, z - .06, x < 9 ? 'steel' : 'champ']]));
      see(T('側面:中間車の帯は端まで一定'), S, [[-11, zb, 'red'], [-11, 3.05, 'steel'], [-28.5, zb, 'red']]);
      see(T('前面:黒いマスクと金属色の塗り分け'), F, [[0, R.MASK_BOTTOM + .04, 'dark'], [0, R.MASK_BOTTOM - .04, 'champ'], [-.8, 1.20, 'champ'], [.8, 1.20, 'champ'], [0, 3.5, 'dark'], [-1.36, 2.1, 'red'], [1.36, 2.1, 'red']]);
      see(T('前面:スカートは桃色'), F, [[-.85, .6, 'red'], [.85, .6, 'red'], [0, .28, 'red'], [0, .55, 'dark']]);
    } else {
      see(T('側面:足元の紺の帯は扉に無い'), S, g.map((x) => [x, 1.176, 'navy']).concat(R.DOORX.map((d) => [d + .3, 1.176, 'steel'])));
      see(T('側面:円の模様(新宿方=運転台側)'), S, DISCS);
      see(T('側面:5号車の円の模様と大型窓'), S, DISC5.map(([x, z, k]) => [x - 20, z, k]).concat([[R.BIG.X - 20 + .24, wz, 'dark'], [R.BIG.X - 20, 1.72, 'dark'], [R.BIG.X - 20 + .85, 2.4, 'dark']]));
      see(T('側面:向きが逆の車両は模様も逆'), S2, DISC5.map(([x, z, k]) => [-x - 20, z, k]).concat([[-R.BIG.X - 20 - .24, wz, 'dark'], [-R.BIG.X - 20, 1.72, 'dark'], [4.7 - 20 - R.PIL, wz, 'white']]));
      const mid = (a) => (a[0] + a[1]) / 2, rz = mid(R.RING.ZB), ry = mid(R.RING.Y), zc = R.RING.ZC;
      see(T('前面:桃色の輪・内は黒・外はアイボリー'), F, [[0, rz, 'red'], [0, R.RING.ZB[1] + .03, 'dark'], [0, R.RING.ZB[0] - .03, 'cream'], [-ry, zc, 'red'], [ry, zc, 'red'], [-1.24, zc, 'dark'], [1.24, zc, 'dark'], [-1.3, 1.15, 'cream'], [1.3, 1.15, 'cream'], [-1.2, 3.35, 'cream']]);
      see(T('前面:スカートはアイボリー'), F, [[-1.0, .5, 'cream'], [1.0, .5, 'cream'], [0, .33, 'cream'], [0, .55, 'dark']]);
    }
    const hl = [-1, 1].map((s) => F(s * R.HL[0], R.HL[1])), ps = [-1, 1].map((s) => F(s * R.PASS[0], R.PASS[1]));
    ok(T('前面:前照灯・識別灯が点く'), hl.concat(ps).every((c) => mn(c) > 225), '4点とも白', hl.concat(ps).map((c) => c.join(',')).join(' '));
    const L = R.LED, kd = count(F, [L[0] + .02, L[0] + .30, L[2] + .02, L[3] - .02], 1 / 150, IS.red), kw = count(F, [L[0] + .02, L[0] + .33, L[2] + .02, L[3] - .02], 1 / 150, IS.white), dw = count(F, [0.02, L[1] - .01, L[2] + .02, L[3] - .02], 1 / 150, IS.white), dk = count(F, [0.02, L[1] - .01, L[2] + .02, L[3] - .02], 1 / 150, (c) => sum(c) < 90);
    ok(T('前面:種別は桃色の地に白・行先は黒地に白'), kd > 300 && kw > 60 && dw > 150 && dk > dw, '桃色>300・白>60・行先の白>150<黒', [kd, kw, dw, dk].join('/'));
    const N = R.NUM, nw = count(F, N, 1 / 150, (c) => mn(c) > 170), nr = count(F, [-N[1], -N[0], N[2], N[3]], 1 / 150, (c) => mn(c) > 170 && ser === '5000');
    ok(T('前面:車号は正面から見て左'), nw > 60 && nr < 10, '左に白>60画素', nw + ' / 右 ' + nr);
    let ln = 0; for (let z = R.FDOOR[2] + .03; z < 1.27; z += 1 / 150) { let m = 999; for (let k = -2; k <= 2; k++) m = Math.min(m, sum(px(res[ser + 'front'], 480, Math.round((R.FDOOR[1] + 1.6) * 150) + k, Math.round((4.2 - z) * 150)))); if (m < 260) ln++; }
    ok(T('前面:非常扉の線(左に寄った扉)'), ln >= 14, '戸の右の縁に縦の線', ln + '画素');
    const w = [0, 1].map((k) => { for (let i = k ? 479 : 0; i >= 0 && i < 480; i += k ? -1 : 1) if (mn(px(res[ser + 'front'], 480, i, Math.round((4.2 - 1.5) * 150))) < 250) return (i + (k ? 1 : 0)) / 150 - 1.6; return 9; });
    ok(T('前面:車体の幅'), Math.abs(w[1] - w[0] - 2 * R.HWB) <= 4.1 / 150, 2 * R.HWB + '±4画素(雨どい・手すりで広がらない)', (w[1] - w[0]).toFixed(3));
  }
  require('./verify_k7px')(res, REF['7000'], ok, px);
  console.log('=== 京王5000系・2000系・7000系の描画 ⇄ 写真の実測 ===');
  for (const r of rows) console.log(r[3] + '  ' + r[0] + ' | 基準 ' + r[1] + ' | ' + r[2]);
  console.log(ng ? 'RESULT: FAIL(' + ng + '項目NG)' : 'RESULT: PASS(' + rows.length + '項目)'); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
