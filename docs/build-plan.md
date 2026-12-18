# Build plan: Stage 1 → Stage 2 in Grok Build (formerly Cursor)

**Project:** My Voice Companion · **Source of truth:** `docs/design.md` (v1.2) · **Updated:** Dec 17, 2026 (v2: one-line prompts, automated done gate, spike learnings)

## TL;DR

- **Phase 1 = Stage 1 (The Face).** Done except the checkpoint (1.7). Playwright (1.8) is green.
- **Stage 1.5 (The Spike)** is 80% done: median response ~2.2 s on Gemini, interruption works on headphones. Left: Groq comparison, speaker echo test, cold start, the five written answers (1.5.4).
- **Phase 2 = Stage 2 (The Voice).** Steps 2.1–2.7 ✅. **2.8** code shipped; left: Render/Vercel deploy, design 6.7 hand checks ×3, checkpoint 6.8. **Release 2a** (after 2.6) is demo-able.
- **Rule:** one step per Agent chat. Say only `Do step X.Y from @docs/build-plan.md`. The Agent runs the tests, you verify once after they're green, commit, move on.

```
Setup ✅ ─► Stage 1 ✅ ─► 1.8 ✅ ─► 1.7 ─► Spike (finish 1.5.4) ─► 2.1 ✅ ─► … ─► 2.7 ✅ ─► 2.8 (deploy + hand checks)
                                                                                              │
                                                                                     RELEASE 2a ✅ (demo-able)
```

---

## How to work in Grok Build (read once)

1. **Rules file.** `AGENTS.md` at the repo root is loaded into every Agent chat. It holds the **definition of done**: the Agent must run `vitest`, `lint`, `build`, `playwright` (frontend) or `pytest` (backend) and paste the output before it may say a step is finished.
2. **One step = one new chat, one line.** Open a fresh Agent chat and paste:
   > Do step **X.Y** from @docs/build-plan.md.

   The full prompt for each step lives in this file, so you never paste it. Follow-ups in the same chat: *"The test for X fails with: &lt;error&gt;."* or *"Smaller. Only the first part."*
