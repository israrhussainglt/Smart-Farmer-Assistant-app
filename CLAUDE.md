# CLAUDE.md — AgroDoc project guide

Guide for Claude (and any developer) working on this repo. Read this first, then
[ARCHITECTURE.md](ARCHITECTURE.md) for how the parts fit together, [PROGRESS.md](PROGRESS.md) for current status and [DECISIONS.md](DECISIONS.md) for why things are the way they are.

## What this is
**AgroDoc** is an AI farming assistant for low-tech farmers in Pakistan. Farmers ask crop, soil
and weather questions in **Urdu or English** and get short, practical answers grounded in trusted
agricultural documents (RAG) plus live weather.

Target user: a small farmer on a cheap Android phone, often with weak internet and limited reading
ability. Every feature should be judged by: *can this farmer use it?*

## Architecture
```
React website (frontend/react, built to dist/, served by Flask at /)  --HTTP JSON-->  Flask API (backend/main.py)
(fallbacks: plain-JS page frontend/web, Streamlit UI frontend/app.py)
                                                   |
                                                   v
                                          AgroDocRAG (backend/rag.py)
                                  ChromaDB  |  Groq LLM  |  OpenWeatherMap  |  answer cache
```

| File | Role |
|---|---|
| `backend/config.py` | Project paths, loads `config/config.yaml` and `.env`. Always import settings from here |
| `backend/main.py` | Flask API and website: `/` (web app), `/health`, `/query`, `/ingest`, `/documents`, `/transcribe`, `/speak`, `/weather`, `/forecast` |
| `backend/rag.py` | Retrieval, LLM calls (`_chat`), Urdu translation, weather, on-disk offline cache |
| `backend/embeddings.py` | Embedding model, loaded once (`get_embedding_function`) |
| `backend/preprocess.py` | PDF/text parsing (pypdf) and chunking |
| `backend/seed.py` | Loads all files in `data/raw/` into ChromaDB |
| `frontend/react/` | Main website (React 19 + TypeScript + Vite). `src/App.tsx` state, `components/`, `hooks/`, `lib/i18n.ts` (all UI text), `lib/api.ts` (all server calls), `styles.css` (light + dark). Build output `dist/` is committed |
| `frontend/web/` | Older plain-JS website, used only if `frontend/react/dist` is missing |
| `frontend/app.py` | Old Streamlit UI (fallback) |
| `backend/voice.py` | Speech-to-text (Groq Whisper) and text-to-speech (gTTS) |
| `config/config.yaml` | Model names, languages, error messages |
| `start_app.bat` | Double-click launcher for Windows |

## Running
```powershell
python backend/main.py                     # API + website on http://localhost:5000 (wait ~10-25s for model load)
cd frontend/react && npm run build         # rebuild the website after changing frontend/react/src
cd frontend/react && npm run dev           # live-reload website on :5173 (API forwarded to :5000)
python -m streamlit run frontend/app.py    # old Streamlit UI on :8501 (optional)
python -m backend.seed                     # (re)load documents from data/raw/
```
Or double-click `start_app.bat`. Secrets go in `.env` (copy from `.env.example`); never commit `.env`.

## Environment facts (learned the hard way)
- Python 3.10 at `C:\Users\I S R A R\AppData\Local\Programs\Python\Python310` is the one with the packages.
- **Groq retires models often.** Current model: `openai/gpt-oss-120b` with `reasoning_effort: low`.
  If you get `model_not_found`, list models with `groq.Groq().models.list()` and update `config/config.yaml`.
  Groq also offers `whisper-large-v3` / `whisper-large-v3-turbo` (speech-to-text).
- `huggingface_hub` 1.6 closes its HTTP client after one network error ("client has been closed").
  The embedding model is loaded with `local_files_only=True` first to avoid needing the network.
- Internet on the dev machine is unreliable; distinguish network errors (`getaddrinfo failed`) from code bugs.
- Streamlit 1.64 needs `starlette>=0.46`, `anyio>=4`, `uvicorn>=0.30`; an old FastAPI once held these back
  and caused a blank page.
- Windows console is cp1252: set `PYTHONIOENCODING=utf-8` when printing Urdu in scripts.

## Conventions
- Keep answers farmer-friendly: short, simple, practical. Never invent pesticide/fertilizer doses.
- Every user-facing string must exist in **both Urdu and English**; Urdu text is shown right-to-left.
  In the React site add strings to both objects in `frontend/react/src/lib/i18n.ts` (TypeScript enforces this).
- After any change in `frontend/react/src`, run `npm run build` and commit `dist/` too, or Flask keeps serving the old build.
- Network calls always have a timeout and a friendly fallback message, never a stack trace to the user.
- Settings: `config/config.yaml` for non-secrets, `.env` for secrets; env vars override yaml.
- Chunk IDs are content hashes and written with `upsert`, so re-ingesting a file never duplicates it.
- Test against a **copy** of `data/processed` (set `CHROMA_DIR`) so the real knowledge base is not changed.
- Update [PROGRESS.md](PROGRESS.md) when a task is finished and [DECISIONS.md](DECISIONS.md) when a
  significant choice is made.
