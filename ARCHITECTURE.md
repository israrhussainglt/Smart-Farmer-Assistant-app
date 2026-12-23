# ARCHITECTURE.md — How AgroDoc is built

This explains how the pieces of AgroDoc fit together and how a question becomes an answer.
For current status see [PROGRESS.md](PROGRESS.md); for the reasons behind choices see [DECISIONS.md](DECISIONS.md).

---

## 1. The big picture

AgroDoc is **one Python server** (Flask) that does two jobs:
1. It serves the **website** (HTML, CSS, JavaScript) at `http://localhost:5000/`.
2. It provides the **API** the website calls (`/query`, `/transcribe`, `/speak`, …).

```
 ┌──────────────────────────── Browser (farmer / user) ────────────────────────────┐
 │  Web dashboard  frontend/web/  (index.html + assets/app.css + assets/app.js)     │
 │  Documents sidebar │ Conversation (text, mic, Listen) │ Weather · KB · Sources    │
 │  Keeps chat, language, chosen document and city in localStorage                   │
 └───────────────┬──────────────────────────────────────────────────────────────────┘
                 │  HTTP + JSON  (same origin, no CORS needed)
 ┌───────────────▼──────────────────────────────────────────────────────────────────┐
 │  Flask server  backend/main.py   (port 5000)                                     │
 │   /  (website)   /health  /documents  /documents/delete  /ingest                 │
 │   /query  /transcribe  /speak  /weather                                          │
 └──┬──────────────────┬───────────────────┬──────────────────────┬─────────────────┘
    │                  │                   │                      │
 ┌──▼──────────┐  ┌────▼────────────┐ ┌────▼───────────────┐ ┌────▼───────────────┐
 │ AgroDocRAG  │  │ preprocess.py   │ │ voice.py           │ │ config.py          │
 │ rag.py      │  │ + embeddings.py │ │ Whisper STT, gTTS  │ │ paths, .env, yaml  │
 └──┬───┬───┬──┘  └────┬────────────┘ └────┬─────────┬─────┘ └────────────────────┘
    │   │   │          │                   │         │
    │   │   │     ┌────▼──────────────┐    │         │
    │   │   └────►│ ChromaDB          │    │         │
    │   │         │ data/processed/   │    │         │
    │   │         └───────────────────┘    │         │
    │   └──► Groq LLM (gpt-oss-120b) ◄─────┘(Whisper)│
    └──────► OpenWeatherMap                          └──► Google Translate TTS (gTTS)
```

The old **Streamlit UI** (`frontend/app.py`, port 8501) still works. It calls the same API over HTTP,
but it is only a fallback now.

---

## 2. Folders and files

```
Smart-Farmer-Assistant-app/
├── backend/
│   ├── main.py          Flask app: website + API routes, upload key check, background speech warm-up
│   ├── rag.py           AgroDocRAG: ChromaDB store/search, LLM answer, Urdu translation, weather, answer cache
│   ├── voice.py         Speech-to-text (Groq Whisper) and text-to-speech (gTTS, parallel + disk cache)
│   ├── embeddings.py    Multilingual embedding model, loaded once (local files first)
│   ├── preprocess.py    PDF/text → plain text → 1000-char chunks (200 overlap)
│   ├── config.py        ROOT_DIR, CHROMA_DIR, CACHE_FILE, loads .env and config/config.yaml
│   └── seed.py          `python -m backend.seed`: loads every file in data/raw/ into ChromaDB
├── frontend/
│   ├── web/             Main website (served by Flask)
│   │   ├── index.html
│   │   └── assets/      app.css, app.js, icon-192.png
│   └── app.py           Old Streamlit UI (fallback)
├── config/config.yaml   Model names, languages, error messages (no secrets)
├── data/
│   ├── raw/             Source documents for seeding
│   ├── processed/       ChromaDB database (collection "agri_docs")
│   └── cache/           answers.json (offline answers), tts/*.mp3 (spoken answers) — git-ignored
├── .env                 Secrets (never committed) — copy from .env.example
└── start_app.bat        Double-click launcher: starts the server, opens the website
```

---

## 3. Components

### 3.1 Website — `frontend/web/`
Plain HTML/CSS/JavaScript, no build step and no framework.

