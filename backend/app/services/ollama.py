"""Small local-only Ollama client with bounded generation settings."""

from __future__ import annotations

import json
import os
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
REQUEST_TIMEOUT_SECONDS = 120


class OllamaUnavailableError(RuntimeError):
    """Raised when the required local Ollama service or model is unavailable."""


class OllamaResponseError(RuntimeError):
    """Raised when Ollama returns an unusable response."""


def get_model_status() -> dict[str, str | bool]:
    """Check only the configured local model; no remote service is contacted."""
    try:
        payload = _request_json("/api/tags", None, method="GET")
    except OllamaUnavailableError:
        return {"available": False, "model": OLLAMA_MODEL, "message": "Ollama is not running locally."}
    except OllamaResponseError:
        return {"available": False, "model": OLLAMA_MODEL, "message": "Ollama returned an unexpected response."}

    model_names = {model.get("name") for model in payload.get("models", [])}
    if OLLAMA_MODEL not in model_names:
        return {
            "available": False,
            "model": OLLAMA_MODEL,
            "message": f"Required local model {OLLAMA_MODEL} is not installed.",
        }
    return {"available": True, "model": OLLAMA_MODEL, "message": "Local Qwen model is ready."}


def generate_json(
    *,
    prompt: str,
    schema: dict[str, Any],
    retry_prompt: str | None = None,
    num_ctx: int = 2048,
    num_predict: int = 700,
) -> dict[str, Any]:
    """Ask the configured local model for schema-shaped JSON with bounded output."""
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": retry_prompt or prompt,
        "format": schema,
        "stream": False,
        "keep_alive": "0",
        "options": {"temperature": 0, "num_ctx": num_ctx, "num_predict": num_predict},
    }
    response = _request_json("/api/generate", payload)
    raw_response = response.get("response")
    if not isinstance(raw_response, str):
        raise OllamaResponseError("Local model did not return text.")
    try:
        result = json.loads(raw_response)
    except json.JSONDecodeError as error:
        raise OllamaResponseError("Local model returned malformed JSON.") from error
    if not isinstance(result, dict):
        raise OllamaResponseError("Local model returned JSON in an unexpected shape.")
    return result


def generate_text(*, prompt: str, max_tokens: int = 300) -> str:
    """Generate concise text through the configured local model only."""
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "keep_alive": "0",
        "options": {"temperature": 0, "num_ctx": 2048, "num_predict": max_tokens},
    }
    response = _request_json("/api/generate", payload)
    text = response.get("response")
    if not isinstance(text, str) or not text.strip():
        raise OllamaResponseError("Local model did not return an answer.")
    return text.strip()


def _request_json(path: str, payload: dict[str, Any] | None, method: str = "POST") -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = Request(
        f"{OLLAMA_BASE_URL}{path}",
        data=body,
        method=method,
        headers={"Content-Type": "application/json"} if body is not None else {},
    )
    try:
        with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            return json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        raise OllamaResponseError(f"Ollama rejected the request with HTTP {error.code}.") from error
    except (URLError, TimeoutError) as error:
        raise OllamaUnavailableError("Local Ollama is unavailable. Start Ollama and confirm qwen2.5:3b is installed.") from error
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise OllamaResponseError("Ollama returned an unreadable response.") from error
