#!/usr/bin/env python3
"""Generate every icon Mallard wears from its one mark, tools/brand/mallard-mark.png.

    pip install Pillow
    python3 tools/make-icons.py [tools/brand/mallard-mark.png]

THE MARK (owner decision): as Rouen's is the MusicD duck blended with Roon's bars, Mallard's is the duck blended with
Lyrion's waveform — but the REVERSE of Rouen's layout and in Mandarin's brass, because a first cut (Rouen's own
artwork, white duck, waveform on the right) read as Rouen's. Rouen's duck mirrored, so its half is on the RIGHT, its
engraving recoloured from white to Mandarin's brass, cut at a brass line; on the left, half of Lyrion's waveform, its
tall centre bar at the line, in Lyrion's pale green. Half a waveform because half a duck, and because the full ten-bar
waveform turned to hatching at launcher sizes. The mark is a 512px square on its own dark ground, framed already;
nothing here trims it, and the ground is read from its corner.

Run again only when the mark changes; the outputs are committed. What it writes, and why each differs:
  * public/icons: the PWA. `any` is the mark full-bleed; `maskable` is DIFFERENT artwork, the mark at 80% on its ground,
    because Android crops a maskable icon to a shape of its choosing and guarantees only the centre. apple-touch-icon
    has no alpha (iOS composites it on white) and no corners of our own (iOS masks it). duck-tile.png is the share
    card's corner: a rounded square with a brass rim. Every full-size icon draws the mark at 88%, so a
    launcher's disc or rounded square never cuts the headphone cup at the edge.
  * android mipmaps: ic_launcher (rounded square), ic_launcher_round (disc), and the adaptive foreground: the mark at
    72/108 on its ground, since a launcher shows only the middle 72dp of the 108dp layer (colors.xml's icon_background
    is the same ground, so the layers meet without a seam).
  * android drawables: menu_brand (the side menu's badge) and duck_tile (the share card, as the page's).
  * --splash: only the opening animation's pieces (splash_wave, splash_duck, splash_lyrion; see splash() below), for
    Mallard (drawable-nodpi) and the web page (public/splash, item 197) alike.
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GROUND = (201, 164, 92)   # replaced by the mark's own corner in main()
INK = (23, 25, 28)
BRASS = (201, 164, 92)
ART = 0.88   # the mark's share of a full icon: clear of a launcher's mask at the edges
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def scaled(mark, size, art=1.0):
    """The mark at [size], drawn at [art] of it on its own ground."""
    canvas = Image.new("RGB", (size, size), GROUND)
    side = round(size * art)
    canvas.paste(mark.resize((side, side), Image.LANCZOS), ((size - side) // 2, (size - side) // 2))
    return canvas


def masked(img, shape, radius=0.0):
    """[img] cut to a disc or a rounded square, drawn at 4x and brought down so the edge is smooth."""
    s = img.width
    m = Image.new("L", (s * 4, s * 4), 0)
    d = ImageDraw.Draw(m)
    if shape == "disc":
        d.ellipse([0, 0, s * 4 - 1, s * 4 - 1], fill=255)
    else:
        d.rounded_rectangle([0, 0, s * 4 - 1, s * 4 - 1], radius=round(s * 4 * radius), fill=255)
    out = img.convert("RGBA")
    out.putalpha(m.resize((s, s), Image.LANCZOS))
    return out


def tile(mark, size):
    """The share card's corner: the mark in a rounded square with a rim, brass on a dark ground (as Rouen's), ink on a light one."""
    big = size * 4
    out = masked(scaled(mark, big, ART), "round", 0.2)
    d = ImageDraw.Draw(out)
    rim = round(big * 0.014)   # about 3.5px at 256
    inset = round(big * 0.008) + rim // 2
    d.rounded_rectangle([inset, inset, big - 1 - inset, big - 1 - inset], radius=round(big * 0.19), outline=BRASS if sum(GROUND) < 384 else INK, width=rim)
    return out.resize((size, size), Image.LANCZOS)


def save(img, *parts):
    path = os.path.join(*parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    print("wrote", os.path.relpath(path, ROOT))


def save_splash(img, name):
    """An opening animation piece, for Mallard and the web page: the same picture."""
    save(img, RES, "drawable-nodpi", name)
    save(img, ROOT, "public", "splash", name)


def main(src):
    global GROUND
    mark = Image.open(src).convert("RGB")
    if mark.width != mark.height:
        sys.exit("the mark must be square")
    GROUND = mark.getpixel((2, 2))
    icons = os.path.join(ROOT, "public", "icons")
    save(scaled(mark, 192, ART), icons, "icon-192.png")
    save(scaled(mark, 512, ART), icons, "icon-512.png")
    save(scaled(mark, 192, 0.8), icons, "icon-192-maskable.png")
    save(scaled(mark, 512, 0.8), icons, "icon-512-maskable.png")
    save(scaled(mark, 180, ART), icons, "apple-touch-icon.png")
    save(scaled(mark, 32), icons, "favicon-32.png")
    save(scaled(mark, 16), icons, "favicon-16.png")
    save(tile(mark, 256), icons, "duck-tile.png")
    for name, k in DENSITIES.items():
        px = round(48 * k)
        save(masked(scaled(mark, px, ART), "round", 0.22), RES, "mipmap-" + name, "ic_launcher.png")
        save(masked(scaled(mark, px, 0.84), "disc"), RES, "mipmap-" + name, "ic_launcher_round.png")
        save(scaled(mark, round(108 * k), 72 / 108), RES, "mipmap-" + name, "ic_launcher_foreground.png")
    save(masked(scaled(mark, 192, ART), "round", 0.22), RES, "drawable-nodpi", "menu_brand.png")
    save(tile(mark, 256), RES, "drawable-nodpi", "duck_tile.png")


# THE OPENING ANIMATION'S PIECES (owner, 2 Dec, bug-list item 97; Mallard's Splash.kt), cut from the mark itself so the
# animation ends on exactly the mark: Lyrion's waveform (the mark's left of the brass line) and the brass duck IN FULL —
# the mark's duck is a face seen from the front, cut down its middle at the line, so its half and that half mirrored make
# the whole head in the same engraving. Both on transparency (alpha from each pixel's distance to the mark's ground), the
# waveform in the mark's own place, the duck centred on its axis; the line itself is drawn by the app.
CUT = 226          # the mark's brass line (columns 225-226), then two dark columns; the engraving begins at 229
FACE = 229
WAVE_END = 214     # the waveform's bars end at 202: everything left of here is waveform or ground


def alpha_of(img):
    """[img] (RGB on the mark's ground) on transparency: each pixel's alpha its distance from the ground, its colour kept."""
    out = img.convert("RGBA")
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, _ = px[x, y]
            d = max(abs(r - GROUND[0]), abs(g - GROUND[1]), abs(b - GROUND[2]))
            px[x, y] = (r, g, b, min(255, d * 4))
    return out


def splash(src):
    global GROUND
    mark = Image.open(src).convert("RGB")
    GROUND = mark.getpixel((2, 2))
    n = mark.width
    wave = Image.new("RGB", (n, n), GROUND)
    wave.paste(mark.crop((0, 0, WAVE_END, n)), (0, 0))
    save_splash(alpha_of(wave), "splash_wave.png")
    half = mark.crop((FACE, 0, n, n))   # the duck's right half, from its first engraved column outwards
    duck = Image.new("RGB", (n, n), GROUND)
    axis = n // 2
    duck.paste(half.crop((0, 0, axis, n)), (axis, 0))
    duck.paste(half.crop((0, 0, axis, n)).transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
    save_splash(solid(alpha_of(duck)), "splash_duck.png")
    # Lyrion's own logo (the owner's upload, tools/brand/lyrion-logo.png): its waveform and its word, green on
    # transparency, at the upload's own size and place (Splash.kt places it by its centre bar, columns 191-196).
    logo = Image.open(os.path.join(ROOT, "tools", "brand", "lyrion-logo.png")).convert("RGB")
    out = Image.new("RGBA", logo.size, (0, 0, 0, 0))
    src, px = logo.load(), out.load()
    for y in range(logo.height):
        for x in range(logo.width):
            r, g, b = src[x, y]
            a = max(0, min(255, (g - b) * 4)) if g > r - 10 else 0   # Lyrion's green; the pill's black and rim fall away
            px[x, y] = (LYRION[0], LYRION[1], LYRION[2], a)
    save_splash(out, "splash_lyrion.png")


LYRION = (219, 247, 191)   # Lyrion's green, as the mark's waveform wears it


def solid(img):
    """The duck made opaque inside its outline (the ground's colour where its engraving is dark), so what passes behind
    it in the animation — Lyrion's word — goes INTO the head rather than showing through its lenses."""
    w, h = img.size
    a = img.split()[3].point(lambda v: 255 if v > 24 else 0)
    a = a.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))   # the outline closed where the engraving breaks
    outside = a.copy()
    ImageDraw.floodfill(outside, (0, 0), 128)   # everything reachable from the corner without crossing the engraving
    px, o = img.load(), outside.load()
    for y in range(h):
        for x in range(w):
            if o[x, y] != 128:
                r, g, b, al = px[x, y]
                k = al / 255
                px[x, y] = (round(r * k + GROUND[0] * (1 - k)), round(g * k + GROUND[1] * (1 - k)), round(b * k + GROUND[2] * (1 - k)), 255)
    return img


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--splash"]
    src = args[0] if args else os.path.join(ROOT, "tools", "brand", "mallard-mark.png")
    splash(src) if "--splash" in sys.argv else main(src)
