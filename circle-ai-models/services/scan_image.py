from __future__ import annotations

import io

from config import MODELS_DIR, NSFW_BLOCK_THRESHOLD, NSFW_MODEL, NSFW_REVIEW_THRESHOLD


def load():
    from transformers import pipeline

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    classifier = pipeline(
        "image-classification",
        model=NSFW_MODEL,
        cache_dir=str(MODELS_DIR),
        device=-1,
    )
    return {"classifier": classifier}


def _score_nsfw(results: list) -> float:
    nsfw_score = 0.0
    for row in results or []:
        label = str(row.get("label", "")).lower()
        score = float(row.get("score") or 0)
        if "nsfw" in label or "porn" in label or "hentai" in label or "explicit" in label:
            nsfw_score = max(nsfw_score, score)
    return nsfw_score


def scan_bytes(bundle, image_bytes: bytes) -> dict:
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    results = bundle["classifier"](img)
    nsfw_score = _score_nsfw(results)
    if nsfw_score >= NSFW_BLOCK_THRESHOLD:
        action = "block"
    elif nsfw_score >= NSFW_REVIEW_THRESHOLD:
        action = "review"
    else:
        action = "allow"
    return {
        "action": action,
        "nsfwScore": round(nsfw_score, 4),
        "labels": results,
    }