| Area | What it does | API used |
|---|---|---|
| Documents sidebar | Pick "Answer from" (all or one document), add a PDF/TXT, switch اردو / English, clear chat | `/documents`, `/ingest` |
| Conversation | Example questions, typed question, mic recording, answer with Listen and Copy | `/query`, `/transcribe`, `/speak` |
| Weather panel | Current weather for the saved city; the city is also sent with each question | `/weather` |
| Knowledge base panel | Number of documents, searchable parts, AI model | `/health`, `/documents` |
| Sources panel | Which documents/passages the latest answer used | (from `/query` response) |

- **Languages:** every label exists in Urdu and English (`T` dictionary in `app.js`). Urdu sets
  `<html dir="rtl">`, so the whole layout mirrors.
- **Saved in the browser (localStorage):** last 40 messages, language, chosen document, city.
- **Safety:** answers are HTML-escaped before a small markdown renderer adds bold and lists.
- **Voice recording:** `MediaRecorder` (webm/opus), press to start and press again to send. Recording
  stops automatically after 60 s, and recordings under 0.7 s are rejected.

### 3.2 API server — `backend/main.py`

| Route | Method | Input | Output |
|---|---|---|---|
| `/` | GET | – | The website (`frontend/web/index.html`) |
| `/health` | GET | – | `status`, chunk count, model, `upload_requires_key` |
| `/documents` | GET | – | List of `{source, chunks}` |
| `/documents/delete` | POST | `{"source"}` | Removes that document's chunks (needs key if enabled) |
| `/ingest` | POST | `{"documents":[text or base64 PDF], "metadata":[{"source","type"}]}` | Number of chunks added |
| `/query` | POST | `{"query","target_lang","location","source"}` | `answer`, `translated_answer`, `context[]` |
| `/transcribe` | POST | multipart `audio` + `language` | `{"text"}` |
| `/speak` | POST | `{"text","lang"}` | `audio/mpeg` |
| `/weather` | GET | `?city=` | temp, feels_like, humidity, wind, description, icon |

Limits: question ≤ 1000 chars, upload ≤ 20 MB (`MAX_UPLOAD_MB`), audio ≤ 10 MB, speech text ≤ 3000 chars.
When `UPLOAD_REQUIRES_KEY=1`, `/ingest` and `/documents/delete` require the `X-API-Key` header
to match `ADMIN_API_KEY`.

### 3.3 RAG engine — `backend/rag.py` (`AgroDocRAG`)
- **Store:** ChromaDB `PersistentClient` at `data/processed`, collection `agri_docs`.
  Chunk ID = `sha256(source::text)`, written with `upsert`, so re-uploading a file never duplicates it.
- **Search:** `retrieve_context(query, top_k=5, source=None)`. Takes the top 5 chunks by embedding
  similarity, optionally filtered to one document with `where={"source": ...}`.
- **Answer:** `_chat()` calls Groq with `SYSTEM_PROMPT`. The prompt asks for short, practical,
  farmer-friendly answers (~150 words, ≤ 5 bullets), says "not sure" when unsure, and never invents
  pesticide or fertilizer doses.
- **Urdu:** the answer is produced in English and then translated by a second LLM call.
- **Weather:** OpenWeatherMap current weather (https, with timeout), added to the context as one more "document".
- **Offline cache:** `data/cache/answers.json`, keyed by normalized question, `@@source` and `::lang`.
  It is used when the LLM call fails (for example, no internet).

### 3.4 Voice — `backend/voice.py`
- **Speech → text:** Groq `whisper-large-v3` with a language hint (`ur` / `en`).
- **Text → speech:** gTTS.
  - Markdown is removed, then the text is split into ≤ 100-char pieces at sentence ends.
  - 16 pieces are fetched in parallel and the MP3 bytes are joined.
  - The result is cached at `data/cache/tts/<sha>.mp3`, with a per-text lock so the same audio is never made twice.
- **Warm-up:** after every `/query`, `main.py` starts making the audio in a background thread, so
  **Listen** is usually instant.

