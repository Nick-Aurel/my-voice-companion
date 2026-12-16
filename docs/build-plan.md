# Build plan: Stage 1 → Stage 2 in Grok Build (formerly Cursor)

**Project:** My Voice Companion · **Source of truth:** `docs/design.md` (v1.2) · **Written:** Dec 16, 2026

## TL;DR

- **Must finish:** Stage 1 (The Face). One session. Fake answers, real UI, live on Vercel.
- **Then:** Stage 1.5 (The Spike). 1–2 sessions. Throwaway code that proves voice + interruption works and gives you real numbers.
- **Stretch:** Stage 2 (The Voice). 8 sessions below. Ship it in two halves: **2a** (talk, hear, interrupt on headphones) is already demo-able; **2b** adds browser voice, speakers, and polish.
- **Rule:** one step per Cursor chat, test it, commit, write 3 lines in the log, stop.

```
Setup ─► Stage 1 (1) ─► Spike (1–2) ─► 2.1 ─► 2.2 ─► 2.3 ─► 2.4 ─► 2.5 ─► 2.6 ─┬─► 2.7 ─► 2.8
                ▲                                                             │
          PHASE 1 DONE                                                 RELEASE 2a (demo-able)
```

---

## How to work in Grok Build / Cursor (read once)

"Paste into Cursor" below means the Agent chat in Grok Build; same thing.

1. **Rules file.** `AGENTS.md` in the repo root is loaded into every agent chat (Grok Build, Cursor, Claude Code and Codex all read it). It keeps the AI inside the current stage and keeps keys out of the frontend.
2. **One step = one new chat.** Open a fresh Agent chat, paste that step's prompt, and @-mention the files it names. Long chats drift.
3. **Read the plan before the code.** The rules ask Cursor for a 3–5 line plan first. If the plan builds something from a later stage, say no.
4. **Test, then commit.** Every step ends with a "Done when" test. Pass it, then `git commit`. Never go to the next step on red.
5. **Log it (30 seconds).** Add to `docs/build-log/log.md`:
   ```
   ## 2026-12-17 · Step 1.3
   Shipped: sidebar + top bar, mobile menu works
   Broke: theme flashes on load
   Next: 1.4 conversation + composer
   ```

---

## Step 0 · Setup (about 45 min, do before Stage 1)

1. **Make the repo.**
   ```bash
   mkdir my-voice-companion && cd my-voice-companion
   git init
   mkdir -p docs/decisions docs/build-log spikes/voice backend
   ```
2. **Add the docs.** Save the v1.2 design as `docs/design.md`, this file as `docs/build-plan.md`, and the rules file as `AGENTS.md` in the repo root.
3. **Add `.gitignore` before anything else.**
   ```
   .env
   .env.*
   !.env.example
   node_modules/
   .next/
   venv/
   .venv/
   __pycache__/
   *.wav
   *.webm
   *.mp3
   spikes/voice/timings.csv
   ```
4. **Add `.env.example`.** Copy the variable names from `docs/design.md` section 3.5, values blank.
5. **Push to GitHub** as `my-voice-companion` (private is fine for now). First commit: `chore: repo skeleton, design doc, cursor rules`.

**Done when:** `git status` is clean and the repo is on GitHub with no `.env`.

---

## Stage 1 · The Face (1 session) ← PHASE 1

### 1.1 Scaffold the frontend (10 min, terminal)
```bash
npx create-next-app@latest frontend
# TypeScript: yes · ESLint: yes · Tailwind: yes · src/ dir: no · App Router: yes · import alias: @/*
cd frontend && npm i zustand && npm i -D vitest
```
**Done when:** `npm run dev` shows the Next.js starter page at localhost:3000.

### 1.2 Store and data shapes
> **Paste into Cursor:**
> Read @docs/design.md section 4.3. Create `frontend/lib/types.ts` with the Chat, Message and Settings types exactly as written, including Message status `"interrupted"` and optional `heardText` (used in Stage 2). Create `frontend/lib/store.ts`: a Zustand store with the `persist` middleware (localStorage key `mvc-v1`) holding `chats`, `openChatId`, `draft`, `isThinking`, `settings: { theme }`. Actions: `newChat`, `selectChat`, `deleteChat`, `setDraft`, `addMessage`, `appendToMessage`, `setMessageStatus`, `setTitle`, `setTheme`. If saved data can't be parsed, start fresh and set a `storageNotice` string. Handle Next.js hydration so the server render and the first client render match. Add Vitest tests for newChat, deleteChat and addMessage. No UI yet.

