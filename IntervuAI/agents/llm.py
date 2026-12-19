"""Reusable LLM factory supporting Groq LLM, OpenAI API, and xAI Grok endpoints.

Reads credentials strictly from environment variables loaded via python-dotenv.
No API keys are hardcoded anywhere in the codebase.
"""

from __future__ import annotations

from typing import Optional

import groq
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_groq import ChatGroq
from langchain_openai import ChatOpenAI

from config.settings import get_settings

_PREFERRED_GROQ_MODELS = (
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3-32b",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
)
_EXCLUDED_GROQ_TOKENS = ("whisper", "guard", "tts", "playai", "embed", "rerank")
_resolved_groq_model_cache: dict[str, str] = {}


class LLMConfigurationError(RuntimeError):
    """Raised when no valid API key is present in the environment."""


def _resolve_groq_model(api_key: str, requested_model: str) -> str:
    """Return requested Groq model if accessible, otherwise pick the best active chat model."""
    cache_key = requested_model
    if cache_key in _resolved_groq_model_cache:
        return _resolved_groq_model_cache[cache_key]

    try:
        client = groq.Groq(api_key=api_key)
        available_ids = [m.id for m in client.models.list().data if getattr(m, "id", None)]
    except Exception:
        return requested_model

    if requested_model in available_ids:
        _resolved_groq_model_cache[cache_key] = requested_model
        return requested_model

    for preferred in _PREFERRED_GROQ_MODELS:
        if preferred in available_ids:
            _resolved_groq_model_cache[cache_key] = preferred
            return preferred

    for model_id in available_ids:
        lowered = model_id.lower()
        if not any(tok in lowered for tok in _EXCLUDED_GROQ_TOKENS):
            _resolved_groq_model_cache[cache_key] = model_id
            return model_id

    return requested_model


def get_llm(
    temperature: float = 0.3,
    model_override: Optional[str] = None,
    provider_override: Optional[str] = None,
    json_mode: bool = False,
) -> BaseChatModel:
    """Initialize and return a configured chat model instance.

    Supports:
      - Groq LLM (GROQ_API_KEY) via langchain-groq
      - OpenAI API (OPENAI_API_KEY) via langchain-openai
      - xAI Grok OpenAI-compatible API (GROK_API_KEY + GROK_BASE_URL)
    """
    settings = get_settings()
    provider = (provider_override or settings.resolved_provider()).lower()

    if provider == "groq":
        if not settings.groq_api_key:
            raise LLMConfigurationError(
                "Missing GROQ_API_KEY. Copy .env.example to .env and enter your Groq API key."
            )
        chosen_model = _resolve_groq_model(
            settings.groq_api_key,
            model_override or settings.groq_model,
        )
        model_kwargs = {"response_format": {"type": "json_object"}} if json_mode else {}
        return ChatGroq(
            api_key=settings.groq_api_key,
            model=chosen_model,
            temperature=temperature,
            max_retries=2,
            model_kwargs=model_kwargs,
        )

    if provider == "grok":
        if not settings.grok_api_key:
            raise LLMConfigurationError(
                "Missing GROK_API_KEY. Copy .env.example to .env and enter your Grok API key."
            )
        model_kwargs = {"response_format": {"type": "json_object"}} if json_mode else {}
        return ChatOpenAI(
            api_key=settings.grok_api_key,
            base_url=settings.grok_base_url,
            model=model_override or settings.grok_model,
            temperature=temperature,
            max_retries=2,
            model_kwargs=model_kwargs,
        )

    if provider == "openai":
        if not settings.openai_api_key:
            raise LLMConfigurationError(
                "Missing OPENAI_API_KEY. Copy .env.example to .env and enter your OpenAI API key."
            )
        model_kwargs = {"response_format": {"type": "json_object"}} if json_mode else {}
        return ChatOpenAI(
            api_key=settings.openai_api_key,
            model=model_override or settings.openai_model,
            temperature=temperature,
            max_retries=2,
            model_kwargs=model_kwargs,
        )

    raise LLMConfigurationError(
        f"Unsupported LLM_PROVIDER '{provider}'. Choose 'groq', 'openai', or 'grok' in .env."
    )
