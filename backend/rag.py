import hashlib
import json
import logging
import os
import threading
from typing import Dict, List, Optional

import chromadb
import groq
import requests

from backend.config import CACHE_FILE, CHROMA_DIR, get_config
from backend.embeddings import get_embedding_function

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are AgroDoc, a smart farmer assistant for farmers in Pakistan. "
    "Answer using the provided context and, when given, the local weather. "
    "Use clear, simple language suitable for low-tech farmers. Keep answers short and practical: "
    "at most about 150 words and at most 5 bullet points, because many farmers listen to the answer. "
    "If the context does not contain the answer, say you are not sure and suggest contacting the "
    "local agriculture extension office. Never invent pesticide or fertilizer doses; when you mention "
    "a chemical, remind the farmer to follow the label and local expert advice."
)

LANGUAGE_NAMES = {"ur": "Urdu", "en": "English"}


# Farming alert thresholds for the forecast (simple, conservative rules of thumb)
RAIN_PROBABILITY_ALERT = 0.6   # 60% chance of rain
RAIN_MM_ALERT = 5.0            # mm in a day
HEAT_ALERT_C = 40.0
FROST_ALERT_C = 2.0
WIND_ALERT_MS = 10.0           # spraying drifts above this


def summarise_forecast(data: Dict) -> Dict:
    """Turn OpenWeatherMap's 3-hourly forecast into one row per local day with alert codes."""
    from datetime import datetime, timedelta, timezone

    city = data.get("city") or {}
    offset = timedelta(seconds=city.get("timezone", 0))
    days: Dict[str, Dict] = {}
    for item in data.get("list", []):
        local = datetime.fromtimestamp(item["dt"], tz=timezone.utc) + offset
        key = local.strftime("%Y-%m-%d")
        main, wind = item.get("main", {}), item.get("wind", {})
        rain = (item.get("rain") or {}).get("3h", 0.0)
        weather = (item.get("weather") or [{}])[0]
        d = days.setdefault(key, {"date": key, "min": main.get("temp_min"), "max": main.get("temp_max"),
                                  "rain_mm": 0.0, "pop": 0.0, "wind_max": 0.0, "humidity": [],
                                  "icon": weather.get("icon", ""), "description": weather.get("description", "")})
        d["min"] = min(d["min"], main.get("temp_min", d["min"]))
        d["max"] = max(d["max"], main.get("temp_max", d["max"]))
        d["rain_mm"] += rain
        d["pop"] = max(d["pop"], item.get("pop", 0.0))
        d["wind_max"] = max(d["wind_max"], wind.get("speed", 0.0))
        if main.get("humidity") is not None:
            d["humidity"].append(main["humidity"])
        if 11 <= local.hour <= 14:  # midday picture represents the day
            d["icon"], d["description"] = weather.get("icon", d["icon"]), weather.get("description", d["description"])

    out = []
    for d in list(days.values())[:5]:
        hum = d.pop("humidity")
        d["humidity"] = round(sum(hum) / len(hum)) if hum else None
        d["rain_mm"] = round(d["rain_mm"], 1)
        d["pop"] = round(d["pop"], 2)
        alerts = []
        if d["pop"] >= RAIN_PROBABILITY_ALERT or d["rain_mm"] >= RAIN_MM_ALERT:
            alerts.append("rain")
        if d["max"] is not None and d["max"] >= HEAT_ALERT_C:
            alerts.append("heat")
        if d["min"] is not None and d["min"] <= FROST_ALERT_C:
            alerts.append("frost")
        if d["wind_max"] >= WIND_ALERT_MS:
            alerts.append("wind")
        d["alerts"] = alerts
        out.append(d)
    return {"city": city.get("name", ""), "days": out}


def _normalize(query: str) -> str:
    return " ".join(query.lower().split())


def _chunk_id(text: str, metadata: Dict) -> str:
    """Stable ID from source + content, so re-uploading the same file doesn't create duplicates."""
    key = f"{metadata.get('source', '')}::{text}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


