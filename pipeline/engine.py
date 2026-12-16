import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx

from .adapters.bilibili import BilibiliAdapter
from .adapters.xiaoyuzhou import XiaoyuzhouAdapter
from .models import RANK, Creator, now
from .notifier import notify
from .storage import better, load, save
from .summarizer import Summarizer, required_version

ADAPTERS = {"xiaoyuzhou": XiaoyuzhouAdapter, "bilibili": BilibiliAdapter}


def sync(settings):
    sources = settings.subscriptions().subscriptions
    feed, items = load(settings.data)
    previous = {c.subscriptionId or c.id: c for c in feed.creators}
    quality = {
        k: RANK[v.sourceQuality]
        for k, v in items.items()
        if not settings.key
        or (v.generatedBy == "model" and v.summaryVersion >= required_version(v))
    }
    creators = {}
    events = []
    fresh = {}
    for sub in sources:
        if not sub.enabled:
            continue
        adapter = ADAPTERS[sub.platform](settings)
        creator = previous.get(sub.id) or Creator(
            **sub.model_dump(), subscriptionId=sub.id
        )
        if creator.id in creators:
            continue
        event = dict(platform=sub.platform, state="ok", count=0)
        try:
            creator = adapter.resolve_subscription(sub)
            if creator.id in creators:
                continue
            # Only extend the window to include posts newer than the last seen item.
            existing = [
                i.publishedAt for i in items.values() if i.creatorId == creator.id
            ]
            if existing:
                adapter.last_seen = max(existing)
            rows = adapter.fetch_recent(creator, settings.count, quality)
            fresh.update({r.id: r for r in rows})
            event["count"] = len(rows)
        except Exception as exc:
            event["state"] = "error"
            # Keep diagnostics useful without including URLs, cookies or user IDs.
            if isinstance(exc, httpx.HTTPStatusError):
                event["reason"] = "HTTP " + str(exc.response.status_code)
            elif isinstance(exc, ValueError) and re.fullmatch(
                r"platform code -?\d+", str(exc)
            ):
                event["reason"] = str(exc)
            else:
                event["reason"] = type(exc).__name__
        finally:
            adapter.close()
        creators[creator.id] = creator
        event["creatorId"] = creator.id
        events.append(event)
    items = {k: v for k, v in items.items() if v.creatorId in creators}
    ai = Summarizer(settings)
    updates = 0
    eligible = [
        row
        for row in fresh.values()
        if row.id not in items
        or RANK[row.sourceQuality] >= RANK[items[row.id].sourceQuality]
    ]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for new in pool.map(ai.item, eligible):
            if better(items.get(new.id), new):
                items[new.id] = new
                updates += 1
    feed.generatedAt = now()
    feed.creators = list(creators.values())
    for c in feed.creators:
        dates = [i.publishedAt for i in items.values() if i.creatorId == c.id]
        c.itemCount = len(dates)
        c.latestPublishedAt = max(dates, default=None)
    day = feed.generatedAt.date()
    today = sorted(
        [i for i in items.values() if i.publishedAt.date() == day],
        key=lambda x: x.publishedAt,
        reverse=True,
    )
    prior = next((b for b in feed.dailyBriefings if b.date == str(day)), None)
    feed.dailyBriefings = [
        b
        for b in feed.dailyBriefings
        if str(day - timedelta(days=settings.days - 1)) <= b.date < str(day)
        and all(k in items for h in b.highlights for k in h.relatedItemIds)
    ]
    if today:
        brief = ai.brief(str(day), today, prior)
        feed.dailyBriefings.insert(0, brief)
        if feed.generatedAt.strftime("%H:%M") >= "08:45":
            notify(brief)
    status = dict(
        generatedAt=feed.generatedAt.isoformat(),
        events=events,
        updates=updates,
        failed=sum(e["state"] == "error" for e in events),
        notesOnly=sum(v.sourceQuality == "shownotes_only" for v in items.values()),
        extractOnly=sum(v.generatedBy == "extract" for v in items.values()),
    )
    save(settings.data, feed, items, status, settings.days)
    return status
