from urllib.parse import urlsplit

import httpx

LIMIT = 24 * 1024 * 1024
# This exact host is returned as a backup by the Bilibili player overseas.
# Other tenants of the shared CDN are not trusted media sources.
BILI_BACKUP = "upos-hz-mirrorakam.akamaized.net"


def download(url, referer, limit=LIMIT):
    from .adapters.base import AGENT

    parts = urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme != "https" or not (
        host == BILI_BACKUP
        or host.endswith(
            (
                ".xyzcdn.net",
                ".xiaoyuzhoufm.com",
                ".bilivideo.com",
                ".bilivideo.cn",
                ".biliapi.net",
            )
        )
    ):
        return None
    with httpx.stream(
        "GET", url, headers={"Referer": referer, "User-Agent": AGENT}, timeout=35
    ) as res:
        res.raise_for_status()
        if int(res.headers.get("content-length", 0)) > limit:
            return None
        buf = bytearray()
        for chunk in res.iter_bytes(65536):
            if len(buf) + len(chunk) > limit:
                return None
            buf.extend(chunk)
        return bytes(buf)


def transcribe(settings, url, duration, referer):
    if (
        not settings.asr_enabled
        or not url
        or not 0 < duration <= settings.asr_minutes * 60
    ):
        return ""
    try:
        data = download(url, referer, limit=5 * LIMIT if settings.offline else LIMIT)
        if not data:
            return ""
        if settings.offline:
            from .offline import recognize

            return recognize(data, settings.offline, duration)
        ext = "mp3" if urlsplit(url).path.endswith(".mp3") else "m4a"
        r = httpx.post(
            settings.asr_base.rstrip("/") + "/audio/transcriptions",
            headers={"Authorization": "Bearer " + settings.asr_key},
            data={"model": settings.asr_model},
            files={
                "file": (
                    "audio." + ext,
                    data,
                    "audio/mpeg" if ext == "mp3" else "audio/mp4",
                )
            },
            timeout=180,
        )
        r.raise_for_status()
        return (r.json().get("text") or "").strip()
    except Exception:
        return ""