**Done when:** `npx vitest run` passes.

### 1.3 App shell, sidebar, top bar
> **Paste into Cursor:**
> Using @frontend/lib/store.ts, build the layout from @docs/design.md section 4.2 items 1 and 4. App shell owns layout, theme and sidebar open/closed. Sidebar: product name "My Voice Companion", "New chat" button, chat list (title + relative time like "5m ago"), delete per chat. On widths under 768px the sidebar hides behind a menu button. Top bar: current chat title and a light/dark theme switch (class on `<html>`, no flash on load). Components read from the store and dispatch actions; no component keeps its own copy of chat data. Own colors, no Muse or Meta branding.

**Done when:** you can create, switch and delete chats, refresh, and they are still there. Theme survives refresh.

### 1.4 Conversation and composer
> **Paste into Cursor:**
> Build the center column and composer from @docs/design.md section 4.2 items 2, 3 and 5. Conversation view renders the open chat's messages (user vs assistant visually distinct, comfortable reading width, long words/code scroll inside the bubble) and a thinking indicator. It must not know where answers come from. Composer: auto-growing textarea, Enter sends and Shift+Enter makes a new line, send button disabled when empty, a mic button visible but disabled with the tooltip "Voice is arriving soon". Empty state: "What are we thinking through today?" plus three tappable example prompts that fill the composer.

**Done when:** you can type and see your message appear. Example prompts fill the box.

### 1.5 Fake brain, streaming, stop
> **Paste into Cursor:**
> Create `frontend/lib/fakeBrain.ts`: an async generator that waits ~600 ms, then yields a canned answer word by word (~40 ms apart) and respects an AbortSignal. Wire the send flow from @docs/design.md section 4.4: add the user message, clear the composer, set `isThinking`, stream the answer into an assistant message with status `"streaming"`, then `"done"`. The first user message sets the chat title (first ~6 words). A Stop button replaces Send while streaming and marks the message `"stopped"`. Block a second send while thinking, but allow typing. Show `storageNotice` once as a small dismissible banner.

**Done when:** answers stream word by word, Stop works mid-answer, and you can't double-send.

### 1.6 Test and deploy
1. Run section 4.6 tests 1–4 locally, **three times in a row** (refresh between runs, use phone width in dev tools).
2. Push. On vercel.com: **Add New → Project → import `my-voice-companion` → Root Directory = `frontend`** → Deploy.
3. Open the Vercel link **on your phone** and repeat tests 1–4.

**Done when:** test 5 passes on your phone. 🎉 **Phase 1 is done.**

### 1.7 Checkpoint (15 min, don't skip)
Use Cursor in **Ask mode** to quiz you, not write for you:
> Ask me the Stage 1 checkpoint questions from @docs/design.md section 4.7 one at a time. Don't answer them for me. After each answer, tell me what I got right and what I missed.

Write your own answers in `docs/build-log/stage-1.md`.

---

## Stage 1.5 · The Spike (1–2 sessions)

Throwaway code. It lives in `spikes/voice/` and product code never imports it. The spike can cut corners: hold-to-talk + `MediaRecorder` instead of PCM streaming.

### 1.5.1 Get keys (15 min)
1. Groq key from console.groq.com. Note the exact Whisper and Orpheus model IDs listed there.
2. Gemini key from Google AI Studio (Flash-Lite model).
3. Put both in `spikes/voice/.env`. Check `git status` doesn't show it.

### 1.5.2 Spike server and page
> **Paste into Cursor:**
> In `spikes/voice/`, build a throwaway voice spike (keep it under ~250 lines total). `server.py`: FastAPI, serves `index.html`, one WebSocket `/ws`. The client sends one recorded utterance (webm from MediaRecorder) when the user releases a hold-to-talk button. Server: Groq Whisper transcribe → Gemini Flash-Lite streaming reply (system prompt: answer in 2–3 short sentences) → send sentence 1 to Groq Orpheus TTS right away, then the rest of the answer as one TTS request → send each audio clip back as binary. Log per turn to `timings.csv`: sttMs, firstTokenMs, firstAudioMs, responseMs (release → first audio sent), interSentenceGapMs. Keys from `spikes/voice/.env` via python-dotenv. `index.html`: hold button, plays clips in order, shows the transcript and the reply text.

