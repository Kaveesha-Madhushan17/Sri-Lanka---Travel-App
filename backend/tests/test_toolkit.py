"""Sprint D tests: Live currency rates (caching + fallback) and English<->Sinhala/Tamil translator."""

from app.ai import llm
from app.services import toolkit_service


def test_toolkit_rates_live_and_cached(client, monkeypatch):
    toolkit_service.clear_rates_cache()
    calls = {"count": 0}

    async def fake_fetch():
        calls["count"] += 1
        return {"USD": 1.0, "LKR": 298.5, "EUR": 0.91, "GBP": 0.78}

    monkeypatch.setattr(toolkit_service, "_fetch_live_usd_rates", fake_fetch)

    res1 = client.get("/api/v1/toolkit/rates")
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["base"] == "USD"
    assert d1["source"] == "live_api"
    assert d1["cached"] is False
    assert d1["rates"]["LKR"] == 298.5
    assert calls["count"] == 1

    # Second call within TTL must hit in-memory cache (no second upstream call)
    res2 = client.get("/api/v1/toolkit/rates")
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["cached"] is True
    assert d2["rates"]["LKR"] == 298.5
    assert calls["count"] == 1


def test_toolkit_rates_graceful_fallback(client, monkeypatch):
    toolkit_service.clear_rates_cache()

    async def fake_fail():
        return None

    monkeypatch.setattr(toolkit_service, "_fetch_live_usd_rates", fake_fail)

    res = client.get("/api/v1/toolkit/rates")
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "fallback"
    assert data["rates"]["USD"] == 1.0
    assert data["rates"]["LKR"] == 300.0
    assert data["rates"]["EUR"] > 0
    assert data["rates"]["GBP"] > 0


def test_toolkit_translate_english_to_sinhala(client, monkeypatch):
    async def fake_generate_json(system_prompt: str, user_prompt: str):
        assert "tuktuk" in user_prompt
        return {
            "source_lang_detected": "en",
            "translated_text": "කොළඹ කොටුවට කීයද?",
            "phonetic_pronunciation": "Ko-lam-ba Ko-tu-wa-ta kee-ya-da?",
            "polite_form": "අයියේ, කොළඹ කොටුවට කීයද?",
            "cultural_note": "Calling a tuk-tuk driver 'Aiyye' (older brother) is warm and polite.",
        }

    monkeypatch.setattr(llm, "generate_json", fake_generate_json)

    res = client.post(
        "/api/v1/toolkit/translate",
        json={
            "text": "How much to Colombo Fort?",
            "source_lang": "en",
            "target_lang": "si",
            "context": "tuktuk",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source_lang_detected"] == "en"
    assert body["target_lang"] == "si"
    assert body["speech_locale"] == "si-LK"
    assert "කොළඹ" in body["translated_text"]
    assert "Ko-lam-ba" in body["phonetic_pronunciation"]
    assert body["polite_form"] is not None


def test_toolkit_translate_rejects_empty_text(client):
    res = client.post(
        "/api/v1/toolkit/translate",
        json={"text": "", "target_lang": "ta"},
    )
    assert res.status_code == 422
