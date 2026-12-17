"""FastAPI entrypoint: health, session tickets, and voice WebSocket."""

from __future__ import annotations

from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.ratelimit import (
    DEFAULT_TICKET_TTL_SEC,
    get_allowed_origins,
    session_rate_limiter,
    ticket_store,
)
from app.voice_ws import handle_voice_socket

app = FastAPI(title="My Voice Companion")

_origins = get_allowed_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


@app.post("/api/session")
def create_session(request: Request) -> JSONResponse:
    """Mint a short-lived WebSocket ticket (rate-limited per IP)."""
    ip = _client_ip(request)
    if not session_rate_limiter.allow(ip):
        return JSONResponse(
            status_code=429,
            content={
                "error": "Too many sessions from this network. Try again in a minute.",
                "retryable": True,
            },
        )
    record = ticket_store.mint()
    return JSONResponse(
        {
            "ticket": record.ticket,
            "sessionId": record.session_id,
            "expiresInMs": int(DEFAULT_TICKET_TTL_SEC * 1000),
        }
    )


@app.websocket("/voice")
async def voice_socket(websocket: WebSocket, ticket: str | None = None) -> None:
    await handle_voice_socket(websocket, ticket)
