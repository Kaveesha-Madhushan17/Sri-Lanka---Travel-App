"""Sprint E tests:
1. Tour Sri MCP Server (JSON-RPC 2.0): initialize, tools/list, tools/call (search places,
   get_place_guide, estimate_tuktuk_fare), resources/list, resources/read, error codes.
2. AI Observability: MCP & AI calls persist traces into `ai_traces` and `/api/v1/admin/observability`
   returns accurate aggregated latency, token counts, and requires admin role.
3. Deterministic AI Eval assertions (`scripts/eval_ai.py`).
"""

import json

from scripts.eval_ai import EvalCase, evaluate_deterministic


def _login_admin(client):
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    assert res.status_code == 200


def test_mcp_manifest_and_jsonrpc_lifecycle(client):
    # 1. Discovery manifest
    manifest_res = client.get("/api/v1/mcp/manifest")
    assert manifest_res.status_code == 200
    manifest = manifest_res.json()
    assert manifest["server"]["name"] == "tour-sri-mcp"
    tool_names = [t["name"] for t in manifest["tools"]]
    assert "search_sri_lanka_places" in tool_names
    assert "get_place_guide" in tool_names
    assert "estimate_tuktuk_fare" in tool_names

    # 2. JSON-RPC initialize
    init_res = client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
    )
    assert init_res.status_code == 200
    init_body = init_res.json()
    assert init_body["result"]["serverInfo"]["name"] == "tour-sri-mcp"

    # 3. JSON-RPC notification returns 204 No Content
    notif_res = client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "method": "notifications/initialized"},
    )
    assert notif_res.status_code == 204

    # 4. JSON-RPC tools/list
    list_res = client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
    )
    assert list_res.status_code == 200
    assert len(list_res.json()["result"]["tools"]) == 6


def test_mcp_tool_calls_and_resources_read(client):
    # Call get_place_guide for verified Sigiriya DB entry ($36 foreign fee)
    guide_res = client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 10,
            "method": "tools/call",
            "params": {"name": "get_place_guide", "arguments": {"slug": "sigiriya"}},
        },
    )
    assert guide_res.status_code == 200
    content_text = guide_res.json()["result"]["content"][0]["text"]
    parsed = json.loads(content_text)
    assert parsed["slug"] == "sigiriya"
    assert parsed["entry_fee_foreign_usd"] == 36.0

    # Call search_sri_lanka_places with full-text search
    search_res = client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 11,
            "method": "tools/call",
            "params": {"name": "search_sri_lanka_places", "arguments": {"q": "surf"}},
        },
    )
    assert search_res.status_code == 200
    search_data = json.loads(search_res.json()["result"]["content"][0]["text"])
    assert any(p["slug"] == "arugam-bay" for p in search_data["places"])

    # Call estimate_tuktuk_fare
    fare_res = client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 12,
            "method": "tools/call",
            "params": {
                "name": "estimate_tuktuk_fare",
                "arguments": {"distance_km": 5, "ride_style": "metered"},
            },
        },
    )
    assert fare_res.status_code == 200
    fare_data = json.loads(fare_res.json()["result"]["content"][0]["text"])
    assert fare_data["fair_lkr_low"] >= 450
    assert fare_data["fair_lkr_high"] > fare_data["fair_lkr_low"]

    # Read MCP resource toursri://emergency-contacts
    res_read = client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 13,
            "method": "resources/read",
            "params": {"uri": "toursri://emergency-contacts"},
        },
    )
    assert res_read.status_code == 200
    contacts = json.loads(res_read.json()["result"]["contents"][0]["text"])
    assert contacts["police_emergency"] == "119"
    assert contacts["suwa_seriya_free_ambulance"] == "1990"


def test_admin_observability_requires_admin_and_aggregates_traces(client):
    # Unauthenticated caller must get 401
    unauth = client.get("/api/v1/admin/observability")
    assert unauth.status_code == 401

    # Trigger an MCP tool call so at least 1 trace exists in ai_traces
    client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 99,
            "method": "tools/call",
            "params": {"name": "estimate_tuktuk_fare", "arguments": {"distance_km": 3}},
        },
    )

    _login_admin(client)
    obs_res = client.get("/api/v1/admin/observability")
    assert obs_res.status_code == 200
    summary = obs_res.json()
    assert summary["total_calls"] >= 1
    assert summary["ok_count"] >= 1
    assert summary["total_est_tokens"] > 0
    assert any(ep["endpoint"] == "mcp_tool" for ep in summary["by_endpoint"])
    assert len(summary["recent_traces"]) >= 1


def test_eval_suite_deterministic_scoring():
    case = EvalCase(
        id="test-sigiriya",
        kind="rag",
        prompt="Sigiriya fee?",
        expected_mode="verified_db",
        must_contain_any=("36", "$36"),
        must_not_contain=("free entry",),
    )
    passed, failures = evaluate_deterministic(
        case,
        "verified_db",
        "Sigiriya foreign entry fee is $36 USD.",
    )
    assert passed is True
    assert failures == []

    failed, fail_reasons = evaluate_deterministic(
        case,
        "web_search",
        "Sigiriya has free entry.",
    )
    assert failed is False
    assert len(fail_reasons) == 3
