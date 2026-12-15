import hashlib
import re
import time
from contextlib import suppress
from urllib.parse import urlencode, urlsplit

import httpx

from ..asr import transcribe
from ..models import Candidate, Creator
from ..url_parser import parse_link
from .base import SourceAdapter, https

HOME = "https://www.bilibili.com/"
API = "https://api.bilibili.com/x/"
MIX = [
    46,
    47,
    18,
    2,
    53,
    8,
    23,
    32,
    15,
    50,
    10,
    31,
    58,
    3,
    45,
    35,
    27,
    43,
    5,
    49,
    33,
    9,
    42,
    19,
    29,
    28,
    14,
    39,
    12,
    38,
    41,
    13,
]


def sign(params, key):
    params = {**params, "wts": int(time.time())}
    clean = {
        k: str(v).translate(str.maketrans("", "", "!'()*"))
        for k, v in sorted(params.items())
    }
    mix = "".join(key[i] for i in MIX)
    return clean | {"w_rid": hashlib.md5((urlencode(clean) + mix).encode()).hexdigest()}


def subtitles(lines):
    chunks = []
    last = -30
    for row in lines:
        sec = int(row["from"])
        if sec - last >= 30:
            chunks.append(f"\n[{sec // 60:02d}:{sec % 60:02d}]")
            last = sec
        chunks.append(row["content"].strip())
    return " ".join(chunks).strip()


