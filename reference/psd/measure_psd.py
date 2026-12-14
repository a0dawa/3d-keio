#!/usr/bin/env python3
"""ホームドアの開口の幅を、写真の戸袋の角の位置から1次元の射影で求める(reference/psd/README.md)。

写真(京王電鉄のニュースリリース 2023-10-20 の《ホームドア設置イメージ(京王線笹塚駅4番線)》。655×491)は同梱しない。
ここには写真から読んだ画素の座標だけを書く。読み方は README.md の 2〜3。

列(ホームドアの前面=ホームの側の面)は線路に平行な1つの鉛直の平面にあるので、その平面の上の水平な線の点は、
写真の上で消失点を通る1本の線に並ぶ。線の上の点の位置 t[m](列に沿う)と画素の x は1次元の射影
    x = (a·t + b) / (c·t + 1)
で結ばれる(未知数 a, b, c)。開口が扉の間隔 S で繰り返し、開口の幅が W なら、戸袋の角は
    t = 0, S1−W, S1, S1+S2−W, S1+S2, S1+S2+S3−W …
にある(t=0 は近い戸袋の右の角=写真の右の開口の左の縁)。W を 1mm ごとに動かし、a, b, c を最小2乗で当てて
残差の最も小さい W を探す。扉の間隔は 8000・9000系(20m・4扉)の扉の中心 ±2.35・±7.05m から、
同じ車両の中で 4.7m、車両をまたいで 5.9m。

使い方:python3 -I reference/psd/measure_psd.py(numpy だけを使う)
"""
import numpy as np

# 消失点を通る線(画素):V=(-54, 195.5) と (300, 200) を通る線。この線の上で読んだ戸袋の前面の角の x[px]
#   A=戸袋の端面(開口の側の小口)が見えているとして、前面の角は端面の手前の縁
#   B=端面を前面の一部とみなした読み(角が端面の外の縁)
CORNERS = {
    'A 端面あり(6点)': [590.0, 297.5, 159.5, 110.0, 76.5, 53.5],
    'B 端面なし(6点)': [596.0, 297.5, 168.0, 110.0, 85.0, 53.5],
    'A 端面あり(近い4点)': [590.0, 297.5, 159.5, 110.0],
    'B 端面なし(近い4点)': [596.0, 297.5, 168.0, 110.0],
}
# 扉の間隔の並び(手前から奥へ)。4扉の車両は 4.7m が3つ続いて 5.9m。写真の近い戸袋の板は「9号車 3番ドア」。
# 6点は S1〜S3、近い4点は S1・S2 だけを使う(t の最大が S1+S2−W。4点に未知数4つなので残差は 0)
PATTERNS = {6: ((4.7, 4.7, 5.9), (4.7, 5.9, 4.7), (5.9, 4.7, 4.7), (4.7, 4.7, 4.7)),
            4: ((4.7, 4.7), (4.7, 5.9), (5.9, 4.7))}


def proj_fit(t, xs):
    """x=(a t + b)/(c t + 1) を最小2乗で当てる(x(c t + 1) = a t + b の線形の形)。残差[px]と (a,b,c)"""
    A = np.stack([t, np.ones_like(t), -t * xs], 1)
    p, *_ = np.linalg.lstsq(A, xs, rcond=None)
    a, b, c = p
    return (a * t + b) / (c * t + 1) - xs, p


def corners_t(S, W, n):
    t = [0.0]
    acc = 0.0
    for s in S:
        t.append(acc + s - W)
        acc += s
        t.append(acc)
    return np.array(t[:n])


def best_w(xs, S):
    best = (1e9, None, None)
    for W in np.arange(1.0, 4.0, 0.001):
        r, _ = proj_fit(corners_t(S, W, len(xs)), xs)
        e = float(np.sqrt(np.mean(r ** 2)))
        if e < best[0]:
            best = (e, float(W), r)
    return best


def main():
    print('読み                    扉の間隔の並び      開口の幅 W   残差(RMS)  点ごとの残差[px]')
    for name, xs in CORNERS.items():
        xs = np.array(xs)
        for S in PATTERNS[len(xs)]:
            e, W, r = best_w(xs, S)
            print('%-20s  %-18s  %.3f m    %.2f px    %s' % (name, S, W, e, np.round(r, 1)))


if __name__ == '__main__':
    main()
