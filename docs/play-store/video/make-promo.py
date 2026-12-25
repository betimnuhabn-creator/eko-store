"""EKO Store promo video: app screenshots in a phone frame with Albanian captions.
Usage: python3 promo.py <play-store-dir> <out.mp4> <vertical|landscape>"""
import subprocess, sys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, OUT, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
W, H = (1080, 1920) if MODE == 'vertical' else (1920, 1080)
FPS = 30
BLUE, DARK, RED = (1, 102, 180), (0, 52, 102), (220, 38, 38)
F = '/usr/share/fonts/opentype/inter/'
font = lambda w, s: ImageFont.truetype(F + f'Inter-{w}.otf', s)

SCENES = [
    ('1-katalogu', 'Katalogu i plotë', 'Produkte sanitare dhe ngrohje,\ngjithmonë me çmimet e fundit'),
    ('2-ofertat', 'Oferta speciale', 'Zbritje dhe çmime promocionale\nnë një vend'),
    ('3-produkti', 'Çdo detaj i produktit', 'Kodi, stoku dhe çmimi\nmenjëherë'),
    ('4-shporta', 'Porositni me lehtësi', 'Shtoni në shportë dhe\ndërgoni porosinë'),
    ('5-porosite', 'Ndiqni porositë', 'Statusi i çdo porosie\nnë kohë reale'),
    ('6-porosia', 'Të gjitha detajet', 'Artikujt, totali dhe\nadresa e dorëzimit'),
    ('7-llogaria', 'Një llogari për gjithçka', 'E njëjta llogari si\nnë eko-store.com'),
]
INTRO, SCENE, OUTRO, FADE = 3.0, 3.4, 4.5, 0.45


def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def background():
    bg = Image.new('RGB', (W, H), BLUE)
    px = ImageDraw.Draw(bg)
    for y in range(H):  # vertical gradient blue → dark blue
        k = y / H
        px.line([(0, y), (W, y)], fill=tuple(int(BLUE[i] * (1 - k) + DARK[i] * k) for i in range(3)))
    deco = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(deco)
    for cx, cy, r, a in [(W * 0.9, H * 0.12, W * 0.35, 22), (W * 0.05, H * 0.85, W * 0.45, 16), (W * 0.6, H * 1.02, W * 0.3, 14)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, a))
    bg.paste(deco, (0, 0), deco)
    return bg


