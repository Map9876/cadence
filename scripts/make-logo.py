#!/usr/bin/env python3
"""把开放授权的 Twemoji 耳机插图（CC-BY 4.0）重绘为分层单色 SVG。

流程：放大原图 → 颜色量化 → 逐色轮廓提取 → 多边形近似 → 分层 <path fill>。
每个封闭区域内部单一颜色，叠层后保持原插图的配色与形状。
输入: docs/assets/twemoji-headphone.png (72x72, Twitter Twemoji, CC-BY 4.0)
输出: site/logo.svg, site/favicon.svg, site/brand-mark.svg
"""
import os
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'docs', 'assets')
SITE = os.path.join(ROOT, 'site')
os.makedirs(SITE, exist_ok=True)

src = Image.open(os.path.join(ASSETS, 'twemoji-headphone.png')).convert('RGBA')
S = 8
rgb = np.array(src.resize((src.width * S, src.height * S), Image.Resampling.LANCZOS))
h, w = rgb.shape[:2]

# 非透明像素的颜色 -> KMeans 量化到 K 色（按像素占比过滤小杂色）
alpha = rgb[:, :, 3]
pix = rgb[:, :, :3][alpha > 200].astype(np.float32)
K = 6
criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.4)
_, labels, centers = cv2.kmeans(pix, K, None, criteria, 10, cv2.KMEANS_PP_CENTERS)
counts = np.bincount(labels.ravel(), minlength=K)
order = np.argsort(-counts)
centers = centers[order].astype(int)
counts = counts[order]

def hexof(c):
    return '#%02x%02x%02x' % tuple(int(x) for x in c)

# 生成每一层的 path（按面积从大到小叠放：先背景后细节）
layers = []
for idx in range(K):
    color = centers[idx]
    dist = np.linalg.norm(rgb[:, :, :3].astype(np.int16) - color.astype(np.int16), axis=2)
    mask = ((dist < 42) & (alpha > 180)).astype(np.uint8) * 255
    if mask.sum() == 0:
        continue
    # 高斯模糊 + 阈值把像素阶梯抹平，再做轮廓近似，得到平滑的矢量边缘
    mask = cv2.GaussianBlur(mask, (9, 9), 0)
    mask = (mask > 110).astype(np.uint8) * 255
    kernel = np.ones((5, 5), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=1)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    parts = []
    for c in contours:
        if cv2.contourArea(c) < 60:
            continue
        eps = 6.5
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(approx) < 3:
            continue
        d = 'M' + ' L'.join(f'{int(x)} {int(y)}' for x, y in approx) + ' Z'
        parts.append(d)
    if parts:
        layers.append((hexof(color), ' '.join(parts)))

def svg(viewbox, layers, title):
    body = '\n'.join(f'  <path fill="{c}" d="{d}"/>' for c, d in layers)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {viewbox} {viewbox}" '
            f'role="img" aria-label="{title}">\n{body}\n</svg>\n')

# 72*8 = 576 坐标系
logo = svg(w, layers, 'Cadence headphone logo')
with open(os.path.join(SITE, 'logo.svg'), 'w') as f:
    f.write(logo)
with open(os.path.join(SITE, 'brand-mark.svg'), 'w') as f:
    f.write(logo)

# favicon 用 72 坐标系：把 path 坐标 /8 输出（保留同样形状）
small_layers = []
for color, d in layers:
    import re
    nums = [int(n) for n in re.findall(r'-?\d+', d)]
    coords = list(zip(nums[0::2], nums[1::2]))
    nd = 'M' + ' L'.join(f'{x/8:.1f} {y/8:.1f}' for x, y in coords) + ' Z'
    small_layers.append((color, nd))
with open(os.path.join(SITE, 'favicon.svg'), 'w') as f:
    f.write(svg(72, small_layers, 'Cadence favicon'))

print('colors:', [(hexof(c), int(n)) for c, n in zip(centers, counts)])
print('layers:', len(layers), 'paths:', sum(len(d.split(' Z')) for _, d in layers))
print('written:', [os.path.join(SITE, x) for x in ('logo.svg', 'brand-mark.svg', 'favicon.svg')])
