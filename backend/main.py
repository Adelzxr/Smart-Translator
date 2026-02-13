from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel
import google.generativeai as genai
import edge_tts
import asyncio
import io
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# ── App Setup ──────────────────────────────────────────────
app = FastAPI(title="VoiceTravel API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Gemini Setup ───────────────────────────────────────────
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY not found in environment variables")
genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel("gemini-2.0-flash-001")

# ── Language Configuration ─────────────────────────────────
LANGUAGES = {
    "ar": {
        "name": "Arabic",
        "voice": "ar-SA-HamedNeural",
        "speech_code": "ar-SA",
    },
    "en": {
        "name": "English",
        "voice": "en-US-GuyNeural",
        "speech_code": "en-US",
    },
    "es": {
        "name": "Spanish",
        "voice": "es-ES-AlvaroNeural",
        "speech_code": "es-ES",
    },
}

# ── Request Models ─────────────────────────────────────────
class TranslateRequest(BaseModel):
    text: str
    source_lang: str
    target_lang: str


class TTSRequest(BaseModel):
    text: str
    lang: str


# ── Endpoints ──────────────────────────────────────────────
@app.post("/api/translate")
async def translate(req: TranslateRequest):
    source = LANGUAGES.get(req.source_lang)
    target = LANGUAGES.get(req.target_lang)

    if not source or not target:
        raise HTTPException(status_code=400, detail="Unsupported language")

    if req.source_lang == req.target_lang:
        return {
            "translated_text": req.text,
            "source_lang": req.source_lang,
            "target_lang": req.target_lang,
        }

    prompt = f"""You are an expert multilingual travel translator with deep understanding of cultural nuances, idioms, regional dialects, slang, and colloquial expressions.

Translate the following text from {source['name']} to {target['name']}.

CRITICAL TRANSLATION RULES:
1. Understand the DEEP MEANING and INTENT behind the words — never do word-by-word translation.
2. Adapt idioms, proverbs, and cultural expressions to their natural equivalents in the target language.
3. If the speaker uses informal, slang, or dialectal speech, translate to equally natural and informal speech in the target language.
4. Preserve the emotional tone: urgency, politeness, friendliness, frustration, humor.
5. For travel-related phrases (asking directions, ordering food, shopping, emergencies, hotel check-in), use the most commonly understood and natural phrasing that a local would use.
6. Recognize and adapt regional accent patterns and dialect markers.
7. Make the translation sound exactly like a native speaker would naturally say it in a real conversation.
8. ONLY return the translated text. No explanations, no notes, no alternatives, no quotation marks.

Text to translate:
\"\"\"{req.text}\"\"\"

Translation:"""

    try:
        response = model.generate_content(prompt)
        translated = response.text.strip().strip('"').strip("'").strip('"').strip('"')
        return {
            "translated_text": translated,
            "source_lang": req.source_lang,
            "target_lang": req.target_lang,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Translation failed: {str(e)}")


@app.post("/api/tts")
async def text_to_speech(req: TTSRequest):
    lang_info = LANGUAGES.get(req.lang)
    if not lang_info:
        raise HTTPException(status_code=400, detail="Unsupported language")

    try:
        communicate = edge_tts.Communicate(req.text, lang_info["voice"])
        audio_buffer = io.BytesIO()

        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_buffer.write(chunk["data"])

        audio_buffer.seek(0)
        audio_bytes = audio_buffer.read()

        if not audio_bytes:
            raise HTTPException(status_code=500, detail="No audio generated")

        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={"Content-Disposition": "inline; filename=speech.mp3"},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS failed: {str(e)}")


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "languages": list(LANGUAGES.keys())}


# ── Run ────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
