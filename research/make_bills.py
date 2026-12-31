"""Makes sample bills in handwriting-style fonts, with tilt, blur, uneven light and JPEG damage.
They are not real bills and not real handwriting. Fonts are the ones that come with Windows."""

import json, pathlib, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

here = pathlib.Path(__file__).parent
FONTS = {"print": "segoepr.ttf", "ink": "Inkfree.ttf", "script": "segoesc.ttf"}
BASE = [
    (300, 110),
    (400, 120),
    (500, 135),
    (600, 155),
    (700, 180),
    (800, 210),
    (900, 245),
    (1000, 285),
]


def font(n, s):
    return ImageFont.truetype("C:/Windows/Fonts/" + FONTS[n], s)


def lines(depth, rates, casing, crate, transport):
    out, a, total = [], 0, 0
    for to, r in rates:
        if depth <= a:
            break
        ft = min(depth, to) - a
        total += ft * r
        out.append(f"{a + 1 if a else 0} - {to} ft @ {r} = {ft * r:,}")
        a = to
    total += casing * crate + transport
    return (
        out + [f"Casing {casing} ft @ {crate} = {casing * crate:,}", f"Transport {transport:,}"],
        total,
    )


def bill(
    path,
    depth,
    rates,
    casing,
    crate,
    transport,
    date,
    style,
    rnd,
    damage,
    total=None,
    name="Sample Farmer",
    phone="00000 00000",
):
    body, true_total = lines(depth, rates, casing, crate, transport)
    total = total or true_total
    im = Image.new("RGB", (1000, 1300), (250, 247, 236))
    d = ImageDraw.Draw(im)
    head = ImageFont.truetype("C:/Windows/Fonts/georgiab.ttf", 46)
    small = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 24)
    d.rectangle((30, 30, 970, 1270), outline=(150, 60, 50), width=3)
    d.text((500, 90), "SAMPLE BOREWELLS", font=head, fill=(150, 40, 40), anchor="mm")
    d.text((500, 138), "Sample only. Not a real bill.", font=small, fill=(150, 40, 40), anchor="mm")
    f, ink, y = font(style, 40), (28, 36, 110), 190
    for t in [
        f"Name: {name}",
        f"Phone: {phone}",
        f"Date: {date}",
        f"Depth drilled: {depth} ft",
        *body,
        f"TOTAL Rs {total:,}",
    ]:
        j = rnd.randint(-3, 3) if damage else 0
        d.text((70 + j, y + j), t, font=f, fill=ink)
        d.line((60, y + 66, 940, y + 66), fill=(206, 210, 222), width=1)
        y += 78
    if damage:
        im = im.rotate(
            rnd.uniform(-1.6, 1.6) * damage,
            expand=False,
            fillcolor=(120, 110, 100),
            resample=Image.BICUBIC,
        )
        shade = (
            Image.linear_gradient("L")
            .resize(im.size)
            .rotate(rnd.choice([0, 90, 180, 270]), expand=False)
            .resize(im.size)
        )
        im = Image.composite(im, Image.eval(im, lambda v: int(v * (1 - 0.35 * damage))), shade)
        s = rnd.uniform(0.55, 0.9)
        im = im.resize((int(1000 * s), int(1300 * s)), Image.LANCZOS)
        im = im.filter(ImageFilter.GaussianBlur(rnd.uniform(0.2, 0.9) * damage))
    im.save(path, quality=rnd.randint(45, 80) if damage else 90)
    return dict(
        file=pathlib.Path(path).name,
        depthFt=depth,
        total=total,
        trueTotal=true_total,
        style=style,
        damage=damage,
    )


if __name__ == "__main__":
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 2027
    rnd = random.Random(seed)
    out = here / "data" / f"bills{seed}"
    out.mkdir(parents=True, exist_ok=True)
    truth = []
    for i in range(200):
        k = rnd.uniform(0.85, 1.35)
        rates = [(t, int(round(r * k / 5) * 5)) for t, r in BASE]
        truth.append(
            bill(
                out / f"b{i:03}.jpg",
                rnd.randrange(150, 960, 10),
                rates,
                rnd.randrange(20, 130, 10),
                rnd.choice([80, 90, 100, 120]),
                rnd.choice([1500, 2000, 2500, 3000]),
                f"{rnd.randint(1, 28):02}/{rnd.randint(1, 12):02}/{rnd.randint(2008, 2026)}",
                rnd.choice(list(FONTS)),
                rnd,
                rnd.choice([0.5, 1, 1.5]),
            )
        )
    (out / "truth.json").write_text(json.dumps(truth))
    demo = here.parent / "app" / "data"
    r0 = random.Random(1)
    bill(demo / "bill-good.jpg", 420, BASE, 60, 80, 2500, "14/03/2025", "print", r0, 0.5)
    bill(
        demo / "bill-wrong-sum.jpg",
        620,
        BASE,
        60,
        80,
        2500,
        "02/11/2024",
        "print",
        r0,
        0.5,
        total=55000,
    )
    print(len(truth), "sample bills")