**Done when:** you hold, talk, release, and hear an answer.

### 1.5.3 Add interruption
> **Paste into Cursor:**
> In @spikes/voice/index.html, keep the mic open while a reply plays. Use an AnalyserNode for mic level. While playing: if level is above THRESHOLD, drop volume to 20% at once; if it stays above for 250 ms, stop playback, clear the queue and send `{"type":"interrupt"}`; if it drops sooner, restore volume. Make THRESHOLD and the 250 ms adjustable with sliders on the page, and log every fade and every cancel in the page console.

### 1.5.4 Measure (this is the point of the spike)
1. 10 turns on **headphones** → median responseMs.
2. 10 answers on **laptop speakers** without talking → how many false interruptions? Adjust the threshold until it's zero.
3. Deploy the spike to Render (free web service, start command `uvicorn server:app --host 0.0.0.0 --port $PORT`). Leave it idle 20 min, open it, time the wake-up.
4. Write the five answers from @docs/design.md section 5.3 in `docs/build-log/stage-1.5.md`.

**Decision:**
- Median ≤ 3 s → continue to Stage 2.
- Median > 3 s → stop and revisit decision record 3.8 before Stage 2.
- Speaker false-triggers you can't remove with the threshold → plan to use `@ricky0123/vad-web` (Silero VAD) in step 2.3 instead of an energy threshold.

---

## Stage 2 · The Voice (8 sessions) ← PHASE 2

Build order: everything runs on **mocks first**, real providers come in at 2.5. That way a broken key never blocks you.

### 2.1 Backend skeleton and state machine
> **Paste into Cursor:**
> Create `backend/` per @docs/design.md section 3.4 (FastAPI, Python 3.11+, `requirements.txt`, `app/main.py` with `/health`). Create `app/providers/base.py` with Ears, Brain and Mouth interfaces and `app/providers/mock.py` (mock brain streams a canned 3-sentence answer; mock mouth returns a short 24 kHz PCM tone per sentence). Create `app/session.py` with the state machine from section 6.4 (IDLE, LISTENING, THINKING, SPEAKING, DUCKED, ERROR), turn IDs, and a `cancel_turn(turn_id)` that stops everything for that turn. Pytest tests for every transition in the diagram, including DUCKED → SPEAKING and DUCKED → LISTENING. No WebSocket yet.

**Done when:** `pytest` passes.

### 2.2 Protocol, tickets, Origin check
> **Paste into Cursor:**
> Add `POST /api/session` (rate-limited per IP) that returns a short-lived session ticket, and WebSocket `/voice` that refuses handshakes without a valid ticket or from an origin not in `ALLOWED_ORIGINS` (@docs/design.md sections 6.5, 12.8). Implement the JSON messages from section 6.5; `start_session` must carry `protocolVersion: 1`. Wire session.py + mock providers so a `client_transcript` message produces `state_change`, `assistant_text_delta`, `sentence` and `metrics` events. In the frontend, create `lib/voiceSocket.ts`: gets a ticket, connects, reconnects with backoff, and exposes typed events. Backend URL comes from `NEXT_PUBLIC_BACKEND_URL` (a URL, not a secret).

**Done when:** sending a typed `client_transcript` from a test page streams mock events back, and a connection from another origin is refused.

### 2.3 Mic capture and end-of-turn detection
> **Paste into Cursor:**
> Create `frontend/lib/audio/capture.ts`: request mic permission with a one-sentence explanation, use an AudioWorklet to downsample to 16 kHz mono PCM16, send 20–100 ms binary chunks over voiceSocket, and expose a level value for a meter. Create `lib/audio/vad.ts`: end of turn after `endpointSilenceMs` of silence (Short 500 / Normal 800 / Long 1200, default 800), or on release when hold-to-talk is on. Add a temporary talk button and level meter to the composer. Backend: buffer audio per turn and run the mock ears on endpoint. If mic permission is denied, show one sentence and keep typing available.

**Done when:** you talk, pause, and the mock answer arrives. A long mid-sentence pause under 800 ms does not end your turn.

