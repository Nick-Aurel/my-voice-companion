## 2026-12-16 · Step 1.3
Shipped: app shell, sidebar, top bar, theme; fixed Grammarly hydration warning
Broke: nothing
Next: 1.4 conversation + composer

## 2026-12-16 · Step 1.4
Shipped: conversation view, auto-growing composer, disabled mic, empty state with example prompts, phone layout
Broke: nothing
Next: 1.5 fake brain

## 2026-12-16 · Step 1.5
Shipped: fake brain streams answers word by word, Stop button, chat title from first message, no double-send
Broke: no reply showed at first because the agent's changes weren't kept yet; fixed by Keep All + hard refresh
Next: 1.6 test + deploy to Vercel

## 2026-12-17 · Step 1.6
Shipped: live on Vercel, passes tests 1–4 on phone
Broke: (anything) 
Next: 1.7 checkpoint, then 1.5 spike

## 2026-12-17 · Step 1.8
Shipped: Playwright e2e for Stage 1 tests 1–4; wired missing Stop button in composer; vitest excludes e2e
Broke: baseURL 127.0.0.1 blocked by Next.js 16 allowedDevOrigins — use localhost
Next: 1.7 checkpoint (Ask mode), finish spike 1.5.4, then Stage 2

## 2026-12-17 · Step 2.1
Shipped: backend FastAPI skeleton with /health; Ears/Brain/Mouth interfaces + mocks; session state machine with turn IDs and cancel_turn; pytest for every 6.4 transition
Broke: nothing
Next: 2.2 protocol, tickets, Origin check

## 2026-12-17 · Step 2.2
Shipped: POST /api/session tickets (per-IP rate limit); WebSocket /voice with ticket + Origin checks; client_transcript → mock brain event sequence; frontend voiceSocket with backoff
Broke: nothing
Next: 2.3 mic capture and end-of-turn detection

## 2026-12-17 · Step 2.3
Shipped: mic capture (16 kHz PCM16 worklet) + silence VAD; talk button + level meter; backend buffers audio and runs mock ears on release; settings endpointSilenceMs/holdToTalk
Broke: nothing
Next: 2.4 playback queue (hand-check 2.3 when free)

## 2026-12-17 · Step 2.4
Shipped: binary downlink frames (turn/sentence/seq header + PCM); PlaybackQueue with order, stale-drop, duck/restore, stop; mock mouth tones after each sentence
Broke: nothing
Next: 2.5 real Groq ears/mouth (hand-check 2.3–2.4 when free)

## 2026-12-17 · Step 2.5
Shipped: Groq Whisper/Orpheus providers (mock without key); sentence chunker with first-then-rest batching; 200-char mouth splitter; natural-voice quota pool
Broke: nothing
Next: 2.6 interruption and heard-only history

## 2026-12-17 · Step 2.6
Shipped: fade-then-confirm barge-in (duck 250 ms); interrupt cancels turn + playback; heardText from started sentences; Interrupted label in chat
Broke: nothing
Next: 2.7 browser voice mode

## 2026-12-17 · Step 2.7
Shipped: voice mode decision (natural/browser/text); browserVoice Web Speech + synthesis; SIMULATE_EMPTY_VOICE_POOL; Firefox typing notice
Broke: nothing
Next: 2.8 voice screen + settings (hand-check 2.3–2.7 when free)

## 2026-12-17 · Step 2.8
Shipped: voice mode screen (status, live words, stop/mute, Natural/Browser badge); settings panel (answer mode, voice, speed, pause, hold-to-talk, privacy note); shared voice session; Playwright for settings persistence + voice text states + mock backend health
Broke: nothing (deploy + 6.7 hand checks left to Nick)
Next: deploy to Render/Vercel, run design 6.7 acceptance three times, then checkpoint 6.8 → docs/build-log/stage-2.md

