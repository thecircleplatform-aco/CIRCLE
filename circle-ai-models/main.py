from __future__ import annotations

import base64

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

import model_manager
from config import HOST, PORT

app = FastAPI(title="Circle AI Models", version="1.0.0")


@app.on_event("startup")
def preload_translation_model():
    """Warm NLLB in background so first chat translate is not model-load + infer."""
    import threading

    def _warm():
        try:
            model_manager.get_translation_bundle()
            print("[circle-ai-models] translation model ready", flush=True)
        except Exception as e:
            print(f"[circle-ai-models] translation preload failed: {e}", flush=True)

    threading.Thread(target=_warm, name="preload-nllb", daemon=True).start()


class TranslateBody(BaseModel):
    text: str = ""
    targetLang: str = "en"


class TagDropBody(BaseModel):
    text: str = ""
    circleSlug: str | None = None


class SuggestAudienceBody(BaseModel):
    caption: str = ""
    tags: list[str] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)


class ScanImageBody(BaseModel):
    imageUrl: str | None = None
    imageBase64: str | None = None


@app.get("/health")
def health():
    return {"ok": True, "service": "circle-ai-models", **model_manager.status()}


@app.post("/translate")
def translate_route(body: TranslateBody):
    try:
        bundle = model_manager.get_translation_bundle()
        from services import translate as translate_svc

        out = translate_svc.translate(bundle, body.text, body.targetLang)
        return {"ok": True, **out}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/tag-drop")
def tag_drop_route(body: TagDropBody):
    try:
        bundle = model_manager.get_algorithm_bundle()
        from services import algorithm as algorithm_svc

        out = algorithm_svc.tag_drop(bundle, body.text, body.circleSlug)
        return {"ok": True, **out}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/suggest-audience")
def suggest_audience_route(body: SuggestAudienceBody):
    try:
        bundle = model_manager.get_algorithm_bundle()
        from services import algorithm as algorithm_svc

        out = algorithm_svc.suggest_audience(bundle, body.caption, body.tags, body.topics)
        return {"ok": True, **out}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/scan-image")
def scan_image_route(body: ScanImageBody):
    try:
        image_bytes = None
        if body.imageBase64:
            raw = body.imageBase64
            if "," in raw[:80]:
                raw = raw.split(",", 1)[1]
            image_bytes = base64.b64decode(raw)
        elif body.imageUrl:
            with httpx.Client(timeout=20.0, follow_redirects=True) as client:
                res = client.get(body.imageUrl)
                res.raise_for_status()
                image_bytes = res.content
        if not image_bytes:
            raise HTTPException(status_code=400, detail="imageUrl_or_imageBase64_required")

        bundle = model_manager.get_nsfw_bundle()
        from services import scan_image as scan_image_svc

        out = scan_image_svc.scan_bytes(bundle, image_bytes)
        return {"ok": True, **out}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=HOST, port=PORT, reload=False)
