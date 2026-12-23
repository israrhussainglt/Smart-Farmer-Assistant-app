# PROGRESS.md — Where AgroDoc stands

Last updated: 2026-12-23

## Status at a glance
| Area | Status |
|---|---|
| Core Q&A (English + Urdu) | ✅ Working, tested end to end with a real Groq key |
| Document upload (PDF/TXT) | ✅ On the main page, open by default (key optional, D-010) |
| Answer from one chosen document | ✅ Working for typed and voice questions |
| Offline answer cache | ✅ Working (tested with a simulated LLM failure) |
| Weather in answers + weather panel | ✅ Working (key fixed; tested Lahore) |
| Website (React + TypeScript) | ✅ `frontend/react/`, served at http://localhost:5000 (D-012, D-013) |
| 5-day forecast + farming alerts | ✅ `/forecast`, shown in the weather panel |
| Several saved conversations, delete document, dark mode | ✅ In the React site |
| Voice Q&A (Urdu + English) | ✅ Built and tested (see below) |
| Automated tests / CI | ❌ Not started |
| Deployment (Hugging Face Space) | ⚠️ Needs `GROQ_API_KEY`, `WEATHER_API_KEY`, `ADMIN_API_KEY` secrets set |

## Done
### 2026-12-23 · React website (D-013)
- Rebuilt the website in React 19 + TypeScript + Vite (`frontend/react/`); Flask serves the build in `dist/`
- New: conversations list (save, reopen, delete), delete document with confirm, 5-day forecast tab with
  rain/heat/frost/wind farming alerts (`GET /forecast`), dark mode (follows the computer, switch in sidebar)
- Tested in the browser:
  - Urdu answer 5 s, English 1.6 s, Listen 0.2 s
  - Forecast showed rain alerts for Lahore (Fri, Sat)
  - Conversations reopen correctly; dark mode works
  - Delete-confirm works ("No" keeps the document); `/documents/delete` gives 404 for unknown names
  - No console errors
- Not tested yet:
  - Real microphone recording in the new site
  - Uploading a file
  - Actually deleting a document (not done, to protect the real knowledge base)

### 2026-12-23 · Professional web dashboard (D-012)
- New three-column dashboard in `frontend/web/`: documents sidebar, conversation with voice mic, Listen and copy,
  context panel with weather, knowledge base stats and sources (document, page, passage) of the latest answer
- Urdu right-to-left / English left-to-right switch; conversation and settings kept in the browser
- Flask now serves the website at `/`; new `GET /weather?city=` endpoint; `start_app.bat` opens http://localhost:5000
- Tested in the browser: Urdu answer ~8 s with weather, English answer 2.2 s, Listen 0.2 s, no console errors
- Not tested yet: recording with a real microphone in the new page, uploading a file from the new page

### 2026-12-22 · Stabilisation (commits `3fc013c`, `fcd0bba`)
- Fixed startup crash with LangChain 1.x (new `langchain_text_splitters` / `langchain_core` imports)
- Fixed new uploads never being saved (content-hash IDs + upsert)
- Switched LLM to `openai/gpt-oss-120b` after Groq retired the Llama models
- Urdu translation by the LLM, shown right-to-left in the UI
- Admin key on `/ingest`, debug off, size and length limits, input validation
- Persistent offline answer cache (`data/cache/answers.json`)
- Safer system prompt (says "not sure", no invented chemical doses)
- Weather call: https, timeout, humidity and wind
- Embedding model loaded once, from the local copy first (works without internet)
- `backend/config.py`, `backend/seed.py`, `.gitignore`, `.env.example`, `start_app.bat`
- Fixed blank Streamlit page by upgrading Starlette, anyio, uvicorn, python-multipart and httpx

### 2026-12-23 · Project docs
- Added `CLAUDE.md`, `DECISIONS.md`, `PROGRESS.md`

