"""Tinta y trama de historieta para las viñetas: python3 scripts/comic-ink.py <dir con 1..6.png> public/assets/comic"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

src, out = map(Path, sys.argv[1:3])
W, H = 1000, 600
yy, xx = np.mgrid[0:H, 0:W]
a = np.pi / 4
u, v = (xx * np.cos(a) + yy * np.sin(a)) / 8, (yy * np.cos(a) - xx * np.sin(a)) / 8
cell = np.hypot(u - np.round(u), v - np.round(v)) * 2  # 0 en el centro de cada punto de la trama
for f in sorted(src.glob('[1-6].png')):
    im = Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)
    soft = im.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1))
    c = np.asarray(soft, float) / 255
    lum = c @ [0.3, 0.59, 0.11]
    # Planos de color: cuatro tonos, y más saturado.
    tone = (np.floor(lum * 4.6) + 0.55) / 4.6
    c = c * (tone / np.maximum(lum, 0.03))[..., None]
    g = (c @ [0.3, 0.59, 0.11])[..., None]
    c = np.clip(g + (c - g) * 1.25, 0, 1)
    # Trama de puntos en las sombras.
    dark = np.clip((0.62 - lum) / 0.5, 0, 0.8)
    c = c * (1 - 0.32 * np.clip((dark * 1.15 - cell) * 5, 0, 1))[..., None]
    # Tinta en los bordes.
    s = np.asarray(soft.filter(ImageFilter.GaussianBlur(1.4)), float) / 255
    e = sum(np.hypot(*np.gradient(s[..., k])) for k in range(3))
    ink = np.asarray(Image.fromarray((np.clip((e - 0.075) * 14, 0, 1) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7)), float) / 255
    c = c * (1 - ink)[..., None] + np.array([0.09, 0.05, 0.12]) * ink[..., None]
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save(out / f'{f.stem}.jpg', quality=80, optimize=True, progressive=True)
    print(f.stem, (out / f'{f.stem}.jpg').stat().st_size // 1024, 'KB')
