# Draws the demo store's product pictures (apps/web/public/demo). Run: python scripts/make-demo-images.py
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'apps/web/public/demo'
# Background, main colour, shade, detail.
P = {
    'clay':  ('#f3e6dc', '#b8643c', '#8f4a2a', '#f7efe8'),
    'moss':  ('#e4ecdf', '#4f7a4a', '#365a33', '#eef4ea'),
    'navy':  ('#e1e6ef', '#34507a', '#22385a', '#eef1f6'),
    'sand':  ('#f2ecdf', '#c49a5a', '#9a743c', '#faf5ea'),
    'plum':  ('#ece2ea', '#7d4a6e', '#5b3250', '#f5eef3'),
    'stone': ('#e9e7e2', '#6f6a62', '#4e4a44', '#f4f3f0'),
    'rust':  ('#f4e1d8', '#a8442c', '#7f2f1c', '#faeee8'),
    'teal':  ('#dfeceb', '#2f7a74', '#1f5753', '#ecf5f4'),
}


def svg(bg, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">'
            f'<rect width="96" height="96" rx="18" fill="{bg}"/><ellipse cx="48" cy="82" rx="26" ry="4" fill="#000" opacity=".07"/>{body}</svg>\n')


def jacket(m, s, d):
    return (f'<path d="M34 20 L26 24 L18 46 L22 70 L30 70 L30 76 L66 76 L66 70 L74 70 L78 46 L70 24 L62 20 L56 26 L40 26 Z" fill="{m}"/>'
            f'<path d="M40 26 L48 40 L56 26" fill="none" stroke="{s}" stroke-width="3" stroke-linejoin="round"/>'
            f'<path d="M48 40 L48 76" stroke="{s}" stroke-width="2.5"/><rect x="34" y="52" width="9" height="3" rx="1.5" fill="{s}"/>'
            f'<rect x="53" y="52" width="9" height="3" rx="1.5" fill="{s}"/>'
            f'<path d="M30 46 L30 70 M66 46 L66 70" stroke="{s}" stroke-width="2" opacity=".5"/>')


def vest(m, s, d):
    lines = ''.join(f'<path d="M28 {y} H68" stroke="{s}" stroke-width="2" opacity=".55"/>' for y in (40, 52, 64))
    return (f'<path d="M36 20 L28 28 L28 76 L68 76 L68 28 L60 20 L54 30 L42 30 Z" fill="{m}"/>' + lines
            + f'<path d="M48 30 V76" stroke="{d}" stroke-width="2.5"/>')


def boot(m, s, d):
    return (f'<path d="M30 18 H52 V52 L72 60 Q78 62 78 68 V74 H24 V60 Q24 56 28 54 Z" fill="{m}"/>'
            f'<rect x="24" y="70" width="54" height="6" rx="2" fill="{s}"/>'
            f'<path d="M34 26 H48 M34 34 H48 M34 42 H48" stroke="{d}" stroke-width="2.5" stroke-linecap="round"/>')


def sneaker(m, s, d):
    return (f'<path d="M18 62 Q18 44 30 40 L44 36 Q50 46 60 48 L72 50 Q80 52 80 60 V66 H18 Z" fill="{m}"/>'
            f'<path d="M18 64 H80 V70 Q80 72 78 72 H20 Q18 72 18 70 Z" fill="{d}" stroke="{s}" stroke-width="1.5"/>'
            f'<path d="M40 42 L46 50 M46 40 L52 48 M52 42 L57 49" stroke="{d}" stroke-width="2.5" stroke-linecap="round"/>')


def sock(m, s, d):
    return (f'<path d="M38 16 H58 V54 Q58 62 52 66 L40 74 Q32 78 27 72 Q23 66 30 61 L38 55 Z" fill="{m}"/>'
            f'<rect x="38" y="16" width="20" height="9" fill="{s}"/><path d="M38 31 H58 M38 37 H58" stroke="{d}" stroke-width="2" opacity=".7"/>'
            f'<path d="M29 64 Q34 70 40 66" stroke="{s}" stroke-width="3" fill="none"/>')


