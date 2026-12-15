"""Only accept known platform identifiers. Never fetch an arbitrary pasted URL."""

import re
from urllib.parse import urlsplit

from defusedxml import ElementTree

PODCAST = r"[a-fA-F0-9]{24}"
VIDEO = r"BV[A-Za-z0-9]{10}"
SHORT = r"[0-9A-Za-z_-]{2,40}"


def canonical_url(platform: str, source: str) -> str:
    if platform == "bilibili":
        if re.fullmatch(r"[1-9]\d{0,19}", source):
            return f"https://space.bilibili.com/{source}"
        if re.fullmatch(VIDEO, source):
            return f"https://www.bilibili.com/video/{source}"
        if source.startswith("short-") and re.fullmatch(SHORT, source[6:]):
            return f"https://b23.tv/{source[6:]}"
    if platform == "xiaoyuzhou":
        if re.fullmatch(PODCAST, source):
            return f"https://www.xiaoyuzhoufm.com/podcast/{source}"
        if source.startswith("episode-") and re.fullmatch(PODCAST, source[8:]):
            return f"https://www.xiaoyuzhoufm.com/episode/{source[8:]}"
    raise ValueError("不支持的订阅标识")


def parse_link(value: str) -> dict:
    s = value.strip()
    if re.fullmatch(r"(?:UID[:： ]*)?[1-9]\d{0,19}", s, re.IGNORECASE):
        s = re.search(r"\d+", s)[0]
    if re.fullmatch(VIDEO, s) or s.isnumeric():
        canonical_url("bilibili", s)
        return {"platform": "bilibili", "sourceId": s}
    link = re.search(r"https?://[^\s<>\"，。]+", s)
    u = urlsplit(link[0] if link else "https://" + s)
    host = u.hostname
    path = u.path.strip("/").split("/")
    source = ""
    platform = "bilibili"
    if (
        host in {"www.xiaoyuzhoufm.com", "xiaoyuzhoufm.com"}
        and len(path) >= 2
        and path[0] in ("podcast", "episode")
        and re.fullmatch(PODCAST, path[1])
    ):
        platform = "xiaoyuzhou"
        source = ("episode-" if path[0] == "episode" else "") + path[1].lower()
    elif host in {"space.bilibili.com", "m.bilibili.com"} and path[0].isdigit():
        source = path[0]
    elif (
        host == "m.bilibili.com"
        and len(path) >= 2
        and path[0] == "space"
        and path[1].isdigit()
        or host in {"www.bilibili.com", "bilibili.com", "m.bilibili.com"}
        and len(path) >= 2
        and path[0] == "video"
        and re.fullmatch(VIDEO, path[1])
    ):
        source = path[1]
    elif host == "b23.tv" and re.fullmatch(SHORT, path[0]):
        source = "short-" + path[0]
    canonical_url(platform, source)
    return {"platform": platform, "sourceId": source}


def parse_opml(xml: str) -> list[dict]:
    sources = {}
    for node in ElementTree.fromstring(xml).iter("outline"):
        for attr in ("htmlUrl", "xmlUrl", "url", "text"):
            try:
                source = parse_link(node.get(attr, ""))
            except ValueError:
                continue
            sources[(source["platform"], source["sourceId"])] = dict(
                **source, name=node.get("title") or ""
            )
            break
    return list(sources.values())
