from __future__ import annotations

import json
import re

from config import ALGORITHM_MODEL, ALLOWED_DROP_TOPICS, MAX_TEXT_CHARS, MODELS_DIR


def load():
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    tokenizer = AutoTokenizer.from_pretrained(ALGORITHM_MODEL, cache_dir=str(MODELS_DIR))
    model = AutoModelForCausalLM.from_pretrained(
        ALGORITHM_MODEL,
        cache_dir=str(MODELS_DIR),
        torch_dtype=torch.float32,
    )
    model.eval()
    return {"tokenizer": tokenizer, "model": model, "device": torch.device("cpu")}


def _extract_json(raw: str) -> dict:
    text = str(raw or "").strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text, re.I)
    if fence:
        text = fence.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        text = text[start : end + 1]
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _generate(bundle, system: str, user: str, max_new_tokens: int = 320) -> str:
    import torch

    tokenizer = bundle["tokenizer"]
    model = bundle["model"]
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]
    if hasattr(tokenizer, "apply_chat_template"):
        prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    else:
        prompt = f"System: {system}\nUser: {user}\nAssistant:"

    inputs = tokenizer(prompt, return_tensors="pt", truncation=True, max_length=2048)
    with torch.no_grad():
        out = model.generate(
            **inputs,
            max_new_tokens=max_new_tokens,
            do_sample=False,
            temperature=0.1,
            pad_token_id=tokenizer.eos_token_id,
        )
    gen = out[0][inputs["input_ids"].shape[-1] :]
    return tokenizer.decode(gen, skip_special_tokens=True).strip()


def tag_drop(bundle, text: str, circle_slug: str | None = None) -> dict:
    caption = str(text or "").strip()[:MAX_TEXT_CHARS]
    topics_allowed = ", ".join(ALLOWED_DROP_TOPICS)
    system = (
        "You classify social posts. Reply with ONLY valid JSON: "
        '{"topics":["topic1","topic2"]}. '
        f"Pick 1-3 topics from this list only: {topics_allowed}."
    )
    user = f"Circle slug: {circle_slug or 'general'}\nCaption:\n{caption or '(empty)'}"
    raw = _generate(bundle, system, user, max_new_tokens=120)
    parsed = _extract_json(raw)
    topics_raw = parsed.get("topics") if isinstance(parsed.get("topics"), list) else []
    topics = []
    for t in topics_raw:
        slug = re.sub(r"[^a-z0-9_-]", "", str(t).lower())[:24]
        if slug in ALLOWED_DROP_TOPICS and slug not in topics:
            topics.append(slug)
    if not topics:
        topics = ["general"]
    return {"topics": topics[:3], "raw": raw}


def suggest_audience(bundle, caption: str, tags: list[str] | None = None, topics: list[str] | None = None) -> dict:
    caption_trim = str(caption or "").strip()[:600]
    tag_list = tags or []
    topic_list = topics or []
    system = (
        "You help creators pick an audience for a post. "
        "Reply with ONLY valid JSON keys: "
        "suggestedMode (promote|restrict), interestTags (array), languages (array), "
        "countries (array), genders (array), ageMin, ageMax, activity, rationale."
    )
    user = (
        f"Caption: {caption_trim}\n"
        f"Hashtags: {', '.join(tag_list) or 'none'}\n"
        f"Topics: {', '.join(topic_list) or 'general'}"
    )
    raw = _generate(bundle, system, user, max_new_tokens=280)
    parsed = _extract_json(raw)
    mode = parsed.get("suggestedMode")
    if mode not in ("promote", "restrict"):
        mode = "promote"
    rationale = str(parsed.get("rationale") or "Matched interest tags from your caption.").strip()[:280]
    return {
        "suggestedMode": mode,
        "interestTags": parsed.get("interestTags") if isinstance(parsed.get("interestTags"), list) else tag_list,
        "languages": parsed.get("languages") if isinstance(parsed.get("languages"), list) else [],
        "countries": parsed.get("countries") if isinstance(parsed.get("countries"), list) else [],
        "genders": parsed.get("genders") if isinstance(parsed.get("genders"), list) else [],
        "ageMin": parsed.get("ageMin"),
        "ageMax": parsed.get("ageMax"),
        "activity": parsed.get("activity"),
        "rationale": rationale,
        "raw": raw,
    }
