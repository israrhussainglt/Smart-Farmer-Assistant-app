import base64
import hashlib
import html
import logging
import os

import requests
import streamlit as st
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Backend API URL
BACKEND_URL = os.getenv("BACKEND_URL", "https://IsrarHussain-farmer-app.hf.space").rstrip("/")
QUERY_TIMEOUT = 90
INGEST_TIMEOUT = 300
VOICE_TIMEOUT = 60


def call_backend(path: str, payload: dict, timeout: int, headers: dict = None):
    """POST to the backend and return (json, error_message)."""
    try:
        response = requests.post(f"{BACKEND_URL}{path}", json=payload, headers=headers or {}, timeout=timeout)
    except requests.Timeout:
        return None, "The server took too long to respond. Please try again."
    except requests.RequestException as e:
        logger.error(f"Backend connection failed: {e}")
        return None, "Could not connect to the server. Please check your internet connection."
    try:
        data = response.json()
    except ValueError:
        return None, f"Unexpected server response (HTTP {response.status_code})"
    if not response.ok or "error" in data:
        return None, data.get("error", f"HTTP {response.status_code}")
    return data, None


def get_backend(path: str, timeout: int = 15):
    """GET from the backend and return json, or None on any problem."""
    try:
        response = requests.get(f"{BACKEND_URL}{path}", timeout=timeout)
        return response.json() if response.ok else None
    except (requests.RequestException, ValueError):
        return None


@st.cache_data(ttl=300, show_spinner=False)
def get_health():
    return get_backend("/health") or {}


@st.cache_data(ttl=300, show_spinner=False)
def get_documents():
    return (get_backend("/documents") or {}).get("documents", [])


def show_sources(context):
    seen = set()
    for ctx in context:
        source = ctx.get("metadata", {}).get("source", "unknown")
        snippet = ctx.get("text", "").replace("\n", " ")
        if len(snippet) > 200:
            snippet = snippet[:200] + "…"
        if (source, snippet) in seen:
            continue
        seen.add((source, snippet))
        st.markdown(f"- **{source}**: {snippet}")


LABELS = {
    "en": {
        "mic": "🎤 Tap to ask by voice",
        "mic_help": "1️⃣ Tap the 🎤 microphone · 2️⃣ Speak your question · 3️⃣ Tap the red ⏹ square to send",
        "heard": "You asked",
        "listening": "Understanding your voice…",
        "thinking": "Thinking…",
        "answer": "Answer",
        "sources": "Sources Used",
        "listen": "🔊 Listen to the answer",
        "making_audio": "Preparing audio…",
        "empty": "Please type or speak a question.",
        "upload_header": "📄 1. Add a document (optional)",
        "upload_help": "Upload a farming guide (PDF or text). Your questions can then be answered from it.",
        "upload_label": "Choose a PDF or text file",
        "upload_button": "Add document",
        "processing": "Reading the document… big PDFs can take a few minutes. Please keep this page open.",
        "key_label": "Upload key",
        "ask_header": "❓ 2. Ask a question",
        "answer_from": "Answer from",
        "all_docs": "📚 All documents",
    },
    "ur": {
        "mic": "🎤 آواز سے سوال پوچھنے کے لیے دبائیں",
        "mic_help": "1️⃣ مائیک 🎤 دبائیں · 2️⃣ اپنا سوال بولیں · 3️⃣ بھیجنے کے لیے سرخ ⏹ چوکور دبائیں",
        "heard": "آپ کا سوال",
        "listening": "آپ کی آواز سمجھی جا رہی ہے…",
        "thinking": "جواب تیار ہو رہا ہے…",
        "answer": "جواب",
        "sources": "استعمال شدہ ذرائع",
        "listen": "🔊 جواب سنیں",
        "making_audio": "آواز تیار ہو رہی ہے…",
        "empty": "براہ کرم سوال لکھیں یا بول کر پوچھیں۔",
        "upload_header": "📄 1. دستاویز شامل کریں (اختیاری)",
        "upload_help": "کھیتی باڑی کی کوئی گائیڈ (PDF یا ٹیکسٹ) اپ لوڈ کریں۔ پھر آپ کے سوالوں کے جواب اس سے دیے جا سکیں گے۔",
        "upload_label": "PDF یا ٹیکسٹ فائل منتخب کریں",
        "upload_button": "دستاویز شامل کریں",
        "processing": "دستاویز پڑھی جا رہی ہے… بڑی PDF میں چند منٹ لگ سکتے ہیں۔ براہ کرم یہ صفحہ کھلا رکھیں۔",
        "key_label": "اپ لوڈ کی",
        "ask_header": "❓ 2. سوال پوچھیں",
        "answer_from": "جواب کس دستاویز سے",
        "all_docs": "📚 تمام دستاویزات",
    },
}


def transcribe(audio_file, lang: str):
    """Send a voice recording to the backend; return (text, error)."""
    try:
        response = requests.post(
            f"{BACKEND_URL}/transcribe",
            files={"audio": ("question.wav", audio_file.getvalue(), "audio/wav")},
            data={"language": lang},
            timeout=VOICE_TIMEOUT,
        )
        data = response.json()
    except requests.RequestException:
        return None, "Could not connect to the server. Please check your internet connection."
    except ValueError:
        return None, f"Unexpected server response (HTTP {response.status_code})"
    if not response.ok or "error" in data:
        return None, data.get("error", f"HTTP {response.status_code}")
    return data["text"], None


