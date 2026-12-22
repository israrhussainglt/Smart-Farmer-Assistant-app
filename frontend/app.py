import base64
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


st.set_page_config(page_title="AgroDoc", page_icon="🌾")
st.title("AgroDoc: Smart Farmer Assistant")
st.markdown("Ask crop, soil, or weather-related questions and get advice in English or Urdu.")

# Query input section
st.header("Ask a Question")
query = st.text_input("Enter your farming question:", placeholder="e.g., How to improve wheat yield?", max_chars=1000)
location = st.text_input("Enter your location (optional):", placeholder="e.g., Lahore")
language = st.selectbox("Select language:", ["Urdu", "English"], index=0)

if st.button("Get Answer"):
    if query.strip():
        target_lang = "ur" if language == "Urdu" else "en"
        with st.spinner("Thinking…" if target_lang == "en" else "جواب تیار ہو رہا ہے…"):
            result, error = call_backend(
                "/query", {"query": query, "location": location, "target_lang": target_lang}, QUERY_TIMEOUT
            )
        if error:
            st.error(error)
        elif language == "English":
            st.subheader("Answer")
            st.write(result["answer"])
            if result.get("context"):
                with st.expander("Sources Used"):
                    show_sources(result["context"])
        else:
            st.subheader("جواب")
            urdu = html.escape(result["translated_answer"]).replace("\n", "<br>")
            st.markdown(f'<div dir="rtl" style="text-align:right; font-size:1.1em">{urdu}</div>',
                        unsafe_allow_html=True)
            if result.get("context"):
                with st.expander("استعمال شدہ ذرائع"):
                    show_sources(result["context"])
    else:
        st.warning("Please enter a question.")

# Document upload section (admin only)
with st.sidebar:
    st.header("Admin: Upload Documents")
    admin_key = st.text_input("Admin API key", type="password", value=os.getenv("ADMIN_API_KEY", ""))
    uploaded_file = st.file_uploader("Upload a document (PDF or text):", type=["txt", "pdf"])

    if uploaded_file is not None:
        file_type = uploaded_file.name.rsplit(".", 1)[-1].lower()
        raw = uploaded_file.getvalue()

        if file_type == "txt":
            try:
                document = raw.decode("utf-8")
            except UnicodeDecodeError:
                st.error("Text file must be UTF-8 encoded.")
                document = None
            if document is not None:
                st.caption("Preview:")
                st.write(document[:500] + ("..." if len(document) > 500 else ""))
                payload = {"documents": [document], "metadata": [{"source": uploaded_file.name}]}
        else:
            document = raw
            st.write(f"**PDF Uploaded:** {uploaded_file.name}")
            payload = {
                "documents": [base64.b64encode(raw).decode("utf-8")],
                "metadata": [{"source": uploaded_file.name, "type": "pdf"}],
            }

        if document is not None and st.button("Ingest Document"):
            if not admin_key:
                st.error("Enter the admin API key first.")
            else:
                with st.spinner("Processing document…"):
                    result, error = call_backend("/ingest", payload, INGEST_TIMEOUT, {"X-API-Key": admin_key})
                if error:
                    st.error(error)
                else:
                    st.success(result["message"])
