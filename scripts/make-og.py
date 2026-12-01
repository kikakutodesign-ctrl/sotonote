# 共通の OGP 画像（文字だけ）を作る。ロゴが決まったら差し替える。
import sys
from PIL import Image, ImageDraw, ImageFont
W, H = 1200, 630
img = Image.new('RGB', (W, H), '#f7f5ef')
d = ImageDraw.Draw(img)
font_path = sys.argv[1]
big = ImageFont.truetype(font_path, 150, index=int(sys.argv[2]) if len(sys.argv) > 2 else 0)
small = ImageFont.truetype(font_path, 44, index=int(sys.argv[2]) if len(sys.argv) > 2 else 0)
d.rectangle([0, 0, 24, H], fill='#1f5f5b')
d.text((110, 190), 'ソトノテ', font=big, fill='#1c1f23')
d.text((114, 400), '海外のものづくり事例を、', font=small, fill='#1f5f5b')
d.text((114, 462), '日本の町工場・産地の言葉で', font=small, fill='#1f5f5b')
img.save(sys.argv[3] if len(sys.argv) > 3 else 'public/og.png', optimize=True)
