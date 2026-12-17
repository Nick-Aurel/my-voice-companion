"""THROWAWAY voice spike. Not imported by product code.
Run: uvicorn server:app --reload   (from spikes/voice/, then open http://localhost:8000)
.env: GROQ_API_KEY, GEMINI_API_KEY, optional LLM_PROVIDER=gemini|groq, LLM_MODEL, STT_MODEL, TTS_MODEL, TTS_VOICE
"""
import asyncio, csv, io, os, re, time, wave, json
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse

HERE = Path(__file__).parent
load_dotenv(HERE / ".env")
GROQ_KEY, GEMINI_KEY = os.getenv("GROQ_API_KEY"), os.getenv("GEMINI_API_KEY")
STT_MODEL = os.getenv("STT_MODEL", "whisper-large-v3-turbo")
TTS_MODEL = os.getenv("TTS_MODEL", "canopylabs/orpheus-v1-english")
TTS_VOICE = os.getenv("TTS_VOICE", "hannah")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "gemini").lower()  # gemini | groq
LLM_MODEL = os.getenv("LLM_MODEL") or (
    "gemini-3.5-flash-lite" if LLM_PROVIDER == "gemini" else "qwen/qwen3.8-27b"
)
SYSTEM = "You are a friendly voice companion. Answer in 2-3 short sentences. Plain text only, no lists or markdown."
GROQ = "https://api.groq.com/openai/v1"
CSV_PATH = HERE / "timings.csv"
COLS = ["sttMs", "firstTokenMs", "firstAudioMs", "responseMs", "interSentenceGapMs"]
SENT_END = re.compile(r"(?<=[.!?])\s+")  # sentence end = punctuation then whitespace ("3.5" won't split)

app = FastAPI()
http = httpx.AsyncClient(timeout=30)  # one client = warm connections, like the real server


def ms(since): return round((time.perf_counter() - since) * 1000)


async def stt(audio: bytes) -> str:
    r = await http.post(f"{GROQ}/audio/transcriptions", headers={"Authorization": f"Bearer {GROQ_KEY}"},
                        files={"file": ("audio.webm", audio)}, data={"model": STT_MODEL, "language": "en"})
    r.raise_for_status()
    return r.json()["text"].strip()


async def brain_gemini(text: str):
    # thinkingLevel minimal: default/low thinking was ~4–10s silent before first text
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{LLM_MODEL}:streamGenerateContent?alt=sse"
    body = {"systemInstruction": {"parts": [{"text": SYSTEM}]},
            "contents": [{"role": "user", "parts": [{"text": text}]}],
            "generationConfig": {"maxOutputTokens": 200, "thinkingConfig": {"thinkingLevel": "minimal"}}}
    async with http.stream("POST", url, headers={"x-goog-api-key": GEMINI_KEY}, json=body) as r:
        r.raise_for_status()
        async for line in r.aiter_lines():
            if line.startswith("data: "):
                for part in json.loads(line[6:])["candidates"][0].get("content", {}).get("parts", []):
                    if part.get("text"):
                        yield part["text"]


async def brain_groq(text: str):
    # include_reasoning=false: gpt-oss otherwise streams reasoning before content
    body = {"model": LLM_MODEL, "stream": True, "max_tokens": 200, "include_reasoning": False,
            "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": text}]}
    async with http.stream("POST", f"{GROQ}/chat/completions",
                           headers={"Authorization": f"Bearer {GROQ_KEY}"}, json=body) as r:
        r.raise_for_status()
        async for line in r.aiter_lines():
            if not line.startswith("data: ") or line.strip() == "data: [DONE]":
                continue
            delta = json.loads(line[6:])["choices"][0].get("delta", {})
            if delta.get("content"):
                yield delta["content"]


def brain(text: str):
    if LLM_PROVIDER == "groq":
        return brain_groq(text)
    if LLM_PROVIDER != "gemini":
        raise ValueError(f"LLM_PROVIDER must be gemini or groq, got {LLM_PROVIDER!r}")
    return brain_gemini(text)


async def tts(text: str) -> tuple[bytes, int]:
    """Returns (wav bytes, ms from request to clip back)."""
    t = time.perf_counter()
    r = await http.post(f"{GROQ}/audio/speech", headers={"Authorization": f"Bearer {GROQ_KEY}"},
                        json={"model": TTS_MODEL, "voice": TTS_VOICE, "input": text, "response_format": "wav"})
    r.raise_for_status()
    return r.content, ms(t)


