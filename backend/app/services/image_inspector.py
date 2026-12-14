"""Lightweight barrier evidence image upload and deterministic Pillow visual inspection."""

from __future__ import annotations

import hashlib
import io
import uuid
from pathlib import Path
from typing import Any

from PIL import Image, ImageStat, UnidentifiedImageError

from ..config import settings


class InvalidImageError(ValueError):
    """Raised when an uploaded file is not a decodable image."""


def save_and_inspect_barrier_image(filename: str, content: bytes, category: str) -> dict[str, Any]:
    # Validate content BEFORE touching disk: only real PNG/JPEG/WebP images are accepted.
    try:
        with Image.open(io.BytesIO(content)) as probe:
            probe.verify()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise InvalidImageError(
            "Uploaded file is not a valid image. PNG, JPEG, or WebP evidence photos are accepted."
        ) from exc

    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)

    ext = Path(filename).suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp"):
        ext = ".png"
    safe_name = f"barrier_{uuid.uuid4().hex[:10]}{ext}"
    target = upload_root / safe_name
    target.write_bytes(content)

    sha256 = hashlib.sha256(content).hexdigest()[:16]

    analysis: dict[str, Any] = {
        "sha256_prefix": sha256,
        "file_size_kb": round(len(content) / 1024.0, 1),
        "inspection_mode": "lightweight_pillow_heuristic",
        "human_verification_required": True,
    }

    try:
        with Image.open(target) as img:
            rgb = img.convert("RGB")
            w, h = rgb.size
            stat = ImageStat.Stat(rgb)
            mean_luma = sum(stat.mean) / 3.0
            contrast = sum(stat.stddev) / 3.0
            analysis.update(
                {
                    "dimensions": f"{w}x{h}",
                    "mean_brightness": round(mean_luma, 1),
                    "contrast_score": round(contrast, 1),
                    "clarity_grade": "usable" if (w >= 120 and contrast >= 12.0) else "low_detail",
                    "suggested_tag": category,
                    "note": (
                        "Photo attached with sufficient contrast for community/authority review."
                        if contrast >= 12.0
                        else "Low contrast or small image; field verification recommended."
                    ),
                }
            )
    except Exception:
        analysis.update(
            {
                "clarity_grade": "unreadable",
                "note": "Image saved but pixel analysis failed; manual check required.",
            }
        )

    return {
        "image_path": f"/uploads/{safe_name}",
        "image_analysis": analysis,
    }
