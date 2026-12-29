import os
from pathlib import Path

from dotenv import load_dotenv

from .models import Config

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / "data/local"
PERSONAL = ROOT / "config/subscriptions.local.json"
PUBLIC = ROOT / "web/public/data"
API = "https://api.deepseek.com/v1"


def number(key, default, maximum):
    return max(1, min(maximum, int(os.getenv(key) or default)))


class Settings:
    def __init__(self, local=False):
        if local:
            load_dotenv(ROOT / ".env")
        self.local = local
        self.data = LOCAL if local else ROOT / "data/generated"
        self.subtitles = ROOT / "data/subtitles"
        self.key = os.getenv("LLM_API_KEY", "")
        self.base = os.getenv("LLM_BASE_URL") or API
        self.model = os.getenv("LLM_MODEL") or "deepseek-flash"
        secret = ROOT / "api.txt"
        if local and not self.key and secret.is_file() and self.base.rstrip("/") == API:
            model, self.key = (
                secret.read_text(encoding="utf-8-sig").strip().splitlines()[:2]
            )
            self.key = self.key.strip()
            self.model = os.getenv("LLM_MODEL") or model.strip()
        if self.base.rstrip("/") == API and self.model.lower().startswith(
            "deepseek-v4.1-flash"
        ):
            self.model = "deepseek-flash"
        self.asr_key = (
            os.getenv("ASR_API_KEY", "")
            if os.getenv("ASR_ENABLED", "").lower() == "true"
            else ""
        )
        offline = os.getenv("LOCAL_ASR_DIR") if local else os.getenv("RUNNER_ASR_DIR")
        self.offline = ROOT / offline if offline else None
        self.asr_enabled = bool(self.asr_key or self.offline)
        self.asr_base = os.getenv("ASR_BASE_URL") or "https://api.siliconflow.cn/v1"
        self.asr_model = os.getenv("ASR_MODEL") or "FunAudioLLM/SenseVoiceSmall"
        self.asr_minutes = number("ASR_MAX_MINUTES", 90, 360)
        self.bili = os.getenv("BILI_SESSDATA", "")
        self.count = number("INITIAL_BACKFILL_COUNT", 3, 15)
        self.days = number("HOT_FEED_DAYS", 30, 365)

    def subscriptions(self):
        if not self.local and (raw := os.getenv("SUBSCRIPTIONS_JSON")):
            return Config.model_validate_json(raw)
        path = PERSONAL if self.local else ROOT / "config/subscriptions.json"
        if self.local and not path.exists():
            return Config(subscriptions=[])
        return Config.model_validate_json(path.read_text(encoding="utf-8-sig"))