3. **Read the plan before the code.** The Agent gives a 3–5 line plan first. If it builds something from a later stage, say no.
4. **Verify once, after green.** When the Agent reports done with passing output, do only the **hand check** listed under the step (things a machine can't test: sound, mic, phone). Then commit.
5. **Commit yourself** (the Agent won't): `git add . && git commit -m "<its suggested message>"`. Push whenever you like; Vercel redeploys on every push.
6. **Two terminals.** Terminal 1 runs the app (`npm run dev` or `uvicorn`), Terminal 2 is for git and everything else. A running server swallows anything you type into its terminal.
7. **Log.** The Agent appends to `docs/build-log/log.md` as part of done. Skim it; fix it if it's wrong.

**Parallel work:** safe pairs are *an Agent step* + *a checkpoint quiz in Ask mode*, or two Agent steps in different folders (`frontend/` and `spikes/voice/`). Never two steps in the same folder.

---

## Step 0 · Setup ✅ done

Repo `my-voice-companion` on GitHub, `AGENTS.md`, `docs/design.md`, `docs/build-plan.md`, `.gitignore` (ignores `.env`, `node_modules/`, `.venv/`, audio files, `spikes/voice/timings.csv`), `.env.example`.

---

## Stage 1 · The Face ← PHASE 1 ✅ (except 1.7)

### 1.1 Scaffold ✅
`npx create-next-app@latest frontend` (TypeScript, ESLint, Tailwind, App Router, no `src/`), plus `zustand` and `vitest`.

### 1.2 Store and data shapes ✅
> Read @docs/design.md section 4.3. Create `frontend/lib/types.ts` with the Chat, Message and Settings types exactly as written, including Message status `"interrupted"` and optional `heardText`. Create `frontend/lib/store.ts`: a Zustand store with `persist` (localStorage key `mvc-v1`) holding `chats`, `openChatId`, `draft`, `isThinking`, `settings: { theme }`, and actions `newChat`, `selectChat`, `deleteChat`, `setDraft`, `addMessage`, `appendToMessage`, `setMessageStatus`, `setTitle`, `setTheme`. Corrupt saved data starts fresh and sets `storageNotice`. The store does not read localStorage while created; export `hydrateChatStore()` to load after mount so server and first client render match. Vitest tests for newChat, deleteChat, addMessage, a saved-chat load and a corrupt save.

### 1.3 App shell, sidebar, top bar ✅
> Using @frontend/lib/store.ts, build the layout from @docs/design.md section 4.2 items 1 and 4. App shell owns layout, theme and sidebar open/closed, and calls `hydrateChatStore()` once from a client effect after mount; on hydrate, any message still `"streaming"` becomes `"stopped"`. Sidebar: product name "My Voice Companion", "New chat", chat list (title + relative time), delete per chat; under 768px it hides behind a menu button. Top bar: chat title and a light/dark switch (class on `<html>`). Add a tiny inline script in `app/layout.tsx` `<head>` that reads the theme from localStorage `mvc-v1` and sets the `dark` class before first paint, and put `suppressHydrationWarning` on `<html>` and `<body>`. No component keeps its own copy of chat data. Own colors, no Muse or Meta branding.

### 1.4 Conversation and composer ✅
> Build the center column and composer from @docs/design.md section 4.2 items 2, 3 and 5. Conversation view renders the open chat's messages (user vs assistant visually distinct, comfortable reading width, long words/code scroll inside the bubble) and a thinking indicator; it must not know where answers come from. Composer: auto-growing textarea, Enter sends, Shift+Enter newline, send disabled when empty, mic button visible but disabled with tooltip "Voice is arriving soon". Empty state: "What are we thinking through today?" plus three tappable example prompts. On phone widths, keep right padding so bubbles and the theme button don't touch the screen edge.

### 1.5 Fake brain, streaming, stop ✅
> Create `frontend/lib/fakeBrain.ts`: an async generator that waits ~600 ms, then yields a canned answer word by word (~40 ms apart) and respects an AbortSignal. Wire the send flow from @docs/design.md section 4.4: add the user message, clear the composer, set `isThinking`, stream into an assistant message with status `"streaming"`, then `"done"`. First user message sets the title (first ~6 words). Stop replaces Send while streaming and marks the message `"stopped"`. Block a second send while thinking, allow typing. Show `storageNotice` once as a dismissible banner.

### 1.6 Deploy ✅
Live on Vercel (root directory `frontend`). Every `git push` to `main` redeploys.

### 1.7 Checkpoint (15 min, not yet done) · ⬜
Open a chat in **Ask mode** (it cannot edit files) and paste:
> Ask me the Stage 1 checkpoint questions from @docs/design.md section 4.7 one at a time. Don't answer them for me. After each answer, tell me what I got right and what I missed.

Write your own answers in `docs/build-log/stage-1.md`. Fine to do this while another Agent chat works.

### 1.8 Automate the Stage 1 acceptance tests ✅
> Add Playwright to `frontend/` (`npm i -D @playwright/test`, `npx playwright install chromium`). Write `frontend/tests/e2e/stage1.spec.ts` covering @docs/design.md section 4.6 tests 1–4: create/switch/delete chats and they survive a reload; sending streams a fake answer and Stop marks it stopped; theme survives a reload; at a 390px viewport the sidebar is hidden behind a menu button. Add `"test:e2e": "playwright test"` to package.json and a `playwright.config.ts` that starts `npm run dev` automatically. Run until green and paste the output.

**Hand check:** none. **Done when:** `npx playwright test` is green. From here on, every UI step reruns these, so Stage 2 can't silently break Stage 1. 🎉 **Phase 1 is done.**

---

## Stage 1.5 · The Spike (finish it) · build ✅ · 1.5.4 ⬜

Throwaway code in `spikes/voice/`. Product code never imports it.

### 1.5.1 Keys ✅ · 1.5.2 Server and page ✅ · 1.5.3 Interruption ✅
Built: hold-to-talk → Groq Whisper → Gemini (`gemini-3.5-flash-lite`, minimal thinking) or Groq Qwen (`LLM_PROVIDER=gemini|groq`) → Groq Orpheus (sentence 1, then the rest) → playback, with fade-then-confirm interruption and `timings.csv`. Run: `cd spikes/voice && source .venv/bin/activate && uvicorn server:app --reload --port 8000`. If "Address already in use": `lsof -nP -iTCP:8000 -sTCP:LISTEN` then `kill <PID>`.

Known: Orpheus needs its terms accepted in the Groq console; it caps input at ~200 characters per request; `responseMs` is measured from audio arriving at the server (excludes upload). First 8 Gemini turns: median **~2.2 s**, Whisper 170–510 ms, Orpheus 400–970 ms, Gemini first token 330–2,900 ms.

### 1.5.4 Measure (needs a place where you can talk) · ⬜
1. **Groq brain:** set `LLM_PROVIDER=groq` in `spikes/voice/.env`, restart, 5 turns, compare the median `responseMs` to Gemini's.
2. **Headphones:** 10 turns on the better brain → median `responseMs`.
3. **Speakers:** unplug headphones, 10 answers **without talking** → count false interruptions; raise the threshold slider until zero. Note the threshold.
4. **Cold start (library-safe):** deploy the spike to Render (free web service, root `spikes/voice`, build `pip install -r requirements.txt`, start `uvicorn server:app --host 0.0.0.0 --port $PORT`, env vars from `.env`). Leave it idle 20 min, open it, time the wake-up.
5. Write the five answers from @docs/design.md section 5.3 in `docs/build-log/stage-1.5.md`, plus the Gemini vs Groq decision (speed vs quota: Gemini ~500 turns/day, Groq ~100).

**Quota:** each turn = 1 Whisper + 2 Orpheus requests; Orpheus allows ~100/day, so ~50 turns/day.

**Decision:** median ≤ 3 s → Stage 2. Median > 3 s → revisit decision record 3.8 first. Speaker false-triggers you can't remove with the threshold → use `@ricky0123/vad-web` (Silero VAD) in 2.3 instead of an energy threshold.

---

## Stage 2 · The Voice (8 steps) ← PHASE 2 · 2.1–2.7 ✅ · 2.8 code ✅

Mocks first, real providers at 2.5, so a broken key never blocks you. Each step: `Do step 2.x from @docs/build-plan.md`. The Agent must leave `pytest` / `vitest` / `playwright` green.

### 2.1 Backend skeleton and state machine ✅
> Create `backend/` per @docs/design.md section 3.4 (FastAPI, Python 3.11+, `requirements.txt`, `app/main.py` with `/health`). Create `app/providers/base.py` with Ears, Brain and Mouth interfaces and `app/providers/mock.py` (mock brain streams a canned 3-sentence answer; mock mouth returns a short 24 kHz PCM tone per sentence). Create `app/session.py` with the state machine from section 6.4 (IDLE, LISTENING, THINKING, SPEAKING, DUCKED, ERROR), turn IDs, and `cancel_turn(turn_id)`. Pytest tests for every transition in the diagram, including DUCKED → SPEAKING and DUCKED → LISTENING. No WebSocket yet.

**Hand check:** none. **Done when:** `pytest` green.

### 2.2 Protocol, tickets, Origin check ✅
> Add `POST /api/session` (rate-limited per IP) returning a short-lived ticket, and WebSocket `/voice` that refuses handshakes without a valid ticket or from an origin not in `ALLOWED_ORIGINS` (@docs/design.md 6.5, 12.8). Implement the JSON messages from 6.5; `start_session` carries `protocolVersion: 1`. Wire session.py + mocks so a `client_transcript` message yields `state_change`, `assistant_text_delta`, `sentence`, `metrics`. Frontend `lib/voiceSocket.ts`: gets a ticket, connects, reconnects with backoff, exposes typed events; backend URL from `NEXT_PUBLIC_BACKEND_URL`. Tests: ticket required, bad origin refused, mock event sequence.

**Hand check:** none. **Done when:** tests green, including a refused foreign-origin handshake.

### 2.3 Mic capture and end-of-turn detection ✅
> Create `frontend/lib/audio/capture.ts`: mic permission with a one-sentence explanation, AudioWorklet downsampling to 16 kHz mono PCM16, 20–100 ms binary chunks over voiceSocket, a level value for a meter. Create `lib/audio/vad.ts`: end of turn after `endpointSilenceMs` of silence (Short 500 / Normal 800 / Long 1200, default 800) or on release when hold-to-talk is on; use the Silero VAD package if the spike said so. Temporary talk button + level meter in the composer. Backend buffers audio per turn and runs mock ears on endpoint. Mic denied → one sentence, typing still works. Unit-test the silence timer with fake timestamps.

**Hand check (2 min):** talk, pause, mock answer arrives; a mid-sentence pause under 800 ms does not end your turn.

### 2.4 Playback queue ✅
> Implement binary downlink frames per @docs/design.md 6.5: fixed header (turn number, sentence ID, sequence) then PCM, after an `audio_format` event. Create `frontend/lib/audio/playback.ts`: ordered playback through a GainNode with a small jitter buffer, drops frames from cancelled or stale turns, empties instantly on stop/interrupt, exposes `duck()` (gain 0.2) and `restore()`, sends `playback_progress`. Unit-test frame ordering and stale-turn dropping.

**Hand check (1 min):** mock tones play in order; Stop silences them instantly.

### 2.5 Real ears and mouth (Groq) ✅
> Add `app/providers/groq.py` (Whisper ears, Orpheus mouth; model IDs from env; split any mouth request over ~200 characters), `app/chunker.py` (tokens → sentences, careful with abbreviations and numbers; first sentence alone, the rest batched per 3.6.1), and `app/quotas.py` (per-provider daily counters, `NATURAL_VOICE_DAILY_POOL` + `NATURAL_VOICE_OWNER_RESERVE`). Orpheus returns WAV: read its sample rate, send `audio_format`, strip the header, send PCM frames. Provider order from env; mock when a key is missing. Tests for the chunker, the 200-char splitter and the quota pool.

**Hand check (2 min, uses quota):** hear a real voice; `metrics` shows sttMs, firstAudioMs, responseMs.

### 2.6 Interruption and heard-only history ✅
> Implement fade-then-confirm from @docs/design.md 6.3 item 2: while SPEAKING, detected speech calls `playback.duck()` → DUCKED; ≥250 ms above a raised threshold sends `interrupt`, the server cancels the turn everywhere (brain stream, mouth queue, playback) → LISTENING; shorter speech restores volume. Empty transcript after interrupt → "Didn't catch that.", no resume. Save the cancelled assistant message with status `"interrupted"` and `heardText` = only sentences whose playback started. Show the cut-off in the chat. Tests: DUCKED timing, heardText contains only started sentences, server cancel stops the mock stream.

**Hand check (3 min, headphones):** interrupt mid-answer → stops with no leftover audio; a short cough fades but doesn't cancel; the saved message shows only what you heard. ✅ **Release 2a:** push, record a 30-second clip.

### 2.7 Browser voice mode and fallbacks ✅
> Add browser voice mode per @docs/design.md 3.3 and 6.3: `frontend/lib/browserVoice.ts` with Web Speech recognition (sends `client_transcript`) and `speechSynthesis` (speaks `speak_text`; interrupt calls `speechSynthesis.cancel()`). The server picks the mode and sends `voice_mode` with a plain reason; it switches to browser mode when the natural-voice pool is empty. `start_session` reports `clientVoiceCapabilities`. Firefox gets one sentence and the typing path. Add a dev-only switch to simulate an empty pool. Test the mode decision in pytest.

**Hand check (2 min):** simulate an empty pool → plain notice, browser voice speaks; open in Firefox → typing path.

### 2.8 Voice screen, settings, deploy, prove it · code ✅ · deploy/hand checks ⬜
> Build the voice mode screen and settings from @docs/design.md 6.2: big talk button, status line (Listening / Thinking / Speaking: talk to interrupt), live words where supported, stop and mute, Natural voice / Browser voice badge, plain notices. Settings: answer mode, voice, speaking speed, pause length (Short/Normal/Long), hold-to-talk. Privacy note about browser speech and free-tier providers. Extend the Playwright suite to cover settings persistence and the voice screen's text states using the mock backend.

Then you:
1. Deploy `backend/` to Render (env vars: keys, `ALLOWED_ORIGINS` = your Vercel URL). Set `NEXT_PUBLIC_BACKEND_URL` in Vercel. Push.
2. **Hand check (15 min):** the 10 acceptance tests from @docs/design.md 6.7, three runs, headphones **and** speakers, plus a phone.
3. Screen-record one full turn and one interruption.
4. Checkpoint 6.8 in Ask mode → `docs/build-log/stage-2.md`.

**Done when:** all 10 pass three times on the public link. 🎉 **Phase 2 is done.**

---

## If you get stuck

- **Same error twice?** New chat: paste the error, add *"Explain the cause in 2 sentences before changing code."*
- **Agent touches 6+ files or another folder?** *"Smaller. Only the first part. Only edit files in `<folder>`."*
- **Agent says done but something's off?** *"Run the done gate from AGENTS.md and paste the output."*
- **Behind schedule?** Ship Release 2a and stop. It's a real, demo-able voice companion.
- **A session ends mid-step?** The log's "Next:" line says where to restart.