# My Voice Companion: rules for the AI

Source of truth: `docs/design.md` (v1.2). Step order: `docs/build-plan.md`.
If a request conflicts with either, stop and say so before writing code.

## Scope
- Work on ONE build-plan step at a time. Do not build anything from a later stage (long-term memory, tools, file upload, accounts, wake word, app-store builds), even if it looks easy.
- `spikes/` is throwaway. Code in `frontend/` and `backend/` never imports from `spikes/`.
- Before adding a dependency, name it and give the reason in one line.

## Stack
- `frontend/`: Next.js App Router, TypeScript, Tailwind, Zustand (persist to localStorage). Deployed on Vercel.
- `backend/`: FastAPI, Python 3.11+, WebSocket `/voice`, SSE `/api/chat`. Deployed on Render.
- Every external model (ears, brain, mouth) sits behind an interface in `backend/app/providers/` with a mock. Mock is the default; the app must run with zero keys.

## Security
- API keys live only in backend environment variables. Never in frontend code, `NEXT_PUBLIC_` variables, tests, logs, or commits.
- `.env` is git-ignored; `.env.example` holds names only.
- Never store audio recordings. Never log message content.

## Product rules
- User-facing errors are one plain sentence with a retry path. Never show raw provider errors.
- Never use Muse or Meta names, logos, or claims.
- Keep the data shapes in design.md 4.3, including Message status "interrupted" and `heardText`.

## How to work with me
- Before writing code, give a 3-5 line plan. Then do it.
- Keep changes small. After each change, tell me how to test it in 1-3 steps.
- When a step works, suggest a one-line commit message.
- Explain any new concept in 1-3 plain sentences.
