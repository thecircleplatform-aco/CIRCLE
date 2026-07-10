from __future__ import annotations

import hashlib
import threading
from collections import OrderedDict

from langdetect import DetectorFactory, detect_langs

from config import MAX_TEXT_CHARS, TRANSLATION_MODEL, MODELS_DIR
from nllb_langs import to_nllb

DetectorFactory.seed = 0

_CACHE_MAX = 6000
_cache: OrderedDict[str, dict] = OrderedDict()
_cache_lock = threading.Lock()


def _cache_key(text: str, target_lang: str) -> str:
    raw = f"{target_lang.strip().lower()}\0{text.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _cache_get(key: str) -> dict | None:
    with _cache_lock:
        hit = _cache.get(key)
        if hit is None:
            return None
        _cache.move_to_end(key)
        return hit


def _cache_set(key: str, value: dict) -> None:
    with _cache_lock:
        _cache[key] = value
        _cache.move_to_end(key)
        while len(_cache) > _CACHE_MAX:
            _cache.popitem(last=False)


def load():
    import os
    import torch
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    threads = max(1, min(4, (os.cpu_count() or 2)))
    torch.set_num_threads(threads)
    tokenizer = AutoTokenizer.from_pretrained(TRANSLATION_MODEL, cache_dir=str(MODELS_DIR))
    model = AutoModelForSeq2SeqLM.from_pretrained(TRANSLATION_MODEL, cache_dir=str(MODELS_DIR))
    model.eval()
    return {"tokenizer": tokenizer, "model": model, "device": torch.device("cpu")}


def detect_source_lang(text: str) -> str:
    sample = text.strip()[:280]
    if not sample:
        return "en"
    if sample.isascii() and len(sample.split()) <= 24:
        return "en"
    try:
        hits = detect_langs(sample)
        if hits:
            return hits[0].lang[:12]
    except Exception:
        pass
    return "en"


def _max_new_tokens(text: str) -> int:
    n = len(text)
    if n <= 40:
        return 48
    if n <= 120:
        return 96
    if n <= 280:
        return 160
    return 256


def translate(bundle, text: str, target_lang: str) -> dict:
    import torch

    q = str(text or "").strip()[:MAX_TEXT_CHARS]
    if not q:
        return {"translatedText": "", "detectedSourceLanguage": None, "cached": False}

    key = _cache_key(q, target_lang)
    cached = _cache_get(key)
    if cached:
        return {**cached, "cached": True}

    detected = detect_source_lang(q)
    src_nllb = to_nllb(detected)
    tgt_nllb = to_nllb(target_lang)

    if src_nllb == tgt_nllb:
        out = {"translatedText": q, "detectedSourceLanguage": detected, "cached": False}
        _cache_set(key, {"translatedText": q, "detectedSourceLanguage": detected})
        return out

    tokenizer = bundle["tokenizer"]
    model = bundle["model"]

    tokenizer.src_lang = src_nllb
    inputs = tokenizer(q, return_tensors="pt", truncation=True, max_length=384)
    if hasattr(tokenizer, "lang_code_to_id") and tgt_nllb in tokenizer.lang_code_to_id:
        forced_bos = tokenizer.lang_code_to_id[tgt_nllb]
    else:
        forced_bos = tokenizer.convert_tokens_to_ids(tgt_nllb)

    with torch.inference_mode():
        outputs = model.generate(
            **inputs,
            forced_bos_token_id=forced_bos,
            max_new_tokens=_max_new_tokens(q),
            num_beams=1,
            do_sample=False,
        )
    translated = tokenizer.batch_decode(outputs, skip_special_tokens=True)[0].strip()
    out = {
        "translatedText": translated or q,
        "detectedSourceLanguage": detected,
        "cached": False,
    }
    _cache_set(key, {"translatedText": out["translatedText"], "detectedSourceLanguage": detected})
    return out
