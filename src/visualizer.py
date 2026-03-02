import re
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def _load_font(size: int) -> ImageFont.FreeTypeFont:
    """Try common system fonts; fall back to Pillow default."""
    candidates = [
        "arial.ttf",
        "Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/TTF/DejaVuSans.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except (IOError, OSError):
            continue
    # Pillow >= 10.0 supports size parameter on load_default
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


class Visualizer:
    def __init__(self, screenshot_path: str, events: list):
        self.screenshot_path = screenshot_path
        self.events = events

    def render(self, output_path: str):
        image = Image.open(self.screenshot_path).convert("RGBA")
        draw = ImageDraw.Draw(image)

        # Parse start datetime from filename (e.g. 20240101_120000_base.png)
        stem = Path(self.screenshot_path).stem  # e.g. "20240101_120000_base"
        m = re.search(r"(\d{8}_\d{6})", stem)
        if m:
            try:
                start_dt = datetime.strptime(m.group(1), "%Y%m%d_%H%M%S")
            except ValueError:
                start_dt = datetime.now()
        else:
            start_dt = datetime.now()

        # Total duration from last event timestamp
        if self.events:
            duration = max(e["timestamp"] for e in self.events)
        else:
            duration = 0.0

        # ── 1. Mouse move trajectory ──────────────────────────────────────
        move_events = [e for e in self.events if e["type"] == "mouse_move"]
        if len(move_events) > 1:
            points = [(e["data"]["x"], e["data"]["y"]) for e in move_events]
            if len(points) > 500:
                step = (len(points) - 1) / 499
                points = [points[round(i * step)] for i in range(500)]
            draw.line(points, fill=(70, 130, 180), width=2)

        # ── 2. Mouse clicks ───────────────────────────────────────────────
        font_click = _load_font(14)
        click_events = [e for e in self.events if e["type"] == "mouse_click"]
        for e in click_events:
            x, y = e["data"]["x"], e["data"]["y"]
            r = 12
            draw.ellipse(
                [(x - r, y - r), (x + r, y + r)],
                outline=(220, 50, 50),
                width=2,
            )
            label = "L" if e["data"]["button"] == "left" else "R"
            # Center text inside circle
            try:
                bbox = draw.textbbox((0, 0), label, font=font_click)
                tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            except AttributeError:
                tw, th = draw.textsize(label, font=font_click)
            draw.text(
                (x - tw / 2, y - th / 2),
                label,
                fill=(255, 255, 255),
                font=font_click,
            )

        # ── 3. Keyboard panel (top-right) ─────────────────────────────────
        font_kbd = _load_font(13)
        key_events = [e for e in self.events if e["type"] == "key_press"]
        key_lines = [f"+{e['timestamp']:.1f}s [{e['data']['key']}]" for e in key_events]
        key_lines = key_lines[-30:]  # keep last 30

        panel_w = 300
        line_h = 18
        padding = 8
        panel_h = padding * 2 + len(key_lines) * line_h

        img_w, img_h = image.size
        panel_x = img_w - panel_w
        panel_y = 0

        overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
        ov_draw = ImageDraw.Draw(overlay)
        ov_draw.rectangle(
            [(panel_x, panel_y), (img_w, panel_y + panel_h)],
            fill=(0, 0, 0, 180),
        )
        image = Image.alpha_composite(image, overlay)
        draw = ImageDraw.Draw(image)

        for i, line in enumerate(key_lines):
            draw.text(
                (panel_x + padding, panel_y + padding + i * line_h),
                line,
                fill=(255, 255, 255),
                font=font_kbd,
            )

        # ── 4. Info bar (top-left) ────────────────────────────────────────
        font_info = _load_font(13)
        info_lines = [
            f"Start: {start_dt.strftime('%Y-%m-%d %H:%M:%S')}",
            f"Duration: {duration:.1f}s",
        ]
        bar_w = 260
        bar_h = padding * 2 + len(info_lines) * line_h

        overlay2 = Image.new("RGBA", image.size, (0, 0, 0, 0))
        ov2_draw = ImageDraw.Draw(overlay2)
        ov2_draw.rectangle([(0, 0), (bar_w, bar_h)], fill=(0, 0, 0, 180))
        image = Image.alpha_composite(image, overlay2)
        draw = ImageDraw.Draw(image)

        for i, line in enumerate(info_lines):
            draw.text(
                (padding, padding + i * line_h),
                line,
                fill=(255, 255, 255),
                font=font_info,
            )

        # ── Save ──────────────────────────────────────────────────────────
        image.convert("RGB").save(output_path)