### 2.4 Playback queue
> **Paste into Cursor:**
> Implement binary downlink frames per @docs/design.md section 6.5: a small fixed header (turn number, sentence ID, sequence number) then PCM samples, after an `audio_format` event. Create `frontend/lib/audio/playback.ts`: plays frames in order through a GainNode with a small jitter buffer, drops frames from cancelled or stale turns, empties instantly on stop/interrupt, exposes `duck()` (gain to 0.2) and `restore()`, and sends `playback_progress` (sentence started / finished).

**Done when:** mock tones play in order, and Stop silences them instantly with nothing left over.

### 2.5 Real ears and mouth (Groq)
> **Paste into Cursor:**
> Add `app/providers/groq.py` (Whisper ears, Orpheus mouth; model IDs from env), `app/chunker.py` (tokens → sentences, careful with abbreviations and numbers; first sentence goes to the mouth alone, the rest as one request, per section 3.6.1), and `app/quotas.py` (per-provider daily counters, a shared `NATURAL_VOICE_DAILY_POOL` plus `NATURAL_VOICE_OWNER_RESERVE`). Orpheus returns a WAV clip: read its sample rate, send `audio_format`, then strip the header and send PCM frames. Provider order comes from env; mock stays the default when a key is missing. Brain can stay mock, or use Gemini if you already wired it in the spike. Tests for the chunker and the quota pool.

**Done when:** you hear a real voice, and `metrics` events show sttMs, firstAudioMs and responseMs.

### 2.6 Interruption and heard-only history
> **Paste into Cursor:**
> Implement fade-then-confirm from @docs/design.md section 6.3 item 2: while SPEAKING, detected speech calls `playback.duck()` and the state goes to DUCKED; speech of 250 ms or more above a raised threshold sends `interrupt`, the server cancels the turn everywhere (brain stream, mouth queue, playback), and the state goes to LISTENING; shorter speech restores volume. An empty transcript after an interrupt says "Didn't catch that." and doesn't resume. Save the cancelled assistant message with status `"interrupted"` and `heardText` = only sentences whose playback started (from `playback_progress`). Show where it was cut off in the chat.

**Done when:** acceptance tests 2, 4 and 5 (section 6.7) pass on headphones. ✅ **Release 2a: push and record a 30-second clip.** You now have a demo even if 2b slips.

### 2.7 Browser voice mode and fallbacks
> **Paste into Cursor:**
> Add browser voice mode per @docs/design.md sections 3.3 and 6.3: `frontend/lib/browserVoice.ts` using Web Speech recognition (sends `client_transcript`) and `speechSynthesis` (speaks `speak_text`; interrupt calls `speechSynthesis.cancel()`). The server decides the mode and sends `voice_mode` with a plain reason; it switches to browser mode when the natural-voice pool is empty. `start_session` reports `clientVoiceCapabilities`. Firefox (no recognition) gets one sentence and the typing path. Add a dev-only way to simulate an empty pool.

**Done when:** acceptance tests 7 and 8 pass.

### 2.8 Voice screen, settings, deploy, prove it
1. **Paste into Cursor:**
   > Build the voice mode screen and settings from @docs/design.md section 6.2: big talk button, status line (Listening / Thinking / Speaking: talk to interrupt), live words where supported, stop and mute, a Natural voice / Browser voice badge, plain notices. Settings: answer mode, voice, speaking speed, pause length (Short/Normal/Long), hold-to-talk. Add the privacy note about browser speech and free-tier providers.
2. Deploy `backend/` to Render. Set env vars there (keys, `ALLOWED_ORIGINS` = your Vercel URL). Set `NEXT_PUBLIC_BACKEND_URL` in Vercel.
3. Run all 10 acceptance tests from section 6.7, **three times in a row**, on headphones **and** laptop speakers, plus a phone.
4. Screen-record one full turn and one interruption.
5. Checkpoint 6.8 in Ask mode (same quiz prompt as 1.7) → `docs/build-log/stage-2.md`.

**Done when:** all 10 pass three times on the public link. 🎉 **Phase 2 is done.**

---

## If you get stuck

- **Same error twice?** New Cursor chat, paste the error, and add "Explain the cause in 2 sentences before changing code."
- **Cursor wants to touch 6+ files?** Say "Smaller. Only the first part." 
- **Behind schedule?** Ship Release 2a and stop. It's a real, demo-able voice companion. 2.7–2.8 can follow.
- **A session ends mid-step?** The log's "Next:" line says exactly where to restart.