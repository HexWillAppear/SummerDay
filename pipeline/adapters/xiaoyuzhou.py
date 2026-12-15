import json

from bs4 import BeautifulSoup

from ..asr import transcribe
from ..models import Candidate, Creator
from .base import SourceAdapter, https

HOME = "https://www.xiaoyuzhoufm.com"


def page_data(html):
    script = BeautifulSoup(html, "html.parser").find("script", id="__NEXT_DATA__")
    return json.loads(script.string)["props"]["pageProps"]


def picture(data):
    image = data.get("image") or {}
    return https(image.get("picUrl") or image.get("thumbnailUrl"))


class XiaoyuzhouAdapter(SourceAdapter):
    def page(self, kind, identifier):
        r = self.client.get(f"{HOME}/{kind}/{identifier}")
        r.raise_for_status()
        return page_data(r.text)[kind]

    def resolve_subscription(self, sub):
        pid = sub.sourceId
        if pid.startswith("episode-"):
            e = self.page("episode", pid[8:])
            pid = e.get("pid") or e["podcast"]["pid"]
        p = self.page("podcast", pid)
        self.episodes = p.get("episodes") or []
        return Creator(
            **(
                sub.model_dump()
                | dict(
                    subscriptionId=sub.id,
                    sourceId=pid,
                    name=p["title"],
                    avatar=picture(p),
                    bio=(p.get("brief") or p.get("description") or "")[:500],
                )
            )
        )

    def fetch_recent(self, sub, limit, existing_quality):
        result = []
        from datetime import datetime

        for n, ep in enumerate(
            sorted(self.episodes, key=lambda e: e["pubDate"], reverse=True)
        ):
            if n >= limit and (
                not hasattr(self, "last_seen")
                or datetime.fromisoformat(ep["pubDate"]) <= self.last_seen
            ):
                break
            eid = ep["eid"]
            key = "xiaoyuzhou:" + eid
            old = existing_quality.get(key)
            if old and (old > 1 or not self.settings.asr_enabled):
                continue
            if not ep.get("shownotes") or not (ep.get("enclosure") or {}).get("url"):
                try:
                    ep = ep | self.page("episode", eid)
                except Exception:
                    pass  # The list still contains a usable plain-text description.
            notes = ep.get("description") or ""
            if ep.get("shownotes"):
                full = BeautifulSoup(ep["shownotes"], "html.parser").get_text(
                    "\n", strip=True
                )
                if len(full) > len(notes):
                    notes = full
            audio = (
                https((ep.get("enclosure") or {}).get("url"))
                if not ep.get("isPrivateMedia")
                else ""
            )
            duration = ep.get("duration") or 0
            transcript = transcribe(self.settings, audio, duration, HOME)
            if old and not transcript:
                continue
            result.append(
                Candidate(
                    id=key,
                    sourceId=eid,
                    platform=sub.platform,
                    creatorId=sub.id,
                    creatorName=sub.name,
                    creatorAvatar=sub.avatar,
                    title=ep["title"],
                    url=f"{HOME}/episode/{eid}",
                    cover=picture(ep) or sub.avatar,
                    audioUrl=audio if audio and "?" not in audio else None,
                    publishedAt=ep["pubDate"],
                    durationSeconds=duration,
                    rawShownotes=notes[:8000],
                    transcript=transcript,
                    sourceQuality="asr_transcript" if transcript else "shownotes_only",
                )
            )
        return result
