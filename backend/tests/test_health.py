from backend.app.main import health_check


def test_health_returns_expected_readiness_payload() -> None:
    assert health_check() == {"status": "ok", "service": "career-assistant-api"}
