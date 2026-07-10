import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODELS_DIR = Path(os.environ.get("CIRCLE_AI_MODELS_DIR", ROOT / "models" / "cache"))

TRANSLATION_MODEL = os.environ.get(
    "CIRCLE_AI_TRANSLATION_MODEL", "facebook/nllb-200-distilled-600M"
)
ALGORITHM_MODEL = os.environ.get("CIRCLE_AI_ALGORITHM_MODEL", "Qwen/Qwen2.5-0.5B-Instruct")
NSFW_MODEL = os.environ.get("CIRCLE_AI_NSFW_MODEL", "Falconsai/nsfw_image_detection")

HOST = os.environ.get("CIRCLE_AI_HOST", "127.0.0.1")
PORT = int(os.environ.get("CIRCLE_AI_PORT", "8000"))

MAX_TEXT_CHARS = int(os.environ.get("CIRCLE_AI_MAX_TEXT_CHARS", "5000"))
NSFW_BLOCK_THRESHOLD = float(os.environ.get("CIRCLE_AI_NSFW_BLOCK", "0.85"))
NSFW_REVIEW_THRESHOLD = float(os.environ.get("CIRCLE_AI_NSFW_REVIEW", "0.6"))

ALLOWED_DROP_TOPICS = [
    "music",
    "gaming",
    "study",
    "ai",
    "funny",
    "news",
    "sports",
    "tech",
    "art",
    "health",
    "general",
]
