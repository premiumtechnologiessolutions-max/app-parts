"""The picture a link shows in WhatsApp and other chats: the same photograph as in the app, on the same quiet stage.

Chats want a JPEG without transparency, and WhatsApp ignores a large one. Run from the repository root with Pillow:
  python3 packages/assets/source/build_share_images.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3] / "apps/web/public/img"
SIZE = (800, 420)
MIST, WHITE, RED = (242, 244, 247), (255, 255, 255), (224, 38, 27)


def stage():
    """White under the photograph, mist towards the edges."""
    w, h = SIZE
    light = Image.new("L", (w // 4, h // 4), 0)
    ImageDraw.Draw(light).ellipse((w * 0.04, -h * 0.02, w * 0.21, h * 0.23), fill=255)
    light = light.filter(ImageFilter.GaussianBlur(24)).resize(SIZE, Image.BICUBIC)
    return Image.composite(Image.new("RGB", SIZE, WHITE), Image.new("RGB", SIZE, MIST), light)


def mark(canvas):
    """The app's mark, small, in the corner."""
    s, x, y = 8, 28, 28
    big = Image.new("RGBA", (56 * s, 56 * s))
    d = ImageDraw.Draw(big)
    k = 56 * s / 36
    d.rounded_rectangle((0, 0, 56 * s - 1, 56 * s - 1), 10 * k, fill=RED)
    d.polygon([(px * k, py * k) for px, py in ((18, 7.5), (27.1, 12.75), (27.1, 23.25), (18, 28.5), (8.9, 23.25), (8.9, 12.75))], fill=WHITE)
    d.ellipse([v * k for v in (13.6, 13.6, 22.4, 22.4)], fill=RED)
    small = big.resize((56, 56), Image.LANCZOS)
    canvas.paste(small, (x, y), small)


def share(source, box):
    canvas = stage()
    photo = Image.open(source).convert("RGBA")
    photo = photo.crop(photo.getbbox())
    photo.thumbnail(box, Image.LANCZOS)
    x, y = (SIZE[0] - photo.width) // 2, (SIZE[1] - photo.height) // 2 + 8
    shadow = Image.new("RGBA", SIZE)
    shadow.paste((20, 24, 31, 46), (x, y + 16), photo)
    canvas.paste(shadow.filter(ImageFilter.GaussianBlur(14)), (0, 0), shadow.filter(ImageFilter.GaussianBlur(14)))
    canvas.paste(photo, (x, y), photo)
    mark(canvas)
    return canvas


def main():
    out = ROOT / "share"
    out.mkdir(exist_ok=True)
    for folder, box in (("parts", (420, 320)), ("cars", (600, 320))):
        for source in sorted((ROOT / folder).glob("*.webp")):
            share(source, box).save(out / f"{source.stem}.jpg", quality=80, optimize=True, progressive=True)


if __name__ == "__main__":
    main()
