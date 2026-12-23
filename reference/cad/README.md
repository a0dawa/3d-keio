# CAD(claude.ai の 3D Builds)で作った部品

2026-12 利用者指示「Claude 3D Builds を使って更なる精緻化は可能か」の試作。機械の部品は、箱と円柱を積むより CAD の方が
丸み・穴・ボルト・くり抜きをそのまま書けて、部品どうしの食い込みも数で見つかる。

| フォルダ | 部品 | ビューアの使い所 |
|---|---|---|
| `keio8000_bogie/` | 京王8000系の軸ばり式台車(側ばり・軸箱と軸ばり・横向きの円筒・空気ばね・横ばり・輪軸) | `CAD_MESH`・`K8GEO.cad`。カメラから 26m(`CAD_NEAR`)の内の車両だけ |

`*.part.txt`・`main.asm.txt` は 3D Builds の部品と組立の元ファイル(寸法 mm・z=レール面から上・x=線路方向)。寸法は
`reference/keio8000_v4/ref/keio8000_measured_v4.md` の「外板の横の筋と台車」(写真の実測)から。写真で測れない所
(側ばりの厚み・ボルトの寸法・軸ばりの断面・横ばり・空気ばねの内側)は**推定**。実物を作るための図面ではない。

## 分かったこと
- 組み立ての食い込みの検査で、目では気づかない3か所(軸ばりが側ばりに 71mm・円筒が 9.9mm・空気ばねが 3.9mm)が見つかり直した
- STL を間引いて軽くすると角が最大 10mm 崩れた。**STEP(曲面)から粗さを決めて分割し直す**(法線も曲面から取る)
- 向くのは繰り返し使う機械の部品(台車・連結器・パンタグラフ・ブレーキ・冷房装置)。線路に沿って曲がる物・街・駅は、
  営業距離で形が決まる今の作り方のままがよい
- 重さの代わりに近さで絞る:部品4つで HTML +88KB、1両 4.4万三角形(遠い車両は今までの形)

## 作り直し方
1. 3D Builds で元ファイルを直し、食い込みが無いことを見て、部品ごとに STEP を書き出す
2. `pip install numpy cadquery-ocp`(約1GB。使い捨ての venv に)
3. `python -I tools/cad_bake.py out.json frame=side_frame.step:3:1.1:half box=axle_box.step:3:1.1 damper=damper.step:3:1.1 bag=air_spring.step:3:1.1:half`
   (弦の外れ 3mm・角 1.1rad。half=対称の部品の片側だけ)
4. `python3 -I tools/cad_bake.py --embed out.json keio_elevated_3d.html`
5. `node tools/verify_car.js keio_elevated_3d.html`(「CAD の台車」)から全部の検証へ
