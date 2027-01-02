"""Puts the pictures together for a phone: one for each role of each clan, one sheet for each clan, every outline, and how raids grow.
   sheets.py plan.json folder"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

plan = json.load(open(sys.argv[1]))
here = sys.argv[2]
built = os.path.join(here, '../../public/built/2.30')
os.makedirs(built, exist_ok=True)
DARK, BAR, PALE, WARM = '#2b221c', '#40332a', '#f2ece2', '#ffe9c4'
BANNER = {'hill': '#ec8a72', 'sea': '#e0a52c', 'forest': '#7fae45'}
STEPS = ['Regular', 'Veteran', 'Champion']
GAP = 8
serif = lambda size: ImageFont.truetype('DejaVuSerif-Bold.ttf', size)

def fit(draw, words, size, room):
    while draw.textlength(words, serif(size)) > room: size -= 1
    return serif(size)

def save(picture, *path):
    picture.save(os.path.join(*path), quality=84, optimize=True, progressive=True)
    print(path[-1], picture.size, os.path.getsize(os.path.join(*path)) // 1024, 'KB')

def row_picture(clan, row):
    shots = [Image.open(c['colour']) for c in row['cells']]
    wide, high = shots[0].size
    label = 116
    sheet = Image.new('RGB', (wide * 3 + GAP * 2, high + label), DARK)
    draw = ImageDraw.Draw(sheet)
    for i, (cell, shot) in enumerate(zip(row['cells'], shots)):
        x = i * (wide + GAP)
        draw.rectangle((x, 0, x + wide - 1, label - 1), fill=BAR)
        draw.text((x + 18, 32), f"{cell['number']}. {STEPS[i]}", BANNER[clan], serif(36), anchor='lm')
        draw.text((x + 18, 82), cell['name'], PALE, fit(draw, cell['name'], 42, wide - 30), anchor='lm')
        sheet.paste(shot, (x, label))
    return sheet

for k, clan in enumerate(plan['clans']):
    parts = []
    for row in clan['rows']:
        picture = row_picture(clan['clan'], row)
        save(picture, here, f"{clan['clan']}-{row['role'].lower()}.jpg")
        parts.append((row['role'], picture))
    wide = parts[0][1].width
    head, bar = 110, 74
    sheet = Image.new('RGB', (wide, head + sum(bar + p.height for _, p in parts)), DARK)
    draw = ImageDraw.Draw(sheet)
    draw.rectangle((0, 0, 16, head - 1), fill=BANNER[clan['clan']])
    draw.text((38, head / 2), clan['name'], WARM, serif(62), anchor='lm')
    y = head
    for role, picture in parts:
        draw.text((18, y + bar / 2), role, WARM, serif(44), anchor='lm')
        sheet.paste(picture, (0, y + bar))
        y += bar + picture.height
    save(sheet, built, f"{k + 1}-{clan['clan']}-clan.jpg")

# Every outline at one scale, as they'd look against the sky before you can see any colour.
cell, tall = 145, 190
sheet = Image.new('RGB', (cell * 9, (tall + 46) * 3), '#c9dcea')
draw = ImageDraw.Draw(sheet)
for j, clan in enumerate(plan['clans']):
    for i, c in enumerate(c for row in clan['rows'] for c in row['cells']):
        mask = Image.open(c['outline']).convert('L').point(lambda v: 255 if v < 40 else 0)
        # The shape in its middle, standing on the line.
        box = mask.getbbox()
        shape = mask.crop(box).resize((max(1, round((box[2] - box[0]) * 0.4)), max(1, round((box[3] - box[1]) * 0.4))), Image.LANCZOS)
        x, y = i * cell + (cell - shape.width) // 2, j * (tall + 46) + tall - shape.height
        sheet.paste('#1d1a22', (x, y), shape)
        draw.text((i * cell + cell / 2, j * (tall + 46) + tall + 22), str(c['number']), '#4a3a2e', serif(28), anchor='mm')
save(sheet, here, 'outlines.jpg')

# How raids grow. Each wave is regulars, veterans and champions.
LEVELS = [[(4, 0, 0), (5, 0, 0), (6, 0, 0)], [(4, 0, 0), (5, 1, 0), (6, 1, 0)], [(4, 1, 0), (4, 2, 0), (6, 2, 0)], [(4, 1, 0), (4, 3, 0), (5, 3, 1)], [(4, 2, 0), (4, 3, 1), (5, 4, 1)], [(4, 2, 0), (4, 4, 1), (5, 5, 2)]]
COLOURS = ['#b9aa96', '#f0a03c', '#e2574a']
wide, head, mark, step = 1306, 236, 60, 78
def draw_mark(draw, kind, x, y, r):
    if kind == 0: draw.ellipse((x - r * 0.72, y - r * 0.72, x + r * 0.72, y + r * 0.72), fill=COLOURS[0])
    elif kind == 1: draw.polygon([(x, y - r), (x + r, y), (x, y + r), (x - r, y)], fill=COLOURS[1])
    else:
        import math
        draw.polygon([(x + math.sin(i * math.pi / 5) * r * (1.12 if i % 2 == 0 else 0.5), y - math.cos(i * math.pi / 5) * r * (1.12 if i % 2 == 0 else 0.5)) for i in range(10)], fill=COLOURS[2])
heights = [max(-(-sum(w) // 4) for w in level) * step + 40 for level in LEVELS]
sheet = Image.new('RGB', (wide * 2, (head + sum(heights)) * 2), DARK)
draw = ImageDraw.Draw(sheet)
big = lambda size: serif(size * 2)
draw.text((36, 92), 'How raids grow', WARM, big(50), anchor='lm')
x = 60
for kind, name in enumerate(['Regular', 'Veteran', 'Champion']):
    draw_mark(draw, kind, x, 264, 42)
    draw.text((x + 62, 264), name, PALE, big(34), anchor='lm')
    x += 62 + draw.textlength(name, big(34)) + 110
for w in range(3): draw.text(((262 + w * 352 - 30) * 2, 404), f'Wave {w + 1}', PALE, big(30), anchor='lm')
y = head
for n, (level, high) in enumerate(zip(LEVELS, heights)):
    draw.rectangle((0, y * 2, wide * 2, (y + high - 6) * 2), fill=BAR)
    draw.text((36, (y + high / 2 - 24) * 2), 'Today' if n == 0 else f'Level {n}', WARM, big(36), anchor='lm')
    draw.text((36, (y + high / 2 + 22) * 2), f'{sum(map(sum, level))} in all', PALE, big(28), anchor='lm')
    for w, wave in enumerate(level):
        marks = [kind for kind in (2, 1, 0) for _ in range(wave[kind])]
        lines = -(-len(marks) // 4)
        for i, kind in enumerate(marks):
            draw_mark(draw, kind, (262 + w * 352 + (i % 4) * step) * 2, (y + high / 2 - 3 + (i // 4 - (lines - 1) / 2) * step) * 2, mark * 0.92)
    y += high
sheet = sheet.resize((wide, sheet.height // 2), Image.LANCZOS)
save(sheet, here, 'raids.jpg')
save(sheet, built, '4-how-raids-grow.jpg')
