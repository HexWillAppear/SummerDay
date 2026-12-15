import json
from collections import defaultdict
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from .models import RANK, Feed, Item


def write(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    body = (
        value.model_dump_json()
        if hasattr(value, "model_dump_json")
        else json.dumps(value, ensure_ascii=False)
    )
    scratch = path.with_suffix("." + uuid4().hex + ".tmp")
    scratch.write_text(body + "\n", encoding="utf-8")
    scratch.replace(path)


def load(root):
    path = root / "feed.json"
    feed = Feed.model_validate_json(path.read_bytes()) if path.exists() else Feed()
    items = {}
    for file in (root / "archive").glob("????-??.json"):
        for raw in json.loads(file.read_bytes())["items"]:
            entry = Item.model_validate(raw)
            items[entry.id] = entry
    items.update({i.id: i for i in feed.items})
    return feed, items


def better(old, new):
    if not old:
        return True
    return (RANK[new.sourceQuality], new.generatedBy == "model", new.summaryVersion) > (
        RANK[old.sourceQuality],
        old.generatedBy == "model",
        old.summaryVersion,
    )


def save(root, feed, items, status, days):
    archive = defaultdict(list)
    cutoff = feed.generatedAt.date() - timedelta(days=days - 1)
    feed.items = []
    for i in sorted(items.values(), key=lambda x: x.publishedAt, reverse=True):
        if i.publishedAt.date() >= cutoff:
            feed.items.append(i)
        else:
            archive[i.publishedAt.strftime("%Y-%m")].append(i.model_dump(mode="json"))
    feed.archiveMonths = sorted(archive, reverse=True)
    for month, values in archive.items():
        write(root / "archive" / (month + ".json"), {"items": values})
    for path in (root / "archive").glob("????-??.json"):
        if path.stem not in archive:
            path.unlink()
    write(root / "archive/index.json", {"months": feed.archiveMonths})
    write(root / "sync-status.json", status)
    write(root / "feed.json", feed)
