"""App Store screenshots: the app screens in a phone frame with an Albanian caption.
Usage: python3 docs/app-store/make-screenshots.py   (writes docs/app-store/screenshots/<size>/...)"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'play-store', 'screenshots')
F = '/usr/share/fonts/opentype/inter/'
BLUE, DARK = (1, 102, 180), (0, 52, 102)
SIZES = {'6.9-inch_1290x2796': (1290, 2796), '6.5-inch_1242x2688': (1242, 2688)}
SHOTS = [
    ('1-katalogu', 'Katalogu i plotë', 'Produkte sanitare dhe ngrohje,\ngjithmonë me çmimet e fundit'),
    ('2-ofertat', 'Oferta speciale', 'Zbritje dhe çmime promocionale\nnë një vend'),
    ('3-produkti', 'Çdo detaj i produktit', 'Kodi, stoku dhe çmimi\nmenjëherë'),
    ('4-shporta', 'Porositni me lehtësi', 'Shtoni në shportë dhe\ndërgoni porosinë'),
    ('5-porosite', 'Ndiqni porositë', 'Statusi i çdo porosie\nnë kohë reale'),
    ('6-porosia', 'Të gjitha detajet', 'Artikujt, totali dhe\nadresa e dorëzimit'),
    ('7-llogaria', 'Një llogari për gjithçka', 'E njëjta llogari si\nnë eko-store.com'),
]


def background(w, h):
    bg = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(bg)
    for y in range(h):
        k = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(BLUE[i] * (1 - k) + DARK[i] * k) for i in range(3)))
    deco = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    for cx, cy, r, a in [(w * 0.92, h * 0.1, w * 0.38, 22), (w * 0.02, h * 0.88, w * 0.5, 16)]:
        dd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, a))
    bg.paste(deco, (0, 0), deco)
    return bg.convert('RGBA')


def phone(path, width):
    shot = Image.open(path).convert('RGB')
    h = int(shot.height * width / shot.width)
    shot = shot.resize((width, h), Image.LANCZOS)
    bez, rad, pad = width // 36, width // 10, 80
    pw, ph = width + 2 * bez, h + 2 * bez
    out = Image.new('RGBA', (pw + 2 * pad, ph + 2 * pad), (0, 0, 0, 0))
    sh = Image.new('L', out.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([pad, pad + 30, pad + pw, pad + ph + 30], rad + bez, fill=120)
    out.paste((0, 0, 0, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(34)))
    body = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle([0, 0, pw - 1, ph - 1], rad + bez, fill=(18, 22, 30, 255))
    m = Image.new('L', (width, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, width - 1, h - 1], rad, fill=255)
    body.paste(shot, (bez, bez), m)
    out.paste(body, (pad, pad), body)
    return out


for folder, (W, H) in SIZES.items():
    os.makedirs(os.path.join(HERE, 'screenshots', folder), exist_ok=True)
    base = background(W, H)
    tf, sf = ImageFont.truetype(F + 'Inter-Bold.otf', int(W * 0.082)), ImageFont.truetype(F + 'Inter-Medium.otf', int(W * 0.045))
    for name, title, sub in SHOTS:
        im = base.copy()
        d = ImageDraw.Draw(im)
        y = H * 0.055
        w = d.textlength(title, font=tf)
        d.text(((W - w) / 2, y), title, font=tf, fill=(255, 255, 255))
        y += tf.size * 1.4
        for line in sub.split('\n'):
            w = d.textlength(line, font=sf)
            d.text(((W - w) / 2, y), line, font=sf, fill=(214, 232, 248))
            y += sf.size * 1.32
        p = phone(os.path.join(SRC, name + '.png'), int(W * 0.82))
        im.alpha_composite(p, (int((W - p.width) / 2), int(y + H * 0.01)))
        im.convert('RGB').save(os.path.join(HERE, 'screenshots', folder, name + '.png'), optimize=True)
    print('ok', folder)