def wav_seconds(data: bytes) -> float:
    with wave.open(io.BytesIO(data)) as w:
        return w.getnframes() / w.getframerate()


async def await_or_cancel(task: asyncio.Task, cancel: asyncio.Event):
    """Wait for task, or cancel it when the interrupt event fires. Returns result or None."""
    waiter = asyncio.create_task(cancel.wait())
    done, _ = await asyncio.wait({task, waiter}, return_when=asyncio.FIRST_COMPLETED)
    if waiter in done:
        task.cancel()
        try:
            await task
        except (asyncio.CancelledError, Exception):
            pass
        return None
    waiter.cancel()
    return await task


async def run_turn(ws: WebSocket, audio: bytes, cancel: asyncio.Event):
    t0 = time.perf_counter()  # "release" = moment the utterance reaches the server
    text = await stt(audio)
    if cancel.is_set():
        return
    stt_ms = ms(t0)
    await ws.send_json({"type": "transcript", "text": text})

    t_brain, first_token_ms, buf, first_task = time.perf_counter(), None, "", None
    gen = brain(text)
    try:
        async for tok in gen:
            if cancel.is_set():
                break
            if first_token_ms is None:
                first_token_ms = ms(t_brain)
            await ws.send_json({"type": "delta", "text": tok})
            buf += tok
            if first_task is None and (m := SENT_END.search(buf, 12)):
                first_task = asyncio.create_task(tts(buf[: m.end()].strip()))
                buf = buf[m.end():]
    finally:
        await gen.aclose()  # drop the HTTP stream if we broke early

    if cancel.is_set():
        if first_task:
            first_task.cancel()
        return

    if first_task is None:
        first_task, buf = asyncio.create_task(tts(buf.strip())), ""
    rest = buf.strip()
    rest_task = asyncio.create_task(tts(rest)) if rest else None

    result = await await_or_cancel(first_task, cancel)
    if result is None or cancel.is_set():
        if rest_task:
            rest_task.cancel()
        return
    wav1, first_audio_ms = result
    await ws.send_bytes(wav1)
    t_sent1 = time.perf_counter()
    response_ms, gap_ms = ms(t0), 0
    if rest_task:
        result2 = await await_or_cancel(rest_task, cancel)
        if result2 is None or cancel.is_set():
            return
        wav2, _ = result2
        await ws.send_bytes(wav2)
        gap_ms = max(0, round((time.perf_counter() - t_sent1 - wav_seconds(wav1)) * 1000))
    await ws.send_json({"type": "done"})

    row = dict(zip(COLS, [stt_ms, first_token_ms, first_audio_ms, response_ms, gap_ms]))
    new = not CSV_PATH.exists()
    with CSV_PATH.open("a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS)
        if new:
            w.writeheader()
        w.writerow(row)
    print("turn", LLM_PROVIDER, row)  # numbers only, never message content


@app.get("/")
async def index():
    return FileResponse(HERE / "index.html")


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    incoming: asyncio.Queue = asyncio.Queue()  # bytes utterance, or None = disconnect
    cancel = asyncio.Event()

    async def recv_loop():
        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    await incoming.put(None)
                    return
                if msg.get("text"):
                    try:
                        data = json.loads(msg["text"])
                    except json.JSONDecodeError:
                        continue
                    if data.get("type") == "interrupt":
                        cancel.set()  # run_turn watches this; also logs when it aborts
                        print("interrupt")
                    continue
                if msg.get("bytes"):
                    await incoming.put(msg["bytes"])
        except WebSocketDisconnect:
            await incoming.put(None)

    reader = asyncio.create_task(recv_loop())
    try:
        while True:
            audio = await incoming.get()
            if audio is None:
                break
            cancel.clear()
            try:
                await run_turn(ws, audio, cancel)
            except Exception as e:
                print("turn failed:", type(e).__name__, getattr(getattr(e, "response", None), "status_code", ""))
                await ws.send_json({"type": "error", "message": "Something went wrong. Hold the button and try again."})
    finally:
        reader.cancel()
