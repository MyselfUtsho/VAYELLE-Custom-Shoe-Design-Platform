"""Check pixel registration of VAYELLE peel stages, crop/optimize to 1400x875 WebP/JPG,
and assemble the 6.5-second 1280x720 Peel Reveal demonstration video."""

import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
IMG_DIR = os.path.join(ROOT, 'app', 'static', 'images', 'peel_reveal')
VID_DIR = os.path.join(ROOT, 'app', 'static', 'videos', 'peel_reveal')
os.makedirs(VID_DIR, exist_ok=True)

STAGE_FILES = [
    ('peel-stage-0.jpg', '0%'),
    ('peel-stage-25.jpg', '25%'),
    ('peel-stage-50.jpg', '50%'),
    ('peel-stage-75.jpg', '75%'),
    ('peel-stage-100.jpg', '100%'),
]

OUT_W, OUT_H = 1400, 875  # crisp 16:10 framing for slider + hero cards


def crop_to_aspect_and_save():
    print("=== Checking stage registration & saving optimized assets ===")
    imgs = []
    for fname, label in STAGE_FILES:
        path = os.path.join(IMG_DIR, fname)
        im = Image.open(path).convert('RGB')
        arr = np.array(im)
        # Measure shoe bounding box by simple distance from corner bg color
        bg = np.median(np.vstack([arr[:20, :20].reshape(-1, 3), arr[:20, -20:].reshape(-1, 3)]), axis=0)
        diff = np.linalg.norm(arr.astype(np.float32) - bg.astype(np.float32), axis=2)
        ys, xs = np.where(diff > 18)
        if len(xs) > 0:
            bbox = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
        else:
            bbox = (0, 0, im.width, im.height)
        print(f"  {label} ({fname}): size={im.size}, shoe_bbox={bbox}")
        imgs.append((fname, label, im, bbox))

    # Align center-crop to 16:10 while keeping sole perfectly horizontal & centered
    ref_im = imgs[0][2]
    src_w, src_h = ref_im.size
    target_ratio = OUT_W / OUT_H
    crop_h = min(src_h, int(round(src_w / target_ratio)))
    # Shift vertical crop slightly downward to match shoe position nicely
    y0 = int(round((src_h - crop_h) * 0.56))
    y0 = max(0, min(src_h - crop_h, y0))
    crop_box = (0, y0, src_w, y0 + crop_h)

    optimized_stages = []
    for fname, label, im, _ in imgs:
        cropped = im.crop(crop_box).resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
        stem = os.path.splitext(fname)[0]
        webp_path = os.path.join(IMG_DIR, f'{stem}.webp')
        jpg_path = os.path.join(IMG_DIR, f'{stem}.jpg')
        cropped.save(webp_path, 'WEBP', quality=88, method=6)
        # Save clean cropped JPG too (overwrite raw camera framing for perfect consistency)
        cropped.save(jpg_path, 'JPEG', quality=90, optimize=True)
        optimized_stages.append(np.array(cropped))

    # Save optimized hero cropped shots from 0% and 100% + macro
    macro_path = os.path.join(IMG_DIR, 'material-closeup-peel.jpg')
    macro_im = Image.open(macro_path).convert('RGB')
    macro_im.save(os.path.join(IMG_DIR, 'material-closeup-peel.webp'), 'WEBP', quality=88, method=6)
    print("  Saved optimized WebP + JPG stages and macro WebP.")
    return optimized_stages, np.array(macro_im.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS))


def ease_in_out(t: float) -> float:
    return t * t * (3.0 - 2.0 * t)


