"""Voice service for speech-to-text transcription and AI text-to-speech playback."""

from __future__ import annotations

import io
from typing import Optional, Tuple

from gtts import gTTS
import speech_recognition as sr


def transcribe_audio_bytes(audio_bytes: bytes, language: str = "en-US") -> Tuple[Optional[str], Optional[str]]:
    """Convert recorded WAV audio bytes to text via SpeechRecognition.

    Returns (transcript_text, error_message).
    """
    if not audio_bytes:
        return None, "No audio data received. Please record again or use text input."

    recognizer = sr.Recognizer()
    try:
        with sr.AudioFile(io.BytesIO(audio_bytes)) as source:
            audio_data = recognizer.record(source)
        text = recognizer.recognize_google(audio_data, language=language)
        return text.strip(), None
    except sr.UnknownValueError:
        return None, "Could not understand the audio clearly. Please speak closer to the mic or type your answer."
    except sr.RequestError as exc:
        return None, f"Speech recognition service unavailable ({exc}). Please use the text input fallback."
    except Exception as exc:
        return None, f"Audio format error ({exc}). Please ensure WAV recording or switch to text input."


def synthesize_speech_mp3(text: str, lang: str = "en") -> Optional[bytes]:
    """Generate MP3 speech audio bytes for the AI interviewer's prompt using gTTS."""
    cleaned = (text or "").strip()
    if not cleaned:
        return None
    try:
        buffer = io.BytesIO()
        tts = gTTS(text=cleaned, lang=lang, slow=False)
        tts.write_to_fp(buffer)
        buffer.seek(0)
        return buffer.read()
    except Exception:
        return None
