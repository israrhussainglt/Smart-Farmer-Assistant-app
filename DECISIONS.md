# DECISIONS.md — Decision log

Why AgroDoc is built the way it is. Newest first. Each entry: context, decision, alternatives, consequences.

---

## D-013 · Website rebuilt in React + TypeScript + Vite, with conversations, document delete, forecast and dark mode (2026-12-23)
**Context.** The owner asked for the frontend in React. The plain-JS dashboard (D-012) worked, but as
features grow, one 600-line script gets hard to change safely.

**Decision.**
- `frontend/react/`: React 19 + TypeScript (strict) + Vite 7, no UI library. Same design as D-012.
- Code is split into components (Sidebar, Conversation, Composer, ContextPanel), hooks (recorder, speech,
  localStorage) and `lib/` (one `api.ts` for every server call, `i18n.ts` with Urdu/English text checked by TypeScript).
- New features:
  - several saved conversations (sidebar tab)
  - delete a document, with an inline confirm
  - 5-day forecast with farming alerts (new `GET /forecast`)
  - dark mode
- `npm run build` writes `frontend/react/dist`, which Flask serves. **dist/ is committed**, so running the app
  needs only Python (no Node). Flask falls back to `frontend/web` if `dist/` is missing.

**Alternatives.**
- Next.js: needs its own Node server next to Flask.
- Vue or Svelte: smaller communities.
- Keep plain JS: harder to grow.

**Consequences.**
- Changing the UI needs Node and npm, plus a rebuild (`npm run build`) before committing.
- `node_modules/` is git-ignored.
- Alert thresholds are simple rules of thumb (`backend/rag.py`) and should be reviewed with an agronomist.

---

## D-012 · Professional web dashboard served by Flask, replacing Streamlit as the main UI (2026-12-23)
**Context.** The owner wanted a more professional website design. Streamlit limits layout and styling,
and running two servers (Flask + Streamlit) costs memory on a low-RAM machine.

**Decision.**
- New hand-built dashboard in `frontend/web/` (plain HTML/CSS/JS, no build step), served by Flask at `/`.
- Three columns: documents sidebar (choose "Answer from", add a document, language switch), conversation
  (example questions, voice mic, Listen, copy), context panel (weather, knowledge base stats, sources of the
  latest answer with page and passage). Urdu mirrors right-to-left; English left-to-right.
- Fonts: Public Sans (English), Noto Nastaliq Urdu. Palette: crop green, mustard accent, lime-wash, soil.
- New `GET /weather?city=` endpoint for the weather panel.
- Conversation, language, document choice and city are kept in the browser (localStorage).

**Alternatives.** Restyle Streamlit (rejected: limited control); a phone-only PWA (rejected by the owner,
who wants a desktop website).
**Consequences.** One process instead of two. Streamlit stays as a fallback. Fonts load from Google Fonts
(system fonts are used when offline).

---

## D-011 · Faster spoken answers: fewer, parallel TTS requests + background preparation + shorter answers (2026-12-23)
**Context.** "Listen" took 25–146 s. gTTS splits text at every comma and sends one request per piece, one
after another (a 1000-character Urdu answer = 54 requests at ~2.7 s each on our connection).

