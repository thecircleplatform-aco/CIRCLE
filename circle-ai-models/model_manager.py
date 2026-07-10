"""Lazy-load one model family at a time to keep RAM down on weak CPUs."""

from __future__ import annotations

import threading
from typing import Any

_lock = threading.Lock()
_translation: Any = None
_algorithm: Any = None
_nsfw: Any = None


def get_translation_bundle():
    global _translation
    with _lock:
        if _translation is None:
            from services import translate as translate_svc

            _translation = translate_svc.load()
        return _translation


def get_algorithm_bundle():
    global _algorithm
    with _lock:
        if _algorithm is None:
            from services import algorithm as algorithm_svc

            _algorithm = algorithm_svc.load()
        return _algorithm


def get_nsfw_bundle():
    global _nsfw
    with _lock:
        if _nsfw is None:
            from services import scan_image as scan_image_svc

            _nsfw = scan_image_svc.load()
        return _nsfw


def status() -> dict:
    return {
        "translationLoaded": _translation is not None,
        "algorithmLoaded": _algorithm is not None,
        "nsfwLoaded": _nsfw is not None,
    }
