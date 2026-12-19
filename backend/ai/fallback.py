import httpx
import asyncio
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models import AIConfig

logger = logging.getLogger("ai.fallback")


# OpenAI-compatible chat-completions endpoints for free-tier providers.
# Verified Oct 2026 (docs + live probes where possible).
_OPENAI_COMPAT_URLS = {
    "groq": "https://api.groq.com/openai/v1/chat/completions",
    "cerebras": "https://api.cerebras.ai/v1/chat/completions",
    "mistral": "https://api.mistral.ai/v1/chat/completions",
    "cohere": "https://api.cohere.com/compatibility/v1/chat/completions",
    "xai": "https://api.x.ai/v1/chat/completions",
    "pollinations": "https://text.pollinations.ai/openai",
}


def _is_token_error(e: Exception) -> bool:
    msg = str(e).lower()
    return any(kw in msg for kw in ("413", "tokens_limit", "too large", "token limit", "content_length", "429", "rate limit"))


def _is_retryable(e: Exception) -> bool:
    msg = str(e).lower()
    if _is_token_error(e):
        return False
    if any(kw in msg for kw in ("401", "403", "invalid api key", "unauthorized", "not found")):
        return False
    return True


async def query_llm_api(provider: str, model: str, api_key: str, prompt: str, max_tokens: int = 500) -> str:
    # Pollinations anonymous tier needs no key (verified live Oct 2026).
    if not api_key and provider != "pollinations":
        raise ValueError(f"API key missing for provider {provider}")

    async with httpx.AsyncClient(timeout=30) as client:
        if provider == "openrouter":
            url = "https://openrouter.ai/api/v1/chat/completions"
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            payload = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"] or ""

        elif provider in ("github", "azure"):
            url = "https://models.inference.ai.azure.com/chat/completions"
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            payload = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"] or ""

        elif provider == "openai":
            url = "https://api.openai.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
            payload = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"] or ""

        elif provider == "anthropic":
            url = "https://api.anthropic.com/v1/messages"
            headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01", "Content-Type": "application/json"}
            payload = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["content"][0]["text"] or ""

        elif provider == "google":
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            headers = {"Content-Type": "application/json"}
            payload = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"maxOutputTokens": max_tokens}}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["candidates"][0]["content"]["parts"][0]["text"] or ""

        elif provider in _OPENAI_COMPAT_URLS:
            url = _OPENAI_COMPAT_URLS[provider]
            headers = {"Content-Type": "application/json"}
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"
            effective_model = model
            if provider == "pollinations" and model in ("openai", "openai-fast", "gpt-oss-20b", "ovh-reasoning"):
                # Verified Dec 2026: those aliases now resolve to a broken
                # "gpt-6-luna:classic" route (HTTP 400); "gpt-oss" is the
                # alias whose POST route still validates.
                effective_model = "gpt-oss"
            payload = {"model": effective_model, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"] or ""

        else:
            raise ValueError(f"Unsupported provider: {provider}")


async def query_with_fallback(prompt: str, db: AsyncSession, max_tokens: int = 500) -> str:
    result = await db.execute(select(AIConfig))
    all_configs = result.scalars().all()
    if not all_configs:
        logger.warning("query_with_fallback: no AIConfig rows -> returning canned fallback text")
        return "I would be happy to help with your project. Let me know if you'd like to discuss further!"

    sorted_configs = sorted(all_configs, key=lambda c: (not c.is_primary, c.provider not in ("github", "azure")))

    exhausted_providers: set[str] = set()
    last_error = None

    for config in sorted_configs:
        model_id = f"{config.provider}/{config.model}"

        if model_id in exhausted_providers:
            continue

        try:
            logger.info("query_with_fallback: trying %s (max_tokens=%s)", model_id, max_tokens)
            return await query_llm_api(config.provider, config.model, config.api_key, prompt, max_tokens=max_tokens)
        except Exception as e:
            last_error = e
            logger.warning("query_with_fallback: %s failed: %s", model_id, str(e)[:200])
            if _is_token_error(e):
                exhausted_providers.add(model_id)
            if _is_retryable(e):
                await asyncio.sleep(1)

    logger.error(
        "query_with_fallback: ALL %d config(s) failed (last: %s) -> returning canned fallback text",
        len(sorted_configs),
        last_error,
    )
    return "I would be happy to help with your project. Let me know if you'd like to discuss further!"
