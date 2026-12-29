"""Audit tracked files, reachable Git objects and deploy artifacts without logging values."""

import json
import re
import subprocess

from .config import PERSONAL, ROOT

BLOCKED = re.compile(
    r"(^|/)(api\.txt|pair\.png|\.env(?!\.example$)(\..*)?|[^/]+\.local\.[^/]+|[^/]*\.(?:key|pem)|\.cache|\.private|local)(/|$)",
    re.IGNORECASE,
)
TOKEN = re.compile(
    rb"(?i)(?:\bsk-[a-z0-9_-]{18,}|github_pat_[a-z0-9_]{20,}|\bgh[pousr]_[a-z0-9]{20,}|(?:SESSDATA|LLM_API_KEY|ASR_API_KEY)\s*=\s*['\"]?[a-z0-9_%+./-]{16,})"
)
TEMPLATE = "hexwillappear/summerday"


def private_strings():
    values = []
    if PERSONAL.exists():
        for s in json.loads(PERSONAL.read_text(encoding="utf-8-sig"))["subscriptions"]:
            if isinstance(s, dict):
                values.extend([s.get("name", ""), s.get("sourceId", "")])
    path = ROOT / "api.txt"
    if path.exists():
        values.extend(path.read_text(encoding="utf-8-sig").splitlines()[1:])
    pair = ROOT / ".private/pair.key"
    if pair.exists():
        values.append(pair.read_text(encoding="ascii").strip())
    return [s.strip().encode() for s in values if len(s.strip()) >= 4]


def check(name, content, private, public):
    if name == ".env.example":
        content = re.sub(
            rb"(?m)^LLM_API_KEY=" + rb"your_api_key_here\r?$", b"", content
        )
    if (
        BLOCKED.search(name)
        or re.search(
            rb"-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----|#pair=[A-Za-z0-9_-]{43}",
            content,
        )
        or TOKEN.search(content)
        or any(secret in content for secret in private)
    ):
        raise ValueError("private material")
    if not public:
        return
    if name == "config/subscriptions.json" and json.loads(content) != {
        "version": 1,
        "subscriptions": [],
    }:
        raise ValueError("nonempty configuration")
    if name.endswith("data/feed.json"):
        feed = json.loads(content)
        if any(
            feed.get(k)
            for k in ("items", "dailyBriefings", "creators", "archiveMonths")
        ):
            raise ValueError("nonempty feed")
    if name.endswith("data/sync-status.json") and json.loads(content).get("events"):
        raise ValueError("nonempty log")
    if re.search(r"data/archive/(?!index\.json$).*\.json$", name):
        raise ValueError("private archive")
    if name.startswith(("data/generated/", "data/subtitles/")):
        raise ValueError("generated content")


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def audit(public=True, dist=False):
    private = private_strings() if public else []
    files = git("ls-files", "-z").decode().strip("\0").split("\0")
    for name in files:
        path = ROOT / name
        if path.exists():
            check(name, path.read_bytes(), private, public)
        check(name, git("show", ":" + name), private, public)
    for line in git("rev-list", "--objects", "--all").decode().splitlines():
        sha, _, name = line.partition(" ")
        if git("cat-file", "-t", sha).strip() in (b"blob", b"commit"):
            check(name, git("cat-file", "-p", sha), private, public)
    if dist:
        folder = ROOT / "web/dist"
        if not (folder / "index.html").is_file():
            raise ValueError("missing build")
        for file in folder.rglob("*"):
            if file.is_file():
                check(
                    file.relative_to(folder).as_posix(),
                    file.read_bytes(),
                    private,
                    True,
                )