def sweater(m, s, d):
    zig = ''.join(f'<path d="M{x} 50 l4 -4 l4 4 l4 -4" fill="none" stroke="{d}" stroke-width="2" opacity=".8"/>' for x in (34, 50))
    return (f'<path d="M36 22 Q48 30 60 22 L74 30 L80 60 L70 62 L66 46 L66 76 L30 76 L30 46 L26 62 L16 60 L22 30 Z" fill="{m}"/>'
            f'<path d="M36 22 Q48 34 60 22" fill="none" stroke="{s}" stroke-width="3.5"/><rect x="30" y="70" width="36" height="6" fill="{s}"/>' + zig)


def scarf(m, s, d):
    return (f'<path d="M30 22 Q48 34 66 22 L66 34 Q48 46 30 34 Z" fill="{m}"/><path d="M54 36 L62 36 L64 72 L52 72 Z" fill="{s}"/>'
            f'<path d="M52 72 v6 M56 72 v6 M60 72 v6 M64 72 v6" stroke="{s}" stroke-width="2"/>'
            f'<path d="M54 46 H63 M54 56 H63" stroke="{d}" stroke-width="2.5"/>')


def beanie(m, s, d):
    ribs = ''.join(f'<path d="M{x} 60 V70" stroke="{m}" stroke-width="2"/>' for x in range(26, 74, 6))
    return (f'<circle cx="48" cy="22" r="7" fill="{d}" stroke="{s}" stroke-width="2"/><path d="M22 60 Q22 28 48 28 Q74 28 74 60 Z" fill="{m}"/>'
            f'<rect x="20" y="58" width="56" height="14" rx="4" fill="{s}"/>' + ribs)


def glove(m, s, d):
    return (f'<path d="M32 46 V26 Q32 22 36 22 Q40 22 40 26 V42 V20 Q40 16 44 16 Q48 16 48 20 V42 V22 Q48 18 52 18 Q56 18 56 22 V44 V28 '
            f'Q56 24 60 24 Q64 24 64 28 V56 Q64 66 56 68 H40 Q32 66 30 58 L24 46 Q22 40 27 40 Q30 40 32 46 Z" fill="{m}"/>'
            f'<rect x="38" y="66" width="22" height="12" rx="3" fill="{s}"/>')


def gift(m, s, d):
    return (f'<rect x="22" y="38" width="52" height="38" rx="4" fill="{m}"/><rect x="18" y="30" width="60" height="12" rx="3" fill="{s}"/>'
            f'<rect x="44" y="30" width="8" height="46" fill="{d}"/>'
            f'<path d="M48 30 Q36 14 30 22 Q28 30 48 30 Q68 30 66 22 Q60 14 48 30" fill="none" stroke="{d}" stroke-width="4"/>')


def mug(m, s, d):
    return (f'<path d="M24 30 H64 V68 Q64 76 56 76 H32 Q24 76 24 68 Z" fill="{m}"/>'
            f'<path d="M64 38 H70 Q78 38 78 48 Q78 58 70 58 H64" fill="none" stroke="{s}" stroke-width="5"/>'
            f'<path d="M24 38 H64" stroke="{d}" stroke-width="2.5" opacity=".8"/>'
            f'<path d="M36 22 Q32 16 38 12 M46 22 Q42 16 48 12" stroke="{s}" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".6"/>')


def candle(m, s, d):
    return (f'<path d="M48 14 Q54 22 48 28 Q42 22 48 14 Z" fill="#e8a33c"/><path d="M48 28 V34" stroke="{s}" stroke-width="2"/>'
            f'<rect x="28" y="34" width="40" height="42" rx="6" fill="{d}" stroke="{m}" stroke-width="4"/>'
            f'<rect x="34" y="48" width="28" height="14" rx="2" fill="{m}"/>')


def blanket(m, s, d):
    fringe = ''.join(f'<path d="M{x} 70 v6" stroke="{s}" stroke-width="2"/>' for x in range(26, 74, 6))
    return (f'<path d="M20 30 H76 V62 Q76 70 68 70 H28 Q20 70 20 62 Z" fill="{m}"/>'
            f'<path d="M20 48 Q48 58 76 48 V62 Q76 70 68 70 H28 Q20 70 20 62 Z" fill="{s}"/>' + fringe
            + f'<path d="M20 38 H76" stroke="{d}" stroke-width="2.5" opacity=".7"/>')


