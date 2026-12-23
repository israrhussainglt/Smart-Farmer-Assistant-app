# DECISIONS.md — Decision log

Why AgroDoc is built the way it is. Newest first. Each entry: context, decision, alternatives, consequences.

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
