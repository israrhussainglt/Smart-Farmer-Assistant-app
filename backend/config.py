"""Shared settings: project paths, config.yaml and environment variables.

Everything is resolved from the project root, so the app works no matter
which folder it is started from.
"""
import os
from functools import lru_cache
from pathlib import Path

import yaml
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT_DIR / "config" / "config.yaml"
CHROMA_DIR = Path(os.getenv("CHROMA_DIR", ROOT_DIR / "data" / "processed"))
CACHE_FILE = Path(os.getenv("CACHE_FILE", ROOT_DIR / "data" / "cache" / "answers.json"))

load_dotenv(ROOT_DIR / ".env")


@lru_cache(maxsize=1)
def get_config() -> dict:
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        config = yaml.safe_load(f)
    # Environment variables override config.yaml
    config["llm_model"] = os.getenv("LLM_MODEL", config["llm_model"])
    config["embedding_model"] = os.getenv("EMBEDDING_MODEL", config["embedding_model"])
    return config
