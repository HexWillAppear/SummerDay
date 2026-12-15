"""Create authenticated, padded reader snapshots in an isolated output directory."""

import base64
import gzip
import json
import os
import re
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import ROOT
from .models import Feed
from .privacy import TOKEN

MAGIC = b"SD01"
BLOCK = 64 * 1024


def seal(data: dict, key: bytes, name: str) -> bytes:
    if len(key) != 32:
        raise ValueError("Expected a 256-bit key")
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    if (
        TOKEN.search(raw)
        or key in raw
        or base64.urlsafe_b64encode(key).rstrip(b"=") in raw
    ):
        raise ValueError("Unexpected credential in source")
    compressed = gzip.compress(raw, mtime=0)
    body = len(compressed).to_bytes(4, "big") + compressed
    body += bytes((-len(body)) % BLOCK)
    nonce = os.urandom(12)
    return MAGIC + nonce + AESGCM(key).encrypt(nonce, body, MAGIC + name.encode())


def write_packets(root: Path, out: Path, key: bytes, repo: str):
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("private repository")
    feed = Feed.model_validate_json((root / "feed.json").read_bytes())
    status = json.loads((root / "sync-status.json").read_bytes())
    if not feed.generatedAt or status["generatedAt"] != feed.generatedAt.isoformat():
        raise ValueError("snapshot mismatch")
    out.mkdir(exist_ok=False, parents=True)

    # No HTML, configuration, API credentials or generated JSON are published.
    def packet(name, value):
        (out / name).write_bytes(seal(value, key, name))

    for month in feed.archiveMonths:
        if not re.fullmatch(r"\d{4}-\d{2}", month):
            raise ValueError("month")
        contents = json.loads((root / "archive" / (month + ".json")).read_bytes())
        packet(month + ".bin", {"items": contents["items"]})
    packet(
        "feed.bin",
        {"feed": feed.model_dump(mode="json"), "status": status, "repository": repo},
    )


if __name__ == "__main__":
    if os.environ.get("GITHUB_REPOSITORY_VISIBILITY") != "private":
        raise SystemExit("Private source required")
    write_packets(
        ROOT / "data/generated",
        Path(os.environ["RUNNER_TEMP"]) / "sealed",
        base64.urlsafe_b64decode(os.environ["MOBILE_READ_KEY"] + "="),
        os.environ["GITHUB_REPOSITORY"],
    )