### 2026-12-23 · Feature 1: Voice Q&A in Urdu (decision D-009)
- [x] Backend `POST /transcribe`: audio → text with Groq `whisper-large-v3` and a `ur`/`en` language hint
- [x] Backend `POST /speak`: text → MP3 with gTTS (markdown symbols stripped so they aren't read aloud)
- [x] `gTTS` added to `requirements.txt`, `stt_model` added to `config/config.yaml`
- [x] Frontend: 🎤 mic recorder (`st.audio_input`). The question appears in the text box and is answered right away
- [x] Frontend: 🔊 Listen button with an audio player. The answer stays on screen (kept in session state)
- [x] Limits and friendly errors: 10 MB audio cap, allowed formats, empty/silent recordings, 3000-char speech cap
- [x] Urdu answers now render markdown (bold, lists) right-to-left
- [x] Tested: Urdu and English recordings transcribed word for word (~0.5-1 s), full question → answer → audio
      round trip, all error cases; Listen button played a 35 s Urdu clip in the browser
- [ ] Not tested: recording with a real microphone in the browser (the test browser has no mic). Please try it

### 2026-12-23 · Open upload + answer from one document (decision D-010)
- [x] Upload moved to the main page ("1. Add a document"), bilingual labels, admin sidebar removed
- [x] `UPLOAD_REQUIRES_KEY` setting (default off); key field appears only when it's on
- [x] `GET /documents` lists documents; `/query` takes an optional `source` to search one document
- [x] "Answer from" selector; a newly uploaded document is selected automatically; voice uses it too
- [x] Streamlit upload limit set to 20 MB to match the backend (`.streamlit/config.toml`)
- [x] Tested: upload with no key, document list, a question answered only from the chosen file,
      "All documents" still searches everything, key check returns 401 when switched on

### 2026-12-23 · Faster "Listen" (decision D-011)
- [x] Speech split into ≤100-char pieces fetched in parallel: same Urdu answer 146 s → 4.8 s
- [x] Audio cached on disk (`data/cache/tts/`): replay in 0.01 s
- [x] Audio prepared in the background after each answer: Listen ready in ~1 s, or instantly after reading
- [x] Shorter answers (≤ ~150 words): answers now 1.7–2.5 s
- [x] Page no longer re-fetches `/health` and `/documents` (~2 s each) on every click: they are cached
      (frontend 5 min, backend until documents change)
- [x] Browser test: Get Answer 9.9 s → 4.2 s, Listen 6.8 s → 2.4 s, 60 s Urdu clip plays through
- [ ] Not verified: behaviour if Google rate-limits many parallel requests on a busy public server
- [ ] Embedding model still contacts Hugging Face at startup despite `local_files_only=True` (investigate)
- [ ] Dev PC runs out of memory with Chrome + Docker open (backend needs ~1.5 GB free to start)

## Known issues / to do
- [ ] **Replace the weather key** in `.env` with the 32-character key from openweathermap.org
- [x] Personal resume PDF removed from the knowledge base (`POST /documents/delete`) and the database compacted
      (`VACUUM`) so no trace is left in the current file
- [ ] The resume is still in **old Git commits** on GitHub; removing it from history needs a history rewrite
- [ ] Consider not committing `data/processed` (every uploaded document ends up on GitHub)
- [ ] Add a delete button in the UI (the API endpoint exists)
- [ ] Set `UPLOAD_REQUIRES_KEY=1` before deploying publicly (open upload lets anyone add documents)
- [ ] Some uploaded files have long unreadable names (e.g. `9mrSKQ...pdf`); renaming/delete would help
- [ ] Add the secrets to the Hugging Face Space (`GROQ_API_KEY`, `WEATHER_API_KEY`, and `UPLOAD_REQUIRES_KEY=1` + `ADMIN_API_KEY` if public)
- [ ] Not yet verified: the embedding model loading with the internet fully off
- [ ] Old unused `openai 1.3.0` package conflicts with `anyio 4` (harmless for this app)

## Next
Pick the next feature from the roadmap (recommended: 🌦️ forecast + alerts, once the weather key is fixed).

## Roadmap after that
1. 🌦️ 5-day forecast + farming alerts (after the weather key is fixed)  ← recommended next
2. 📸 Crop disease detection from a photo
3. 💬 WhatsApp bot (reuses `/transcribe` and `/speak`)
4. 💰 Mandi prices
5. Engineering: tests + GitHub Actions CI, Docker, error monitoring, user feedback (👍/👎)