def vase(m, s, d):
    return (f'<path d="M40 16 H56 V26 Q70 36 68 54 Q66 74 48 76 Q30 74 28 54 Q26 36 40 26 Z" fill="{m}"/>'
            f'<rect x="38" y="14" width="20" height="5" rx="2" fill="{s}"/><path d="M30 48 Q48 56 66 48" stroke="{d}" stroke-width="3" fill="none"/>')


def cap(m, s, d):
    return (f'<path d="M22 56 Q22 28 48 28 Q72 28 72 56 Z" fill="{m}"/><path d="M48 56 H84 Q84 64 72 64 H44 Z" fill="{s}"/>'
            f'<path d="M48 28 V56 M34 32 Q38 44 38 56 M62 32 Q58 44 58 56" stroke="{s}" stroke-width="2" fill="none" opacity=".6"/>'
            f'<circle cx="48" cy="28" r="3" fill="{s}"/>')


def bag(m, s, d):
    return (f'<path d="M36 36 V28 Q36 18 48 18 Q60 18 60 28 V36" fill="none" stroke="{s}" stroke-width="4.5"/>'
            f'<path d="M22 36 H74 L70 76 H26 Z" fill="{m}"/><path d="M22 46 H74" stroke="{s}" stroke-width="2.5" opacity=".6"/>'
            f'<rect x="44" y="44" width="8" height="6" rx="1.5" fill="{d}"/>')


def backpack(m, s, d):
    return (f'<path d="M40 22 Q40 14 48 14 Q56 14 56 22" fill="none" stroke="{s}" stroke-width="4"/>'
            f'<rect x="26" y="22" width="44" height="54" rx="12" fill="{m}"/><rect x="32" y="50" width="32" height="20" rx="5" fill="{s}"/>'
            f'<path d="M26 38 Q48 46 70 38" stroke="{s}" stroke-width="3" fill="none"/><rect x="45" y="44" width="6" height="10" rx="2" fill="{d}"/>')


def belt(m, s, d):
    holes = ''.join(f'<circle cx="{x}" cy="50" r="1.8" fill="{d}"/>' for x in (64, 70, 76))
    return (f'<path d="M14 44 H82 V56 H14 Z" fill="{m}"/><rect x="36" y="38" width="20" height="24" rx="3" fill="none" stroke="#c9a14e" stroke-width="4"/>'
            f'<path d="M46 50 H58" stroke="#c9a14e" stroke-width="3"/>' + holes)


def glasses(m, s, d):
    return (f'<path d="M14 40 H82" stroke="{s}" stroke-width="3"/><rect x="18" y="38" width="26" height="20" rx="8" fill="{m}" stroke="{s}" stroke-width="3"/>'
            f'<rect x="52" y="38" width="26" height="20" rx="8" fill="{m}" stroke="{s}" stroke-width="3"/>'
            f'<path d="M24 44 L30 42 M58 44 L64 42" stroke="{d}" stroke-width="2.5" stroke-linecap="round"/>')


def wallet(m, s, d):
    return (f'<rect x="20" y="28" width="56" height="42" rx="6" fill="{m}"/><path d="M50 40 H76 V58 H50 Q44 58 44 49 Q44 40 50 40 Z" fill="{s}"/>'
            f'<circle cx="52" cy="49" r="3" fill="{d}"/><path d="M26 34 H44" stroke="{d}" stroke-width="2.5" opacity=".7"/>')


ITEMS = {
    'jacket': (jacket, 'navy'), 'vest': (vest, 'moss'), 'boot': (boot, 'clay'), 'sneaker': (sneaker, 'teal'), 'sock': (sock, 'rust'),
    'sweater': (sweater, 'sand'), 'scarf': (scarf, 'plum'), 'beanie': (beanie, 'rust'), 'glove': (glove, 'stone'), 'gift': (gift, 'moss'),
    'mug': (mug, 'teal'), 'candle': (candle, 'sand'), 'blanket': (blanket, 'plum'), 'vase': (vase, 'clay'), 'cap': (cap, 'navy'),
    'bag': (bag, 'clay'), 'backpack': (backpack, 'moss'), 'belt': (belt, 'stone'), 'glasses': (glasses, 'stone'), 'wallet': (wallet, 'rust'),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (draw, tone) in ITEMS.items():
    bg, m, s, d = P[tone]
    (OUT / f'{name}.svg').write_text(svg(bg, draw(m, s, d)), encoding='utf8')
print(len(ITEMS), 'images in', OUT)
