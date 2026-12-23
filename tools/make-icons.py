"""產生 LeaRadio 四套配色的圖示（SVG 與 PNG）。
用法（在專案根目錄）：  pip install resvg-py pillow  然後  python tools/make-icons.py
來源是 web/icons/logo-mark.svg（白色向量標誌）。每套配色的基準色必須與 web/styles.css 該配色的淺色 --accent 完全相同。
輸出：web/icons/logo-{a,b,c,d}.svg、icon-{p}-{180,192,512}.png、icon-{p}-maskable-512.png；
      icon-180/192/512.png 與 icon-maskable-512.png 是預設配色 a 的副本（manifest 與 Service Worker 使用）。"""
import io, re, shutil
from pathlib import Path
import resvg_py
from PIL import Image

ICONS = Path('web/icons')
BASE = {'a': '#a15c3e', 'b': '#417584', 'c': '#427b5d', 'd': '#7265ac'}   # = styles.css 各配色淺色 --accent
CX, CY, RMAX = 629.5, 620.5, 690.0        # 標誌（1254×1254 座標）的包圍框中心與最遠半徑
GRADIENT = True                            # 底色：以基準色為中點的細微漸層（左上較亮、右下較深）
LIGHT, DARK = 0.10, 0.14                   # 兩端與白／黑的混合比例

def mix(h, other, t):
    c = [int(h[i:i + 2], 16) for i in (1, 3, 5)]; o = [255, 255, 255] if other == 'w' else [0, 0, 0]
    return '#%02x%02x%02x' % tuple(round(a + (b - a) * t) for a, b in zip(c, o))

def mark_inner():
    s = (ICONS / 'logo-mark.svg').read_text(encoding='utf-8')
    return re.search(r'</title>(.*)</svg>', s, re.S).group(1)

def icon_svg(p, maskable=False, gradient=GRADIENT):
    base = BASE[p]; sc = (0.38 * 1024 / RMAX) if maskable else (0.74 * 1024 / 1020)
    bg = ('<linearGradient id="g" x1="0.12" y1="0" x2="0.88" y2="1"><stop offset="0" stop-color="%s"/><stop offset="0.55" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
          % (mix(base, 'w', LIGHT), base, mix(base, 'k', DARK)) if gradient else '')
    fill = 'url(#g)' if gradient else base
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs>%s</defs>'
            '<rect width="1024" height="1024" fill="%s"/><g transform="translate(512 512) scale(%.4f) translate(%.1f %.1f)">%s</g></svg>'
            % (bg, fill, sc, -CX, -CY, mark_inner()))

def png(svg, size):
    data = bytes(resvg_py.svg_to_bytes(svg_string=svg, width=size, height=size))
    return Image.open(io.BytesIO(data)).convert('RGB')

if __name__ == '__main__':
    for p in BASE:
        (ICONS / f'logo-{p}.svg').write_text(icon_svg(p), encoding='utf-8')
        for n in (180, 192, 512): png(icon_svg(p), n).save(ICONS / f'icon-{p}-{n}.png', optimize=True)
        png(icon_svg(p, True), 512).save(ICONS / f'icon-{p}-maskable-512.png', optimize=True)
    for n in (180, 192, 512): shutil.copy(ICONS / f'icon-a-{n}.png', ICONS / f'icon-{n}.png')
    shutil.copy(ICONS / 'icon-a-maskable-512.png', ICONS / 'icon-maskable-512.png')
    print('done')