class BilibiliAdapter(SourceAdapter):
    key = ""

    def api(self, path, signed=False, **params):
        time.sleep(0.36)
        if signed and self.key:
            params = sign(params, self.key)
        r = self.client.get(API + path, params=params)
        r.raise_for_status()
        obj = r.json()
        if obj["code"] != 0 and path != "web-interface/nav":
            raise ValueError(f"platform code {obj['code']}")
        return obj["data"]

    def resolve_subscription(self, sub):
        self.client.headers["Referer"] = HOME
        if self.settings.bili:
            self.client.cookies.set(
                "SESSDATA", self.settings.bili, domain=".bilibili.com"
            )
        with suppress(httpx.HTTPError):
            self.client.get(HOME)
        with suppress(Exception):
            wbi = self.api("web-interface/nav")["wbi_img"]
            self.key = "".join(
                wbi[k].split("/")[-1].split(".")[0] for k in ("img_url", "sub_url")
            )
        mid = sub.sourceId
        if mid.startswith("short-"):
            resolved = parse_link(self.client.get(sub.url).headers["location"])
            mid = resolved["sourceId"]
            if resolved["platform"] != "bilibili" or mid.startswith("short-"):
                raise ValueError("short link")
        if mid.startswith("BV"):
            mid = str(self.api("web-interface/view", bvid=mid)["owner"]["mid"])
        self.client.headers["Referer"] = f"https://space.bilibili.com/{mid}/"
        info = {}
        with suppress(Exception):
            info = self.api("web-interface/card", mid=mid)["card"]
        return Creator(
            **(
                sub.model_dump()
                | dict(
                    subscriptionId=sub.id,
                    sourceId=mid,
                    name=info.get("name") or sub.name or f"UID {mid}",
                    avatar=https(info.get("face")),
                    bio=info.get("sign") or "",
                )
            )
        )

    def recent(self, mid):
        try:
            page = self.api(
                "space/wbi/arc/search",
                True,
                mid=mid,
                pn=1,
                ps=30,
                order="pubdate",
                tid=0,
            )
            videos = page["list"]["vlist"]
            if not videos and (
                page.get("is_risk")
                or page.get("page", {}).get("count")
                or hasattr(self, "last_seen")
            ):
                raise ValueError("unavailable")
            return [
                v["bvid"]
                for n, v in enumerate(videos)
                if not hasattr(self, "last_seen")
                or v["created"] >= self.last_seen.timestamp()
                or n < self.settings.count
            ]
        except Exception:
            items = self.api("polymer/web-dynamic/v1/feed/space", True, host_mid=mid)[
                "items"
            ]
            ids = []
            for row in items:
                if row["type"] != "DYNAMIC_TYPE_AV":
                    continue
                modules = row.get("modules") or {}
                major = (modules.get("module_dynamic") or {}).get("major") or {}
                vid = (major.get("archive") or {}).get("bvid")
                date = (modules.get("module_author") or {}).get("pub_ts", 0)
                if vid and (
                    len(ids) < self.settings.count
                    or (
                        hasattr(self, "last_seen") and date > self.last_seen.timestamp()
                    )
                ):
                    ids.append(vid)
            if not ids and hasattr(self, "last_seen"):
                raise ValueError("empty video list")
            return ids

    def search_recent(self, creator):
        """Use public video search if the uploader's space is unavailable."""
        if not creator.name or creator.name == f"UID {creator.sourceId}":
            raise ValueError("creator unavailable")
        page = self.api(
            "web-interface/wbi/search/type",
            True,
            search_type="video",
            order="pubdate",
            keyword=creator.name,
            page=1,
        )
        ids = []
        for row in page.get("result") or []:
            if str(row.get("mid")) != creator.sourceId:
                continue
            vid = row.get("bvid") or ""
            if not re.fullmatch(r"BV[a-zA-Z0-9]{10}", vid) or vid in ids:
                continue
            if len(ids) < self.settings.count or (
                hasattr(self, "last_seen")
                and row.get("pubdate", 0) > self.last_seen.timestamp()
            ):
                ids.append(vid)
        if not ids:
            raise ValueError("no matching videos")
        return ids

    def transcript(self, vid, cid, view):
        tracks = (view.get("subtitle") or {}).get("list") or []
        with suppress(Exception):
            data = self.api("player/wbi/v2", True, bvid=vid, cid=cid)
            tracks = data["subtitle"]["subtitles"] or tracks
        langs = ["zh-cn", "zh-hans", "ai-zh", "zh-tw", "zh-hant"]

        def rank(t):
            lang = t["lan"].lower()
            return langs.index(lang) if lang in langs else 6

        for track in sorted(tracks, key=rank):
            url = https(track.get("subtitle_url"))
            if not (urlsplit(url).hostname or "").endswith(
                (".hdslb.com", ".bilivideo.com", ".bilibili.com")
            ):
                continue
            with suppress(Exception):
                lines = self.client.get(url).raise_for_status().json()["body"]
                if lines:
                    return subtitles(lines)
        return ""

    def audio(self, vid, cid, duration):
        if not self.settings.asr_enabled:
            return ""
        with suppress(Exception):
            media = self.api(
                "player/wbi/playurl", True, bvid=vid, cid=cid, fnval=16, qn=16
            )
            if (
                media.get("is_preview")
                or (media.get("timelength") or 0) < duration * 960
            ):
                return ""
            audio = (media.get("dash") or {}).get("audio")
            if audio:
                stream = min(audio, key=lambda a: a["bandwidth"])
                url = stream.get("baseUrl") or stream.get("base_url")
            elif self.settings.offline and len(media.get("durl", [])) == 1:
                stream = media["durl"][0]
                if (stream.get("length") or 0) < duration * 960:
                    return ""
                url = stream["url"]
            else:
                return ""
            backup = stream.get("backupUrl") or stream.get("backup_url") or []
            for address in [url] + backup[:1]:
                if text := transcribe(
                    self.settings, https(address), duration, f"{HOME}video/{vid}/"
                ):
                    return text
        return ""

    def fetch_recent(self, sub, limit, existing_quality):
        try:
            videos = self.recent(sub.sourceId)
        except (httpx.HTTPError, KeyError, ValueError, TypeError):
            videos = self.search_recent(sub)
        result = []
        failed = 0
        for vid in list(dict.fromkeys(videos))[
            : (30 if hasattr(self, "last_seen") else limit)
        ]:
            key = "bilibili:" + vid
            old = existing_quality.get(key, 0)
            if old >= 3:
                continue
            try:
                view = self.api("web-interface/view", bvid=vid)
            except Exception:
                failed += 1
                continue
            owner = view["owner"]
            if str(owner["mid"]) != sub.sourceId:
                failed += 1
                continue
            sub.name = owner["name"]
            sub.avatar = https(owner.get("face"))
            # A trial clip or the first part of a series cannot represent the whole video.
            preview = (
                view.get("is_upower_preview")
                or (view.get("is_upower_exclusive") and not view.get("is_upower_play"))
                or len(view.get("pages") or []) > 1
            )
            transcript = "" if preview else self.transcript(vid, view["cid"], view)
            quality = "official_subtitle" if transcript else "shownotes_only"
            if not preview and not transcript and old < 2:
                transcript = self.audio(vid, view["cid"], view["duration"])
                if transcript:
                    quality = "asr_transcript"
            if old and not transcript:
                continue
            result.append(
                Candidate(
                    id=key,
                    sourceId=vid,
                    platform=sub.platform,
                    creatorId=sub.id,
                    creatorName=sub.name,
                    creatorAvatar=sub.avatar,
                    title=view["title"],
                    url=f"{HOME}video/{vid}",
                    cover=https(view.get("pic")),
                    publishedAt=view["pubdate"],
                    durationSeconds=view["duration"],
                    rawShownotes=(view.get("desc") or "")[:8000],
                    transcript=transcript,
                    sourceQuality=quality,
                )
            )
        if failed and not result:
            raise ValueError("video unavailable")
        return result
