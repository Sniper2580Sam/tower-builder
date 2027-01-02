"""Puts pictures together in rows, with a name above and a label on each: label.py out.jpg "1. Name" 0=a.ppm=Shut 0=b.ppm=Open"""
import sys
from PIL import Image, ImageDraw, ImageFont

out, title, *parts = sys.argv[1:]
rows = {}
for part in parts:
    row, path, label = part.split('=', 2)
    rows.setdefault(row, []).append((Image.open(path), label))
gap = 8
whole = max(sum(p.width for p, _ in row) + gap * (len(row) - 1) for row in rows.values())
scale = whole / 1500
font = lambda size: ImageFont.truetype('DejaVuSerif-Bold.ttf', max(10, round(size * scale)))
head, bar = round(88 * scale), round(58 * scale)
sheet = Image.new('RGB', (whole, head + sum(bar + row[0][0].height for row in rows.values())), '#2b221c')
draw = ImageDraw.Draw(sheet)
draw.text((20 * scale, head / 2), title, '#ffe9c4', font(50), anchor='lm')
y = head
for row in rows.values():
    x = 0
    for picture, label in row:
        draw.rectangle((x, y, x + picture.width - 1, y + bar - 1), fill='#40332a')
        draw.text((x + 18 * scale, y + bar / 2), label, '#f2ece2', font(32), anchor='lm')
        sheet.paste(picture, (x, y + bar))
        x += picture.width + gap
    y += bar + row[0][0].height
sheet.save(out, quality=82, optimize=True, progressive=True)
