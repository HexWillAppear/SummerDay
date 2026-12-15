from abc import ABC, abstractmethod

import httpx

from ..models import Candidate, Creator, Subscription

AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36"


def https(url):
    if not url:
        return ""
    if url.startswith("//"):
        return "https:" + url
    return (
        url.replace("http://", "https://", 1)
        if url.startswith(("http://", "https://"))
        else ""
    )


class SourceAdapter(ABC):
    def __init__(self, settings):
        self.settings = settings
        self.client = httpx.Client(headers={"User-Agent": AGENT}, timeout=18)

    @abstractmethod
    def resolve_subscription(self, sub: Subscription) -> Creator: ...

    @abstractmethod
    def fetch_recent(
        self, sub: Creator, limit: int, existing_quality: dict
    ) -> list[Candidate]: ...

    def close(self):
        self.client.close()