**Decision.**
- Split text ourselves into ≤100-character pieces (Google's limit) at sentence ends and spaces: 54 → 12 requests.
- Fetch the pieces in parallel (16 at a time) and join the MP3 bytes in order.
- Cache audio on disk (`data/cache/tts/`), so replaying is instant.
- Start making the audio in the background as soon as `/query` returns an answer, with a per-text lock so
  "Listen" waits for that job instead of repeating it.
- System prompt now asks for at most ~150 words / 5 bullets: easier to listen to, and faster to generate and translate.

**Result.** Listen: 1.2 s when pressed immediately, ~0 s after reading; answers 1.7–2.5 s.
**Trade-off.** Audio is prepared even if nobody presses Listen (extra free gTTS requests). Many parallel
requests could be rate-limited by Google; each piece retries once.

---

## D-010 · Open upload on the main page + "Answer from" one document (2026-12-23)
**Context.** The owner wants anyone using the app to add documents from the main page, without an admin
key, and wants questions (typed or spoken) answered from a specific uploaded PDF.

**Decision.**
- Upload moved from the sidebar to the main page as step "1. Add a document".
- The upload key is now **optional**: `UPLOAD_REQUIRES_KEY=0` (default) lets anyone upload;
  `UPLOAD_REQUIRES_KEY=1` brings back the `X-API-Key` check from D-005. The UI shows the key field only when needed.
- New `GET /documents` lists documents. `/query` accepts an optional `source` and then searches only that
  document (Chroma `where` filter). After an upload, that document is selected automatically.
- The answer cache key includes the chosen document, so answers from different documents don't mix.

**Risk accepted.** With open upload, anyone who can reach the app can add documents that shape everyone's
answers (including false advice). Acceptable while the app runs locally. **Set `UPLOAD_REQUIRES_KEY=1`
before deploying publicly**, or move to per-user documents.

---

## D-009 · First new feature: voice questions and spoken answers in Urdu (2026-12-23)
**Context.** The core Q&A works. Our users are small farmers, many of whom read and type Urdu poorly.
A text box is the biggest barrier to adoption.

**Options considered.**
| Feature | Farmer value | Effort | Blockers |
|---|---|---|---|
| **Voice Q&A in Urdu** | Very high (removes the reading barrier) | Low | None. Groq Whisper is already on our account |
| 5-day forecast + alerts | High | Low | Weather API key is currently invalid |
| Photo disease detection | Very high | Medium | Needs a vision model and a labelled-disease knowledge base |
| WhatsApp bot | Very high | High | Meta/Twilio business account and a public server |
| Mandi prices | High | High | No reliable free price source chosen yet |

**Decision.** Build **voice Q&A** first:
- **Speech-to-text:** Groq `whisper-large-v3` (free on our key, supports Urdu). New endpoint `POST /transcribe`.
- **Text-to-speech:** `gTTS` (free, supports Urdu `ur` and English). New endpoint `POST /speak` returning MP3.
  Groq's TTS voices (Orpheus) only support English and Arabic, so they can't do Urdu.
- **UI:** Streamlit's built-in `st.audio_input` mic button, plus a "🔊 Listen" player under each answer.

**Consequences.** Voice and TTS need internet, so offline mode stays text-only. The same `/transcribe`
and `/speak` endpoints will be reused by the WhatsApp bot (farmers send voice notes), so this is also
groundwork for feature #4.

---

## D-008 · LLM: `openai/gpt-oss-120b` on Groq with low reasoning effort (2026-12-22)
Groq retired `llama3-8b-8192` and `llama-3.1-8b-instant`. Of the models available, `gpt-oss-120b` gave
correct, natural Urdu; `gpt-oss-20b` used the wrong verb for "sow". `reasoning_effort: low` keeps replies
around 0.5 s. The model is set in `config/config.yaml` and can be overridden with `LLM_MODEL`.

## D-007 · Urdu translation by the LLM instead of a translation library (2026-12-22)
The `translate` library cut text every 400 characters (mid-word) and produced poor Urdu. The LLM translates
the whole answer at once and keeps crop names, numbers and units correct. Costs one extra LLM call per Urdu answer.

## D-006 · Content-hash chunk IDs with `upsert` (2026-12-22)
Sequential IDs (`doc_0`, `doc_1`…) made every upload after the first collide, so new documents were never saved.
IDs are now `sha256(source + text)`, so re-uploading a file is harmless and never creates duplicates.

## D-005 · Admin API key on `/ingest` (2026-12-22) — now optional, see D-010
Anyone could upload documents and poison the knowledge base with false advice. `/ingest` now requires the
`X-API-Key` header to match `ADMIN_API_KEY`; with no key set, upload is turned off.

## D-004 · Persistent on-disk answer cache for offline use (2026-12-22)
The old cache lived in memory and vanished on restart. Answers (and their Urdu translations) are saved to
`data/cache/answers.json` and returned when the LLM is unreachable. Answers that include weather are not cached,
because weather changes.

## D-003 · Safety-first system prompt (2026-12-22)
The assistant must say when it is unsure and point to the local agriculture extension office, and must never
invent chemical doses. Wrong pesticide advice can harm farmers and crops.

## D-002 · Single config module, paths resolved from project root (2026-12-22)
Paths were relative to wherever the app was started, which broke `python backend/main.py`. `backend/config.py`
resolves everything from the repo root and lets env vars override `config.yaml`.

## D-001 · Base stack: Flask + Streamlit + ChromaDB + Groq (original)
Kept from the original prototype: simple, free-tier friendly, multilingual embeddings
(`paraphrase-multilingual-MiniLM-L12-v2`) so Urdu questions match English documents.
Revisit Streamlit when a mobile app or WhatsApp channel becomes the main interface.
