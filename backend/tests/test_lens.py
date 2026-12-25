"""Tests for Sprint B — AI Photo Lens (Gemini Multimodal Vision + PostgreSQL grounding)."""

from unittest.mock import AsyncMock

from app.ai import lens as lens_module

# Minimal valid JPEG, PNG, and WebP headers for binary magic-byte validation tests.
FAKE_JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
FAKE_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00"
FAKE_WEBP = b"RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\x10\x00\x00\x9d\x01\x2a"


def test_lens_status_endpoint(client):
    res = client.get("/api/v1/lens/status")
    assert res.status_code == 200
    body = res.json()
    assert body["max_file_mb"] == 8
    assert "image/jpeg" in body["supported_types"]
    assert "image/png" in body["supported_types"]
    assert "image/webp" in body["supported_types"]


def test_lens_identifies_landmark_and_grounds_db_fees(client, monkeypatch):
    mock_vision = AsyncMock(
        return_value={
            "is_sri_lanka_related": True,
            "category": "landmark",
            "title": "Sigiriya Rock Fortress",
            "sinhala_name": "සීගිරිය",
            "confidence": "high",
            "summary": "An iconic 5th-century rock citadel rising above the Cultural Triangle jungle.",
            "cultural_context": "Built by King Kashyapa I, famous for its Mirror Wall, Lion Gate paws, and frescoes.",
            "practical_tips": [
                "Climb at 7:00 AM to beat midday heat.",
                "Wear grippy shoes for the final steep metal stairs.",
                "Carry drinking water and avoid flash photography near frescoes.",
            ],
            "translated_text": None,
            "matched_place_slug": "sigiriya",
            "matched_food_slug": None,
        }
    )
    monkeypatch.setattr(lens_module, "generate_vision_json", mock_vision)

    res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("sigiriya.jpg", FAKE_JPEG, "image/jpeg")},
        data={"mode": "landmark", "question": "What landmark is this?"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["is_sri_lanka_related"] is True
    assert body["category"] == "landmark"
    assert body["title"] == "Sigiriya Rock Fortress"
    assert body["sinhala_name"] == "සීගිරිය"
    assert body["confidence"] == "high"
    # Verify Post-LLM PostgreSQL grounding attached real DB fees, cover image & URL!
    assert body["matched_place"] is not None
    assert body["matched_place"]["slug"] == "sigiriya"
    assert body["matched_place"]["entry_fee_foreign_usd"] == 36.0
    assert body["matched_place"]["cover_image_url"] == "https://example.com/s.jpg"
    assert body["matched_place"]["url"] == "/destinations/sigiriya"
    assert body["matched_food"] is None
    mock_vision.assert_awaited_once()


def test_lens_identifies_food_and_grounds_spice_level(client, monkeypatch):
    mock_vision = AsyncMock(
        return_value={
            "is_sri_lanka_related": True,
            "category": "food",
            "title": "Kottu Roti",
            "sinhala_name": "කොත්තු රොටී",
            "confidence": "high",
            "summary": "A beloved Sri Lankan street-food dish of chopped godamba roti stir-fried with spices, vegetables, and egg or curry.",
            "cultural_context": "Recognizable across Sri Lanka by the rhythmic metallic clanging of twin blades on a hot griddle at night.",
            "practical_tips": [
                "Ask for 'sera aduwen' if you prefer less chili.",
                "Try cheese kottu or chicken kottu fresh off the griddle.",
            ],
            "translated_text": None,
            "matched_place_slug": None,
            "matched_food_slug": "kottu-roti",
        }
    )
    monkeypatch.setattr(lens_module, "generate_vision_json", mock_vision)

    res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("kottu.png", FAKE_PNG, "image/png")},
        data={"mode": "food"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["category"] == "food"
    assert body["matched_food"] is not None
    assert body["matched_food"]["slug"] == "kottu-roti"
    assert body["matched_food"]["spice_level"] == 3
    assert body["matched_food"]["cover_image_url"] == "https://example.com/kottu.jpg"
    assert body["matched_food"]["url"] == "/food"


def test_lens_translates_sinhala_signboard(client, monkeypatch):
    mock_vision = AsyncMock(
        return_value={
            "is_sri_lanka_related": True,
            "category": "signboard",
            "title": "Temple Footwear & Dress Code Notice",
            "sinhala_name": "පාවහන් ගලවා ඇතුළු වන්න",
            "confidence": "high",
            "summary": "A temple entrance sign requesting visitors to remove shoes and hats before entering the sacred precinct.",
            "cultural_context": "Going barefoot inside Buddhist temples and Hindu kovils is a fundamental sign of respect in Sri Lanka.",
            "practical_tips": [
                "Leave shoes at the designated shoe counter (small tip ~LKR 100).",
                "Bring socks if visiting on hot midday stone courtyards.",
            ],
            "translated_text": "Sinhala: 'පාවහන් ගලවා ඇතුළු වන්න' -> English: 'Please remove footwear before entering.'",
            "matched_place_slug": None,
            "matched_food_slug": None,
        }
    )
    monkeypatch.setattr(lens_module, "generate_vision_json", mock_vision)

    res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("sign.webp", FAKE_WEBP, "image/webp")},
        data={"mode": "signboard", "question": "Translate this sign"},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["category"] == "signboard"
    assert "remove footwear" in (body["translated_text"] or "").lower()


def test_lens_rejects_spoofed_non_image_magic_bytes(client):
    res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("fake.jpg", b"<html>not an image</html>", "image/jpeg")},
        data={"mode": "auto"},
    )
    assert res.status_code == 400
    assert "invalid image" in res.json()["detail"].lower()


def test_lens_rejects_empty_and_oversized_uploads(client):
    empty_res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert empty_res.status_code == 400

    oversized_bytes = FAKE_JPEG + (b"\x00" * (8 * 1024 * 1024 + 100))
    big_res = client.post(
        "/api/v1/lens/analyze",
        files={"file": ("huge.jpg", oversized_bytes, "image/jpeg")},
    )
    assert big_res.status_code == 413
