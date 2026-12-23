

# 🌾 AgroDoc: Smart Farmer Assistant

> How it is built: see [ARCHITECTURE.md](ARCHITECTURE.md).

**AgroDoc** is a multilingual AI-powered assistant designed to support low-tech farmers by answering crop, soil, and weather-related queries. Using cutting-edge **Retrieval-Augmented Generation (RAG)**, AgroDoc provides context-aware responses based on trusted agricultural documents and real-time weather data, in **English** or **Urdu**.

---

## 🚀 Features

* 🌐 **Multilingual Support** — Ask questions in English or Urdu
* 🎤 **Voice Questions** — Speak your question in Urdu or English (Groq Whisper)
* 🔊 **Listen to Answers** — Answers read aloud in Urdu or English (gTTS)
* 📄 **PDF Document Ingestion** — Upload agricultural manuals from the main page and ask questions about a chosen document
* ☁️ **Weather Integration** — Real-time, location-specific weather data
* 🔌 **Offline Support** — Basic functionalities available without internet
* 🧑‍🌾 **User-Centric Design** — Simple UI built with non-technical users in mind

---

## 🧠 System Architecture

| Layer         | Technology                                           |
| ------------- | ---------------------------------------------------- |
| **Frontend**  | React 19 + TypeScript + Vite (built site served by Flask); Streamlit fallback |
| **Backend**   | Flask (API handling and RAG logic)                   |
| **LLM**       | Groq: openai/gpt-oss-120b (configurable)             |
| **Embedding** | HuggingFace: `paraphrase-multilingual-MiniLM-L12-v2` |
| **Vector DB** | ChromaDB (document retrieval and storage)            |
| **APIs**      | OpenWeatherMap (weather); Urdu translation via LLM   |
| **Voice**     | Groq Whisper (speech-to-text), gTTS (text-to-speech) |

---

## 🛠️ Setup Instructions

### ✅ Prerequisites

* Python 3.8+
* [virtualenv](https://docs.python.org/3/library/venv.html) (recommended)

### 📦 Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/yourusername/agrodoc.git
   cd agrodoc
   ```

2. **Create and activate virtual environment**

   ```bash
   python -m venv venv
   source venv/bin/activate       # For Windows: venv\Scripts\activate
   ```

3. **Install dependencies**

   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your keys:

   ```env
   GROQ_API_KEY="your_groq_api_key"
   WEATHER_API_KEY="your_openweathermap_api_key"
   UPLOAD_REQUIRES_KEY=0                  # 1 = uploaders must enter ADMIN_API_KEY
   ADMIN_API_KEY="a_long_random_secret"
   BACKEND_URL="http://localhost:5000"
   ```

5. **(Optional) Load the documents in `data/raw/`**

   ```bash
   python -m backend.seed
   ```

---

## ▶️ Running the Application

### Start the Backend

```bash
python backend/main.py
```

### Start the Frontend (in another terminal)

```bash
python backend/main.py   # then open http://localhost:5000
# change the website: cd frontend/react && npm install && npm run build
# optional old UI: streamlit run frontend/app.py
```

Then open [http://localhost:8501](http://localhost:8501) in your browser.

---

## 📡 API Endpoints

| Method | Endpoint  | Description                           |
| ------ | --------- | ------------------------------------- |
| GET    | `/health` | Health check for backend service      |
| POST   | `/ingest` | Ingest new documents into ChromaDB (`X-API-Key` header if `UPLOAD_REQUIRES_KEY=1`) |
| GET    | `/documents` | List uploaded documents and their chunk counts |
| POST   | `/documents/delete` | `{"source": "file name"}` → remove a document |
| POST   | `/query`  | Get an AI-generated answer (optional `source` = answer from one document) |
| POST   | `/transcribe` | Voice recording (`audio` file, `language`) → text |
| POST   | `/speak`  | `{"text", "lang"}` → MP3 audio of the text |

### Sample Request (Query)

```json
{
  "query": "What crops are best in August?",
  "location": "Gilgit",
  "target_lang": "ur"
}
```

---

## 📁 Project Structure

```
agrodoc/
│
├── backend/
│   ├── config.py       # paths, config.yaml and env settings
│   ├── main.py         # Flask API
│   ├── rag.py          # retrieval, LLM, translation, weather, offline cache
│   ├── embeddings.py
│   ├── preprocess.py   # PDF/text parsing and chunking
│   └── seed.py         # load data/raw/ into the knowledge base
├── frontend/
│   ├── react/          # Main website: React + TypeScript + Vite (src/, built dist/)
│   ├── web/            # Older plain-JS website (fallback)
│   └── app.py          # Old Streamlit UI (fallback)
├── config/config.yaml
├── data/raw/           # source documents
├── data/processed/     # ChromaDB vector store
├── requirements.txt
├── .env.example
└── README.md
```

---

## 🌍 Use Cases

* Localized farming recommendations in native languages
* Smart weather-based crop planning
* On-field support for remote or low-infrastructure regions

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).

---

## 🤝 Contributing

Contributions are welcome! Feel free to fork the repo, open issues, or submit pull requests.

---

## 📬 Contact

**Israr Hussain**
📧 Email: [your.email@example.com](israrmir606@gmail.com)
🔗 GitHub: [github.com/yourusername](https://github.com/IsrarHussain747)

