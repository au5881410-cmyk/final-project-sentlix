"""Keep test telemetry local even when the developer has configured providers."""

import socket

import pytest


@pytest.fixture(autouse=True)
def offline_services(monkeypatch):
    from app.assistant import service

    monkeypatch.delenv("SENTINELX_EVALUATION_CSV", raising=False)
    monkeypatch.setattr(service, "_load_env_if_needed", lambda: None)
    monkeypatch.setattr(service, "_RUNTIME_API_KEY", "")
    monkeypatch.setattr(service, "_VALIDATED_KEYS_CACHE", {})
    for name in ("GROQ_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY",
                 "XAI_API_KEY", "OPENAI_API_KEY"):
        monkeypatch.delenv(name, raising=False)

    def unexpected_connection(*args, **kwargs):
        pytest.fail("Unexpected network request. Supply a local fixture for this test.")

    # ASGI tests use in-process transports. Leave the event loop's socketpair intact.
    monkeypatch.setattr(socket, "getaddrinfo", unexpected_connection)
    monkeypatch.setattr(socket.socket, "connect", unexpected_connection)
    monkeypatch.setattr(socket.socket, "connect_ex", unexpected_connection)


@pytest.fixture
def assistant_http_fallback(monkeypatch):
    """Exercise the mocked HTTP transport without first using the live SDK."""
    def offline_sdk(**kwargs):
        raise ConnectionError("SDK offline for the HTTP fallback test")

    monkeypatch.setattr("google.genai.Client", offline_sdk)
