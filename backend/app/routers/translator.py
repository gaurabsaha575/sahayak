from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from app.models.schemas import TranslateRequest, TtsRequest
from app.services import translator
from app.services.security import get_current_user

router = APIRouter(prefix="/translator", tags=["translator"], dependencies=[Depends(get_current_user)])


@router.get("/phrases")
def list_phrases():
    return {
        "languages": translator.LANGUAGE_META,
        "phrases": translator.PHRASE_BANK,
    }


@router.post("/translate")
def translate(req: TranslateRequest):
    return translator.translate_text(req.text, req.source_lang, req.target_lang)


@router.post("/tts")
async def tts(req: TtsRequest):
    audio = await translator.synthesize_tts_async(req.text, req.lang)
    if not audio:
        raise HTTPException(503, "Cloud TTS unavailable")
    return Response(content=audio, media_type="audio/mpeg")
