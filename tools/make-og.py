"""產生連結預覽圖 web/og-image-7.jpg（1200×630，奶茶配色，「中央安全區」構圖）。
背景：tools/og-background.jpg（設計 agent 產生的 1731×909 圖：中央留空，左右兩側是裝飾的播放視窗與弧線）。
疊上（全部置中，寬度約 390px（略小於中央方形 630px 的 2/3），這樣電腦版 LINE 只取中央方形縮圖時仍完整）：圖示＋LeaRadio、大標「聽廣播／免安裝」。
用法：pip install resvg-py pillow fonttools brotli  然後  python tools/make-og.py
改圖後要換檔名（OUT 與 index.html 兩處網址），訊息 App 才不會顯示舊圖。"""
import importlib.util, io, tempfile
from pathlib import Path
import resvg_py
from PIL import Image
from fontTools.ttLib import TTFont

OUT = 'web/og-image-7.jpg'
spec = importlib.util.spec_from_file_location('mi', 'tools/make-icons.py'); mi = importlib.util.module_from_spec(spec); spec.loader.exec_module(mi)
ACCENT, FG = '#a15c3e', '#3d352f'
tmp = Path(tempfile.mkdtemp()); f = TTFont('web/fonts/nunito-800-learadio.woff2'); f.flavor = None; f.save(tmp / 'nunito800.ttf')
FONTS = [str(tmp / 'nunito800.ttf'), 'C:/Windows/Fonts/NotoSansTC-VF.ttf']

bg = Image.open('tools/og-background.jpg').convert('RGB')
h = round(bg.width * 630 / 1200); top = (bg.height - h) // 2
bg = bg.crop((0, top, bg.width, top + h)).resize((1200, 630), Image.LANCZOS)

icon = mi.icon_svg('a'); inner = icon[icon.index('>') + 1:icon.rindex('</svg>')]
IS, GAP, TXT = 92, 16, 246                                    # 圖示大小、間距、LeaRadio 字寬（約）
IX = 600 - (IS + GAP + TXT) / 2; IY = 108
layer = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
<defs><clipPath id="r"><rect x="{IX}" y="{IY}" width="{IS}" height="{IS}" rx="21"/></clipPath>
<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#7a4630" flood-opacity="0.26"/></filter></defs>
<g filter="url(#s)"><g clip-path="url(#r)"><svg x="{IX}" y="{IY}" width="{IS}" height="{IS}" viewBox="0 0 1024 1024">{inner}</svg></g></g>
<text x="{IX + IS + GAP}" y="{IY + 68}" font-family="Nunito ExtraLight" font-size="62" fill="{ACCENT}">LeaRadio</text>
<text x="600" y="352" text-anchor="middle" font-family="Noto Sans TC" font-weight="800" font-size="130" fill="{FG}">聽廣播</text>
<text x="600" y="490" text-anchor="middle" font-family="Noto Sans TC" font-weight="800" font-size="130" fill="{ACCENT}">免安裝</text>
</svg>'''
png = bytes(resvg_py.svg_to_bytes(svg_string=layer, width=1200, height=630, font_files=FONTS, skip_system_fonts=True))
out = Image.alpha_composite(bg.convert('RGBA'), Image.open(io.BytesIO(png)).convert('RGBA')).convert('RGB')
out.save(OUT, quality=88, optimize=True, progressive=True); print('done', OUT)