### 3.5 Documents in — `preprocess.py` + `embeddings.py`
- PDFs are read with `pypdf` (all pages joined); text files are used as-is.
- Text is split with `RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)`.
- Embeddings use `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, which works for Urdu and English.
  It is loaded once, trying `local_files_only=True` first so startup works without internet.

### 3.6 Configuration — `backend/config.py`
- Non-secrets live in `config/config.yaml`: `llm_model`, `reasoning_effort`, `stt_model`, `embedding_model`,
  languages and error messages.
- Secrets live in `.env`: `GROQ_API_KEY`, `WEATHER_API_KEY`, `ADMIN_API_KEY`, `UPLOAD_REQUIRES_KEY`, `BACKEND_URL`.
- Environment variables override yaml: `LLM_MODEL`, `EMBEDDING_MODEL`, `CHROMA_DIR`, `CACHE_FILE`.

---

## 4. Main flows

### 4.1 Asking a question (typed)
```
Browser                     Flask /query                 AgroDocRAG                    Outside
  │ POST {query, lang,        │                              │                             │
  │  city, source} ──────────►│ validate ───────────────────►│ embed query, search Chroma  │
  │                           │                              │  (top 5, maybe 1 document)  │
  │                           │                              │ weather(city) ─────────────►│ OpenWeatherMap
  │                           │                              │ LLM answer (English) ──────►│ Groq
  │                           │                              │ LLM translate (if Urdu) ───►│ Groq
  │                           │                              │ save to offline cache       │
  │                           │◄─────────────────────────────│ {answer, translated, context}
  │                           │ start background speech ───────────────────────────────────► gTTS (cached mp3)
  │◄──────────────────────────│ JSON                         │                             │
  │ show answer + sources     │                              │                             │
```
Typical times on the dev machine: English ~2 s; Urdu ~4–8 s (extra translation call, plus weather).

### 4.2 Asking by voice
1. The browser records webm audio, then `POST /transcribe` → Groq Whisper → text (~1 s).
2. That text goes through the normal `/query` flow (4.1). The question is marked "asked by voice".

### 4.3 Listen
`POST /speak {text, lang}`. The MP3 usually already exists in `data/cache/tts/` because of the
background warm-up, so it plays in under a second. The browser also keeps it for the session.

### 4.4 Adding a document
1. The browser reads the file. PDFs are sent as base64, text as plain text. Then it calls `POST /ingest`.
2. `preprocess.py` extracts and chunks the text, `embeddings.py` embeds the chunks, and `rag.store_documents` upserts them.
3. The source list cache is cleared. The website reloads `/documents` and selects the new file as "Answer from".

### 4.5 When something fails
| Failure | What the user sees |
|---|---|
| Server not reachable / timeout | "Couldn't reach the server…", in their language, with a **Try again** button |
| LLM fails (no internet) | Saved answer from the offline cache, if this question was answered before |
| No cached answer | Friendly "Sorry, I couldn't generate an answer" from `config.yaml` |
| Weather key or city wrong | Weather panel explains the problem; answers still work without weather |
| Microphone blocked | Message explaining how to allow the microphone |

Network calls always have timeouts, and errors never show a stack trace to the user.

---

## 5. Data stored

| Where | What | In git? |
|---|---|---|
| `data/raw/` | Original documents for seeding | Yes |
| `data/processed/` | ChromaDB (chunks + embeddings + `source` metadata) | Yes (consider removing) |
| `data/cache/answers.json` | Offline answers | No |
| `data/cache/tts/*.mp3` | Spoken answers | No |
| Browser localStorage | Chat history, language, chosen document, city | Per user's browser |

---

## 6. Running and deploying
- **Local:** double-click `start_app.bat`, or run `python backend/main.py`, then open http://localhost:5000.
- **Memory:** the server needs about 1.5 GB of free RAM (embedding model + ChromaDB).
- **Before putting it on the internet:**
  - Set `UPLOAD_REQUIRES_KEY=1` and a strong `ADMIN_API_KEY`.
  - Run behind HTTPS; browsers only allow the microphone on https or localhost.
  - Use a production WSGI server (e.g. waitress or gunicorn) instead of Flask's dev server.

---

## 7. Known limits and next steps
- Sources show the document and passage but not the **page number**, because PDFs are joined before chunking.
- Each Urdu answer needs two LLM calls (answer + translation).
- One process holds the model in memory; not built for many users at once yet.
- No automated tests or CI yet.
- gTTS and Groq depend on internet access; only previously answered questions work offline.