def get_speech(text: str, lang: str):
    """Ask the backend to read text aloud; return (mp3_bytes, error)."""
    try:
        response = requests.post(f"{BACKEND_URL}/speak", json={"text": text, "lang": lang}, timeout=VOICE_TIMEOUT)
    except requests.RequestException:
        return None, "Could not connect to the server. Please check your internet connection."
    if response.ok and response.headers.get("Content-Type", "").startswith("audio/"):
        return response.content, None
    try:
        return None, response.json().get("error", f"HTTP {response.status_code}")
    except ValueError:
        return None, f"Unexpected server response (HTTP {response.status_code})"


def ask(question: str, location: str, lang: str, source=None):
    """Get an answer and keep it in the session so it survives reruns (e.g. pressing Listen)."""
    with st.spinner(LABELS[lang]["thinking"]):
        result, error = call_backend(
            "/query", {"query": question, "location": location, "target_lang": lang, "source": source},
            QUERY_TIMEOUT
        )
    st.session_state.answer_audio = None
    if error:
        st.session_state.result = None
        st.error(error)
    else:
        st.session_state.result = {"lang": lang, **result}


st.set_page_config(page_title="AgroDoc", page_icon="🌾")
st.title("AgroDoc: Smart Farmer Assistant")
st.markdown("Ask crop, soil, or weather-related questions by typing or speaking, and get advice in English or Urdu.")

ALL_DOCS = "__all__"
for key, default in {"result": None, "answer_audio": None, "last_audio_id": None, "query": "",
                     "source_choice": ALL_DOCS}.items():
    st.session_state.setdefault(key, default)

language = st.selectbox("Select language / زبان منتخب کریں:", ["Urdu", "English"], index=0)
lang = "ur" if language == "Urdu" else "en"
text = LABELS[lang]

# ---------- 1. Upload a document ----------
st.header(text["upload_header"])
st.caption(text["upload_help"])
health = get_health()
uploaded_file = st.file_uploader(text["upload_label"], type=["txt", "pdf"])
upload_key = ""
if health.get("upload_requires_key"):
    upload_key = st.text_input(text["key_label"], type="password", value=os.getenv("ADMIN_API_KEY", ""))

if uploaded_file is not None:
    file_type = uploaded_file.name.rsplit(".", 1)[-1].lower()
    raw = uploaded_file.getvalue()
    payload = None
    if file_type == "txt":
        try:
            document = raw.decode("utf-8")
            payload = {"documents": [document], "metadata": [{"source": uploaded_file.name}]}
        except UnicodeDecodeError:
            st.error("Text file must be UTF-8 encoded.")
    else:
        payload = {
            "documents": [base64.b64encode(raw).decode("utf-8")],
            "metadata": [{"source": uploaded_file.name, "type": "pdf"}],
        }

    if payload and st.button(text["upload_button"]):
        with st.spinner(text["processing"]):
            headers = {"X-API-Key": upload_key} if upload_key else None
            ingested, error = call_backend("/ingest", payload, INGEST_TIMEOUT, headers)
        if error:
            st.error(error)
        else:
            st.success(f"✅ {uploaded_file.name}: {ingested['message']}")
            # Answer the next questions from the document that was just added
            st.session_state.source_choice = uploaded_file.name
            get_documents.clear()  # show the new document in the "Answer from" list

# ---------- 2. Ask a question ----------
st.header(text["ask_header"])

docs = get_documents()
doc_names = [d["source"] for d in docs]
options = [ALL_DOCS] + doc_names
if st.session_state.source_choice not in options:
    st.session_state.source_choice = ALL_DOCS
st.selectbox(
    text["answer_from"],
    options,
    format_func=lambda name: text["all_docs"] if name == ALL_DOCS else f"📄 {name}",
    key="source_choice",
)
source = None if st.session_state.source_choice == ALL_DOCS else st.session_state.source_choice

location = st.text_input("Enter your location (optional):", placeholder="e.g., Lahore")

# Voice question: transcribe once per new recording, then answer straight away
voice = st.audio_input(text["mic"])
st.caption(text["mic_help"])
voice_question = None
if voice is not None:
    audio_id = hashlib.sha256(voice.getvalue()).hexdigest()
    if audio_id != st.session_state.last_audio_id:
        st.session_state.last_audio_id = audio_id
        with st.spinner(text["listening"]):
            heard, error = transcribe(voice, lang)
        if error:
            st.error(error)
        else:
            st.session_state.query = heard  # show it in the box so the farmer can check or edit it
            voice_question = heard

query = st.text_input("Enter your farming question:", placeholder="e.g., How to improve wheat yield?",
                      max_chars=1000, key="query")

if voice_question:
    ask(voice_question, location, lang, source)
elif st.button("Get Answer"):
    if query.strip():
        ask(query, location, lang, source)
    else:
        st.warning(text["empty"])

# Answer (kept in session state so the Listen button doesn't clear it)
result = st.session_state.result
if result:
    r_lang = result["lang"]
    r_text = LABELS[r_lang]
    answer = result["translated_answer"] if r_lang == "ur" else result["answer"]
    st.subheader(r_text["answer"])
    if r_lang == "ur":
        # Blank lines around the text let Streamlit render the markdown (bold, lists) inside the RTL block
        safe = html.escape(answer, quote=False)
        st.markdown(f'<div dir="rtl" style="text-align:right; font-size:1.1em">\n\n{safe}\n\n</div>',
                    unsafe_allow_html=True)
    else:
        st.write(answer)

    if st.button(r_text["listen"]):
        with st.spinner(r_text["making_audio"]):
            audio, error = get_speech(answer, r_lang)
        if error:
            st.error(error)
        st.session_state.answer_audio = audio
    if st.session_state.answer_audio:
        st.audio(st.session_state.answer_audio, format="audio/mp3", autoplay=True)

    if result.get("context"):
        with st.expander(r_text["sources"]):
            show_sources(result["context"])
