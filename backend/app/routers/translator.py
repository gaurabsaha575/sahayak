from fastapi import APIRouter, Depends

from app.models.schemas import TranslateRequest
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