class AgroDocRAG:
    def __init__(self):
        """Initialize RAG pipeline with persistent ChromaDB, Groq LLM and an on-disk answer cache."""
        self.config = get_config()

        CHROMA_DIR.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        self.collection = self.client.get_or_create_collection("agri_docs")
        self.embedding_function = get_embedding_function()

        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            logger.warning("GROQ_API_KEY is not set; answers will only come from the offline cache")
        self.groq_client = groq.Groq(api_key=api_key or "missing", timeout=30.0)

        self.weather_api_key = os.getenv("WEATHER_API_KEY")

        # Answer cache saved to disk so it survives restarts (used when the LLM is unreachable)
        self._cache_lock = threading.Lock()
        self.offline_cache = self._load_cache()
        self._sources_cache: Optional[List[Dict]] = None

    # ---------- offline cache ----------

    def _load_cache(self) -> Dict[str, str]:
        try:
            if CACHE_FILE.exists():
                with open(CACHE_FILE, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception as e:
            logger.error(f"Could not load answer cache: {e}")
        return {}

    def _cache_get(self, key: str) -> Optional[str]:
        return self.offline_cache.get(key)

    def _save_cache(self) -> None:
        """Write the cache to disk. Call while holding self._cache_lock."""
        try:
            CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
            tmp = CACHE_FILE.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.offline_cache, f, ensure_ascii=False, indent=1)
            os.replace(tmp, CACHE_FILE)
        except Exception as e:
            logger.error(f"Could not save answer cache: {e}")

    def _cache_set(self, key: str, value: str) -> None:
        with self._cache_lock:
            self.offline_cache[key] = value
            self._save_cache()

    def _cache_clear(self) -> None:
        with self._cache_lock:
            self.offline_cache.clear()
            self._save_cache()

    # ---------- documents ----------

    def store_documents(self, texts: List[str], embeddings: List, metadatas: List[Dict]) -> int:
        """Store document chunks in ChromaDB. Returns the number of chunks stored."""
        if not texts:
            return 0
        try:
            ids = [_chunk_id(t, m) for t, m in zip(texts, metadatas)]
            # Drop duplicates inside the same upload (identical chunks)
            unique = {}
            for i, chunk_id in enumerate(ids):
                unique.setdefault(chunk_id, i)
            idx = list(unique.values())
            self.collection.upsert(
                ids=[ids[i] for i in idx],
                documents=[texts[i] for i in idx],
                embeddings=[embeddings[i] for i in idx],
                metadatas=[metadatas[i] or {"source": "unknown"} for i in idx],
            )
            self._sources_cache = None
            logger.info(f"Stored {len(idx)} document chunks in ChromaDB at {CHROMA_DIR}")
            return len(idx)
        except Exception as e:
            logger.error(f"Error storing documents: {str(e)}")
            raise

    def list_sources(self) -> List[Dict]:
        """All document names with their chunk counts (kept in memory until documents change)."""
        if self._sources_cache is not None:
            return self._sources_cache
        counts: Dict[str, int] = {}
        metadatas = self.collection.get(include=["metadatas"])["metadatas"] or []
        for meta in metadatas:
            name = (meta or {}).get("source", "unknown")
            counts[name] = counts.get(name, 0) + 1
        self._sources_cache = [{"source": name, "chunks": n} for name, n in sorted(counts.items())]
        return self._sources_cache

    def delete_source(self, source: str) -> int:
        """Delete all chunks of one document. Returns how many were removed."""
        ids = self.collection.get(where={"source": source}, include=[])["ids"]
        if ids:
            self.collection.delete(ids=ids)
            self._sources_cache = None
            # Cached answers may quote the deleted document, so drop them
            self._cache_clear()
            logger.info(f"Deleted {len(ids)} chunks of {source}")
        return len(ids)

    def retrieve_context(self, query: str, top_k: int = 5, source: Optional[str] = None) -> List[Dict]:
        """Retrieve relevant document chunks from ChromaDB, optionally only from one document."""
        try:
            count = self.collection.count()
            if count == 0:
                return []
            query_embedding = self.embedding_function([query])[0]
            kwargs = {"where": {"source": source}} if source else {}
            results = self.collection.query(
                query_embeddings=[query_embedding], n_results=min(top_k, count), **kwargs
            )
            return [
                {"text": doc, "metadata": meta or {}}
                for doc, meta in zip(results["documents"][0], results["metadatas"][0])
            ]
        except Exception as e:
            logger.error(f"Error retrieving context: {str(e)}")
            return []

    # ---------- weather ----------

    def fetch_weather_data(self, location: str) -> Dict:
        """Fetch real-time weather data."""
        if not self.weather_api_key:
            return {"error": "WEATHER_API_KEY is not set"}
        try:
            response = requests.get(
                "https://api.openweathermap.org/data/2.5/weather",
                params={"q": location, "appid": self.weather_api_key, "units": "metric"},
                timeout=10,
            )
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.error(f"Error fetching weather data: {str(e)}")
            return {"error": "Unable to fetch weather data"}

    def fetch_forecast(self, location: str) -> Dict:
        """5-day forecast summarised per day, with simple farming alerts (codes the UI translates)."""
        if not self.weather_api_key:
            return {"error": "WEATHER_API_KEY is not set"}
        try:
            response = requests.get(
                "https://api.openweathermap.org/data/2.5/forecast",
                params={"q": location, "appid": self.weather_api_key, "units": "metric"},
                timeout=10,
            )
            response.raise_for_status()
            data = response.json()
        except Exception as e:
            logger.error(f"Error fetching forecast: {str(e)}")
            return {"error": "Unable to fetch the forecast"}
        return summarise_forecast(data)

    @staticmethod
    def format_weather(location: str, data: Dict) -> str:
        main = data.get("main", {})
        desc = (data.get("weather") or [{}])[0].get("description", "unknown")
        wind = data.get("wind", {}).get("speed")
        parts = [f"Weather in {location}: {desc}", f"Temp: {main.get('temp')}°C"]
        if main.get("humidity") is not None:
            parts.append(f"Humidity: {main['humidity']}%")
        if wind is not None:
            parts.append(f"Wind: {wind} m/s")
        return ", ".join(parts)

    # ---------- LLM ----------

    def _chat(self, system: str, user: str, max_tokens: int = 700) -> str:
        model = self.config["llm_model"]
        extra = {}
        if "gpt-oss" in model and self.config.get("reasoning_effort"):
            extra["reasoning_effort"] = self.config["reasoning_effort"]
        response = self.groq_client.chat.completions.create(
            model=model,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            max_tokens=max_tokens,
            temperature=0.3,
            **extra,
        )
        return response.choices[0].message.content.strip()

    def generate_answer(self, query: str, context: List[Dict]) -> str:
        """Generate an English answer using the Groq LLM."""
        context_text = "\n\n".join(item["text"] for item in context) or "No documents found."
        user = f"Context:\n{context_text}\n\nFarmer's question: {query}\n\nAnswer in English."
        return self._chat(SYSTEM_PROMPT, user)

    def translate_answer(self, text: str, target_lang: str = "ur") -> str:
        """Translate the answer with the LLM (keeps farming terms accurate). Falls back to the original text."""
        if target_lang == "en" or not text:
            return text
        language = LANGUAGE_NAMES.get(target_lang)
        if not language:
            logger.warning(f"No translation available for language: {target_lang}")
            return text
        try:
            system = (
                f"Translate the user's text into simple, natural {language} that a farmer can understand. "
                "Keep numbers, units and crop names accurate. Output only the translation."
            )
            return self._chat(system, text, max_tokens=1200)
        except Exception as e:
            logger.error(f"Error translating answer: {str(e)}")
            return text

    # ---------- main flow ----------

    def process_query(self, query: str, location: str = None, target_lang: str = "ur",
                      source: Optional[str] = None) -> Dict:
        """Retrieve context, generate an answer and translate it."""
        # Answers depend on which document was searched, so the cache key includes it
        cache_key = _normalize(query) + (f"@@{source}" if source else "")
        context = self.retrieve_context(query, source=source)

        if location:
            weather_info = self.fetch_weather_data(location)
            if "error" not in weather_info:
                context.append({
                    "text": self.format_weather(location, weather_info),
                    "metadata": {"source": "weather_api"},
                })

        try:
            answer = self.generate_answer(query, context)
            if not location:
                self._cache_set(cache_key, answer)
        except Exception as e:
            logger.error(f"Error generating answer: {str(e)}")
            cached = self._cache_get(cache_key)
            if cached is None:
                return {"error": self.config["error_messages"].get(target_lang, self.config["error_messages"]["en"])["no_answer"]}
            answer = cached
            context = [{"text": "Saved answer (offline)", "metadata": {"source": "offline_cache"}}]

        translated_key = f"{cache_key}::{target_lang}"
        if context and context[0]["metadata"].get("source") == "offline_cache":
            translated_answer = self._cache_get(translated_key) or answer
        else:
            translated_answer = self.translate_answer(answer, target_lang)
            if not location and target_lang != "en" and translated_answer != answer:
                self._cache_set(translated_key, translated_answer)
        return {"answer": answer, "translated_answer": translated_answer, "context": context}