def phone(shot_path, width):
    shot = Image.open(shot_path).convert('RGB')
    h = int(shot.height * width / shot.width)
    shot = shot.resize((width, h), Image.LANCZOS)
    bez, rad = max(10, width // 40), width // 11
    pw, ph = width + 2 * bez, h + 2 * bez
    pad = 60
    canvas = Image.new('RGBA', (pw + 2 * pad, ph + 2 * pad), (0, 0, 0, 0))
    sh = Image.new('L', canvas.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([pad, pad + 25, pad + pw, pad + ph + 25], rad + bez, fill=120)
    sh = sh.filter(ImageFilter.GaussianBlur(28))
    canvas.paste((0, 0, 0, 255), (0, 0), sh)
    body = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle([0, 0, pw - 1, ph - 1], rad + bez, fill=(18, 22, 30, 255))
    m = Image.new('L', (width, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, width - 1, h - 1], rad, fill=255)
    body.paste(shot, (bez, bez), m)
    canvas.paste(body, (pad, pad), body)
    return canvas


def text_block(draw, x, y, title, sub, align, alpha, tsize, ssize, maxw):
    a = int(255 * alpha)
    tf, sf = font('Bold', tsize), font('Medium', ssize)
    def line(t, f, yy, col):
        w = draw.textlength(t, font=f)
        xx = x - w / 2 if align == 'center' else x
        draw.text((xx, yy), t, font=f, fill=col + (a,))
    line(title, tf, y, (255, 255, 255))
    yy = y + tsize * 1.35
    for s in sub.split('\n'):
        line(s, sf, yy, (214, 232, 248))
        yy += ssize * 1.3


def logo(size):
    ic = Image.open(f'{SRC}/icon-512.png').convert('RGBA').resize((size, size), Image.LANCZOS)
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], size // 4.5, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(ic, (0, 0), m)
    return out


BG = background()
PW = 700 if MODE == 'vertical' else 500
PHONES = [phone(f'{SRC}/screenshots/{s[0]}.png', PW) for s in SCENES]
LOGO = logo(300 if MODE == 'vertical' else 260)
LOGO_S = logo(110 if MODE == 'vertical' else 96)


def frame_intro(t):
    im = BG.copy().convert('RGBA')
    k = ease(t / 0.8)
    lg = LOGO.resize((max(1, int(LOGO.width * (0.7 + 0.3 * k))),) * 2, Image.LANCZOS)
    lg.putalpha(lg.getchannel('A').point(lambda v: int(v * k)))
    cy = H * (0.38 if MODE == 'vertical' else 0.33)
    im.alpha_composite(lg, (int(W / 2 - lg.width / 2), int(cy - lg.height / 2)))
    d = ImageDraw.Draw(im)
    k2 = ease((t - 0.5) / 0.7)
    ts = 120 if MODE == 'vertical' else 104
    text_block(d, W / 2, cy + LOGO.height / 2 + 60 - 30 * (1 - k2), 'EKO Store',
               'Sanitari & Ngrohje\nEKO SHPK · Ferizaj', 'center', k2, ts, 50 if MODE == 'vertical' else 42, W)
    return im


def frame_scene(i, t):
    _, title, sub = SCENES[i]
    im = BG.copy().convert('RGBA')
    d = ImageDraw.Draw(im)
    k = ease(t / 0.7)
    ph = PHONES[i]
    z = 1.0 + 0.025 * (t / SCENE)  # slow zoom
    p = ph.resize((int(ph.width * z), int(ph.height * z)), Image.BILINEAR)
    if MODE == 'vertical':
        text_block(d, W / 2, 120 - 25 * (1 - k), title, sub, 'center', k, 78, 44, W)
        px, py = W / 2 - p.width / 2, 430 + 140 * (1 - k)
    else:
        text_block(d, 920, 380 - 25 * (1 - k), title, sub, 'left', k, 84, 46, 900)
        px, py = 330 - p.width / 2 + 150, 30 + 120 * (1 - k)
    p.putalpha(p.getchannel('A').point(lambda v: int(v * k)))
    im.alpha_composite(p, (int(px), int(py)))
    if MODE != 'vertical':
        im.alpha_composite(LOGO_S, (W - LOGO_S.width - 40, 40))
    return im


def frame_outro(t):
    im = BG.copy().convert('RGBA')
    d = ImageDraw.Draw(im)
    k = ease(t / 0.8)
    cy = H * (0.3 if MODE == 'vertical' else 0.27)
    lg = LOGO.copy()
    lg.putalpha(lg.getchannel('A').point(lambda v: int(v * k)))
    im.alpha_composite(lg, (int(W / 2 - lg.width / 2), int(cy - lg.height / 2)))
    k2 = ease((t - 0.4) / 0.7)
    big = 82 if MODE == 'vertical' else 76
    text_block(d, W / 2, cy + LOGO.height / 2 + 50, 'Shkarkojeni falas',
               'në Google Play', 'center', k2, big, 56 if MODE == 'vertical' else 50, W)
    # "Google Play" pill + website
    k3 = ease((t - 0.9) / 0.6)
    pf = font('Bold', 52 if MODE == 'vertical' else 44)
    label = '▶  Google Play'
    tw = d.textlength(label, font=pf)
    bw, bh = tw + 110, (110 if MODE == 'vertical' else 92)
    by = cy + LOGO.height / 2 + (330 if MODE == 'vertical' else 270)
    pill = Image.new('RGBA', (int(bw), int(bh)), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([0, 0, bw - 1, bh - 1], bh // 2, fill=(255, 255, 255, int(255 * k3)))
    pd.text(((bw - tw) / 2, bh / 2 - pf.size * 0.62), label, font=pf, fill=BLUE + (int(255 * k3),))
    im.alpha_composite(pill, (int(W / 2 - bw / 2), int(by)))
    sf = font('SemiBold', 46 if MODE == 'vertical' else 40)
    for j, s in enumerate(['eko-store.com', 'EKO Store · com.ekoshpk.store'][:1]):
        w = d.textlength(s, font=sf)
        d.text((W / 2 - w / 2, by + bh + 60), s, font=sf, fill=(214, 232, 248, int(255 * k3)))
    return im


timeline = [('intro', None, INTRO)] + [('scene', i, SCENE) for i in range(len(SCENES))] + [('outro', None, OUTRO)]


def render(kind, i, t):
    return frame_intro(t) if kind == 'intro' else frame_outro(t) if kind == 'outro' else frame_scene(i, t)


if OUT.endswith('.png'):  # preview: a few frames side by side
    shots = [frame_intro(2.5), frame_scene(0, 2), frame_scene(3, 2), frame_outro(4)]
    sw = W // 3
    sheet = Image.new('RGB', (sw * 4, H // 3))
    for j, s in enumerate(shots):
        sheet.paste(s.convert('RGB').resize((sw, H // 3)), (j * sw, 0))
    sheet.save(OUT)
    sys.exit()

ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
                       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart',
                       '-c:a', 'aac', '-b:a', '96k', OUT], stdin=subprocess.PIPE)
prev = None
for n, (kind, i, dur) in enumerate(timeline):
    frames = int(dur * FPS)
    for f in range(frames):
        t = f / FPS
        im = render(kind, i, t).convert('RGB')
        # crossfade from the previous scene's last frame
        if prev is not None and t < FADE:
            im = Image.blend(prev, im, ease(t / FADE))
        ff.stdin.write(im.tobytes())
    prev = render(kind, i, dur).convert('RGB')
    # fade the very end to blue
ff.stdin.close()
ff.wait()
print('done', OUT, ff.returncode)
