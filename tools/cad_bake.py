#!/usr/bin/env python3
"""3D Builds(CAD)の STEP を、ビューアに入れる軽い網にする(車両の部品だけに使う)。
使い方: python3 -I tools/cad_bake.py OUT.json 名前=FILE.step:弦の外れ[mm]:角[rad][:half] ...
        python3 -I tools/cad_bake.py --embed OUT.json HTML     (HTML の const CAD_MESH={...}; の行を書き換える)
  half = x>=0 の側だけ(左右対称の部品)。STL を間引くと角が 10mm 崩れたので、曲面から粗さを決めて分割し、法線も曲面から取る。
出力: {名前:{n:頂点数, p:base64(Int16×3・0.05mm), m:base64(Int8×3・法線×127), i:base64(Uint16)}}
依存: numpy・cadquery-ocp(pip。1GB ほどになるので、使い捨ての venv に入れる)。"""
import sys, json, base64
if sys.argv[1] == '--embed':
    j = json.load(open(sys.argv[2])); s = open(sys.argv[3], encoding='utf8').read(); L = s.split('\n')
    k = [i for i, x in enumerate(L) if x.startswith('const CAD_MESH=')]; assert len(k) == 1, len(k)
    L[k[0]] = 'const CAD_MESH=' + json.dumps(j, separators=(',', ':')) + ';'
    open(sys.argv[3], 'w', encoding='utf8').write('\n'.join(L)); sys.exit()
import numpy as np
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepLib import BRepLib
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopLoc import TopLoc_Location
from OCP.BRep import BRep_Tool
from OCP.TopoDS import TopoDS

def mesh(f, lin, ang):                            # 面ごとに (点, 法線) の三角形を集める
    r = STEPControl_Reader(); assert int(r.ReadFile(f)) == 1, f; r.TransferRoots(); s = r.OneShape()
    BRepMesh_IncrementalMesh(s, lin, False, ang, False); T = []; e = TopExp_Explorer(s, TopAbs_FACE)
    while e.More():
        F = TopoDS.Face(e.Current()); L = TopLoc_Location(); t = BRep_Tool.Triangulation_s(F, L); e.Next()
        if t is None: continue
        BRepLib.EnsureNormalConsistency_s(F); t.ComputeNormals(); g = L.Transformation(); rev = F.Orientation() == TopAbs_REVERSED
        P = []; N = []
        for i in range(1, t.NbNodes() + 1):
            q = t.Node(i).Transformed(g); d = t.Normal(i).Transformed(g); P.append((q.X(), q.Y(), q.Z())); N.append((d.X(), d.Y(), d.Z()))
        P, N = np.array(P), np.array(N)
        for i in range(1, t.NbTriangles() + 1):
            a, b, c = t.Triangle(i).Get(); k = [a - 1, c - 1, b - 1] if rev else [a - 1, b - 1, c - 1]; v = P[k]; w = np.cross(v[1] - v[0], v[2] - v[0]); l = np.linalg.norm(w)
            if l < .02: continue
            n = N[k].copy(); w /= l
            for j in range(3):
                if n[j] @ w < 0: n[j] = -n[j]
                if n[j] @ w < .3: n[j] = w          # 円錐の先などの決まらない法線
            T.append(np.hstack([v, n]))
    return np.array(T)

def clip(T):
    out = []
    for t in T:
        p = []
        for k in range(3):
            a, b = t[k], t[(k + 1) % 3]
            if a[0] >= 0: p.append(a)
            if (a[0] >= 0) != (b[0] >= 0): u = a[0] / (a[0] - b[0]); p.append(a + (b - a) * u)
        out += [[p[0], p[k], p[k + 1]] for k in range(1, len(p) - 1)]
    return np.array(out)

out = {}
for a in sys.argv[2:]:
    nm, r = a.split('='); q = r.split(':'); T = mesh(q[0], float(q[1]), float(q[2]))
    if 'half' in q[3:]: T = clip(T)
    p = np.concatenate([np.round(T[:, :, :3] * 20), np.round(T[:, :, 3:] / np.linalg.norm(T[:, :, 3:], axis=2, keepdims=True) * 127)], axis=2).astype(np.int64)
    v, i = np.unique(p.reshape(-1, 6), axis=0, return_inverse=True); G = i.reshape(-1, 3)
    X = v[:, :3][G]; G = G[np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]).astype(float), axis=1) > 0]
    assert abs(v[:, :3]).max() < 32768 and len(v) < 65536; b = lambda z, d: base64.b64encode(z.astype(d).tobytes()).decode()
    out[nm] = dict(n=len(v), p=b(v[:, :3], '<i2'), m=b(v[:, 3:], 'i1'), i=b(G, '<u2'))
    print('%-8s 三角形 %5d・頂点 %5d・箱 %s〜%s' % (nm, len(G), len(v), (v[:, :3].min(0) / 20).round(1), (v[:, :3].max(0) / 20).round(1)))
json.dump(out, open(sys.argv[1], 'w')); print('合計 %.1f KB' % (len(json.dumps(out)) / 1024))
