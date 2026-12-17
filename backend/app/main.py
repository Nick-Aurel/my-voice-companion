"""FastAPI entrypoint. WebSocket and session routes arrive in later steps."""

from fastapi import FastAPI

app = FastAPI(title="My Voice Companion")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
