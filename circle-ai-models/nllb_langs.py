"""Map short BCP-47 tags to NLLB-200 language codes."""

NLLB_BY_SHORT = {
    "en": "eng_Latn",
    "hi": "hin_Deva",
    "es": "spa_Latn",
    "fr": "fra_Latn",
    "de": "deu_Latn",
    "pt": "por_Latn",
    "ru": "rus_Cyrl",
    "zh": "zho_Hans",
    "zh-cn": "zho_Hans",
    "zh-tw": "zho_Hant",
    "ja": "jpn_Jpan",
    "ko": "kor_Hang",
    "ar": "arb_Arab",
    "bn": "ben_Beng",
    "ta": "tam_Taml",
    "te": "tel_Telu",
    "mr": "mar_Deva",
    "ur": "urd_Arab",
    "id": "ind_Latn",
    "vi": "vie_Latn",
    "th": "tha_Thai",
    "tr": "tur_Latn",
    "it": "ita_Latn",
    "nl": "nld_Latn",
    "pl": "pol_Latn",
    "uk": "ukr_Cyrl",
    "fa": "pes_Arab",
    "sw": "swh_Latn",
    "ms": "zsm_Latn",
    "fil": "fil_Latn",
    "si": "sin_Sinh",
}


def to_nllb(code: str) -> str:
    raw = str(code or "en").strip().lower().replace("_", "-")
    if raw in NLLB_BY_SHORT:
        return NLLB_BY_SHORT[raw]
    base = raw.split("-")[0]
    return NLLB_BY_SHORT.get(base, "eng_Latn")