def ken_burns_crop(rgb: np.ndarray, zoom: float, cx: float, cy: float, out_w: int = 1280, out_h: int = 720) -> np.ndarray:
    h, w = rgb.shape[:2]
    target_aspect = out_w / out_h
    cw = w / zoom
    ch = cw / target_aspect
    if ch > h / zoom:
        ch = h / zoom
        cw = ch * target_aspect
    x1 = max(0.0, min(w - cw, cx * w - cw / 2.0))
    y1 = max(0.0, min(h - ch, cy * h - ch / 2.0))
    box = (x1, y1, x1 + cw, y1 + ch)
    pil_im = Image.fromarray(rgb)
    cropped = pil_im.crop((int(round(box[0])), int(round(box[1])), int(round(box[2])), int(round(box[3]))))
    return np.array(cropped.resize((out_w, out_h), Image.Resampling.LANCZOS))


def draw_brand_overlay(rgb: np.ndarray, caption: str, opacity: float = 1.0) -> np.ndarray:
    pil_im = Image.fromarray(rgb).convert('RGBA')
    overlay = Image.new('RGBA', pil_im.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    alpha = int(255 * max(0.0, min(1.0, opacity)))
    # Minimal corner VAYELLE Fold-V mark
    pts_v = [(48, 38), (64, 64), (80, 38)]
    draw.line(pts_v, fill=(36, 35, 33, alpha), width=3, joint='curve')
    draw.line([(68, 57), (80, 38), (74, 53)], fill=(201, 99, 55, alpha), width=2)

    try:
        font_sm = ImageFont.truetype('arial.ttf', 18)
        font_xs = ImageFont.truetype('arial.ttf', 14)
    except Exception:
        font_sm = ImageFont.load_default()
        font_xs = ImageFont.load_default()

    draw.text((96, 40), 'VAYELLE  |  SOLIS PEEL-01', fill=(36, 35, 33, int(alpha * 0.85)), font=font_sm)

    if caption:
        # Subtle pill caption bottom-left
        bbox = draw.textbbox((0, 0), caption, font=font_xs)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        px, py = 48, pil_im.height - 66
        draw.rounded_rectangle(
            [px - 14, py - 8, px + tw + 14, py + th + 10],
            radius=999,
            fill=(250, 248, 244, int(alpha * 0.88)),
            outline=(210, 204, 193, int(alpha * 0.9)),
            width=1,
        )
        draw.text((px, py), caption, fill=(36, 35, 33, alpha), font=font_xs)

    composited = Image.alpha_composite(pil_im, overlay).convert('RGB')
    return np.array(composited)


def build_video(stages, macro_rgb):
    fps = 24
    total_frames = 156  # 6.5 seconds
    w, h = 1280, 720

    # Save poster from 75% stage with clean framing (dramatic mid-transformation)
    poster_rgb = draw_brand_overlay(
        ken_burns_crop(stages[3], 1.06, 0.50, 0.52, w, h),
        'Peel-off canvas over burnt-orange suede',
        opacity=0.95,
    )
    poster_path = os.path.join(VID_DIR, 'vayelle-peel-poster.jpg')
    Image.fromarray(poster_rgb).save(poster_path, 'JPEG', quality=90, optimize=True)
    print(f"  Saved poster: {poster_path}")

    webm_path = os.path.join(VID_DIR, 'vayelle-peel-demo.webm')
    mp4_path = os.path.join(VID_DIR, 'vayelle-peel-demo.mp4')

    w_webm = cv2.VideoWriter(webm_path, cv2.VideoWriter_fourcc(*'VP80'), fps, (w, h))
    w_mp4 = cv2.VideoWriter(mp4_path, cv2.VideoWriter_fourcc(*'mp4v'), fps, (w, h))

    # Timeline across 156 frames (6.5s @ 24fps):
    #   0-26   (0.0-1.1s): Intact 0% hold with subtle zoom-in
    #  26-50   (1.1-2.1s): Crossfade 0% -> 25% (first lift)
    #  50-74   (2.1-3.1s): Crossfade 25% -> 50% (quarter & logo lifting)
    #  74-100  (3.1-4.2s): Brief macro close-up cut showing frayed fibers & suede grain
    # 100-118  (4.2-4.9s): Crossfade 50% -> 75% (deep reveal)
    # 118-136  (4.9-5.7s): Crossfade 75% -> 100% (fully peeled)
    # 136-156  (5.7-6.5s): Hold on final 100% transformed sneaker
    for i in range(total_frames):
        progress = i / float(total_frames - 1)
        zoom = 1.0 + 0.08 * ease_in_out(progress)

        if i < 26:
            frame = ken_burns_crop(stages[0], zoom, 0.50, 0.51, w, h)
            caption = '0% · Raw woven canvas shell'
        elif i < 50:
            t = ease_in_out((i - 26) / 24.0)
            a = ken_burns_crop(stages[0], zoom, 0.50, 0.51, w, h).astype(np.float32)
            b = ken_burns_crop(stages[1], zoom, 0.50, 0.51, w, h).astype(np.float32)
            frame = np.clip(a * (1.0 - t) + b * t, 0, 255).astype(np.uint8)
            caption = '25% · First lift & loose cotton threads'
        elif i < 74:
            t = ease_in_out((i - 50) / 24.0)
            a = ken_burns_crop(stages[1], zoom, 0.50, 0.51, w, h).astype(np.float32)
            b = ken_burns_crop(stages[2], zoom, 0.50, 0.51, w, h).astype(np.float32)
            frame = np.clip(a * (1.0 - t) + b * t, 0, 255).astype(np.uint8)
            caption = '50% · Outer layer peeling back'
        elif i < 100:
            # Macro detail cut with soft fade in/out
            mt = (i - 74) / 26.0
            mzoom = 1.04 + 0.06 * mt
            mframe = ken_burns_crop(macro_rgb, mzoom, 0.52, 0.50, w, h).astype(np.float32)
            if i < 80:
                blend = ease_in_out((i - 74) / 6.0)
                prev_f = ken_burns_crop(stages[2], zoom, 0.50, 0.51, w, h).astype(np.float32)
                mframe = prev_f * (1.0 - blend) + mframe * blend
            elif i >= 94:
                blend = ease_in_out((i - 94) / 6.0)
                next_f = ken_burns_crop(stages[2], zoom, 0.50, 0.51, w, h).astype(np.float32)
                mframe = mframe * (1.0 - blend) + next_f * blend
            frame = np.clip(mframe, 0, 255).astype(np.uint8)
            caption = 'Macro · Frayed fibers over burnt-orange suede'
        elif i < 118:
            t = ease_in_out((i - 100) / 18.0)
            a = ken_burns_crop(stages[2], zoom, 0.50, 0.51, w, h).astype(np.float32)
            b = ken_burns_crop(stages[3], zoom, 0.50, 0.51, w, h).astype(np.float32)
            frame = np.clip(a * (1.0 - t) + b * t, 0, 255).astype(np.uint8)
            caption = '75% · Inner suede core revealed'
        elif i < 136:
            t = ease_in_out((i - 118) / 18.0)
            a = ken_burns_crop(stages[3], zoom, 0.50, 0.51, w, h).astype(np.float32)
            b = ken_burns_crop(stages[4], zoom, 0.50, 0.51, w, h).astype(np.float32)
            frame = np.clip(a * (1.0 - t) + b * t, 0, 255).astype(np.uint8)
            caption = '100% · Solis Peel-01 transformed'
        else:
            frame = ken_burns_crop(stages[4], zoom, 0.50, 0.51, w, h)
            caption = '100% · Solis Peel-01 transformed'

        frame = draw_brand_overlay(frame, caption, opacity=0.95)
        bgr = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)
        if w_webm.isOpened():
            w_webm.write(bgr)
        if w_mp4.isOpened():
            w_mp4.write(bgr)

    w_webm.release()
    w_mp4.release()

    for p in (webm_path, mp4_path):
        sz = os.path.getsize(p) if os.path.exists(p) else 0
        cap = cv2.VideoCapture(p)
        fc = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.release()
        print(f"  Video {os.path.basename(p)}: bytes={sz}, frames={fc}")


if __name__ == '__main__':
    stages, macro = crop_to_aspect_and_save()
    build_video(stages, macro)
    print("Done.")
