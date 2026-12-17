# My Voice Companion: rules for the AI

Source of truth: `docs/design.md` (v1.2). Step order and step prompts: `docs/build-plan.md`.
If a request conflicts with either, stop and say so before writing code.

## How I give you work
- I will usually say only: "Do step X.Y from docs/build-plan.md." Read that step, follow its prompt,
  and respect its "Done when" line. Ask one question if the step is ambiguous; otherwise start.
- Work on ONE step at a time. Do not build anything from a later stage (long-term memory, tools,
  file upload, accounts, wake word, app-store builds), even if it looks easy.
- Before writing code, give a 3-5 line plan. Then do it.
- Keep changes small. Explain any new concept in 1-3 plain sentences.

## Definition of done for every step
A step is not done until all of these pass, and you have pasted the real command output:
1. `cd frontend && npx vitest run && npm run lint && npm run build` (when frontend changed)
2. `cd frontend && npx playwright test` (when UI changed; from step 1.8 on)
3. `cd backend && pytest` (when backend changed)
4. The step's own "Done when" line in `docs/build-plan.md`. For anything a test cannot check
   (sound, mic, phone, speakers), write exactly what I should do by hand, in 1-3 numbered steps.
If any command fails, fix it and rerun. Never report done with a red test.
Then append one entry to `docs/build-log/log.md`:
```
## YYYY-MM-DD · Step X.Y
Shipped: ...
Broke: ...
Next: ...
```
and suggest a one-line commit message. Do not run `git commit` yourself.

## Scope and files
- Edit only inside the folders the step names. Default: `frontend/` and `backend/`.
- `spikes/` is throwaway. Code in `frontend/` and `backend/` never imports from `spikes/`.
- Never edit `docs/design.md` or `docs/build-plan.md` unless the step says so.
- Before adding a dependency, name it and give the reason in one line.

## Stack
- `frontend/`: Next.js App Router, TypeScript, Tailwind, Zustand (persist to localStorage),
  Vitest for unit tests, Playwright for browser tests. Deployed on Vercel (root directory `frontend`).
- `backend/`: FastAPI, Python 3.11+, WebSocket `/voice`, SSE `/api/chat`, pytest. Deployed on Render.
- Every external model (ears, brain, mouth) sits behind an interface in `backend/app/providers/`
  with a mock. Mock is the default; the app must run with zero keys.
- Known provider facts (Dec 2026): Gemini free model is `gemini-3.5-flash-lite`; set the lowest
  thinking level or first-token latency is ~5 s. Groq Orpheus TTS needs its terms accepted in the
  Groq console and caps input at roughly 200 characters per request. Groq chat models: pass
  `include_reasoning: false`.

## Security
- API keys live only in backend environment variables. Never in frontend code, `NEXT_PUBLIC_`
  variables, tests, logs, chat messages, or commits.
- `.env` is git-ignored; `.env.example` holds names only. Never ask me to paste a key into chat.
- Never store audio recordings. Never log message content.

## Product rules
- User-facing errors are one plain sentence with a retry path. Never show raw provider errors.
- Never use Muse or Meta names, logos, or claims.
- Keep the data shapes in design.md 4.3, including Message status "interrupted" and `heardText`.
- `<html>` and `<body>` carry `suppressHydrationWarning` (browser extensions add attributes).