"""Sprint E HTTP MCP endpoints:
- GET  /api/v1/mcp/manifest -> Discover Tour Sri MCP tools, resources, and client config snippets.
- POST /api/v1/mcp          -> Streamable HTTP JSON-RPC 2.0 Model Context Protocol endpoint.
"""

from typing import Any

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.mcp_server import (
    MCP_PROTOCOL_VERSION,
    MCP_RESOURCES,
    MCP_SERVER_INFO,
    MCP_TOOLS,
    handle_mcp_jsonrpc,
)
from app.core.rate_limit import weather_rate_limiter
from app.db.session import get_db

router = APIRouter(prefix="/mcp", tags=["mcp"])


@router.get("/manifest")
async def mcp_manifest() -> dict[str, Any]:
    """Return MCP server metadata, tool schemas, resources, and ready-to-use client config."""
    return {
        "protocol_version": MCP_PROTOCOL_VERSION,
        "server": MCP_SERVER_INFO,
        "transports": {
            "stdio": "docker compose exec -i backend python -m app.ai.mcp_server",
            "http_jsonrpc": "/api/v1/mcp",
        },
        "tools": MCP_TOOLS,
        "resources": MCP_RESOURCES,
        "client_config_example": {
            "mcpServers": {
                "tour-sri": {
                    "command": "docker",
                    "args": [
                        "compose",
                        "exec",
                        "-i",
                        "backend",
                        "python",
                        "-m",
                        "app.ai.mcp_server",
                    ],
                }
            }
        },
    }


@router.post("", dependencies=[Depends(weather_rate_limiter)])
async def mcp_jsonrpc_endpoint(
    payload: dict[str, Any],
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Handle standard MCP JSON-RPC 2.0 requests (initialize, tools/list, tools/call, resources/read)."""
    result = await handle_mcp_jsonrpc(payload, db)
    if result is None:
        response.status_code = 204
        return None
    return result
