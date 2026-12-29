import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx

from .adapters.bilibili import BilibiliAdapter
from .adapters.xiaoyuzhou import XiaoyuzhouAdapter
from .captions import imported
from .models import RANK, Candidate, Creator, now
from .notifier import notify
from .storage import better, load, save
from .summarizer import Summarizer, description_preview, required_version, video_preview

ADAPTERS = {"xiaoyuzhou": XiaoyuzhouAdapter, "bilibili": BilibiliAdapter}


def retry_videos(items, creator_id, days):
    # Rotate older incomplete cards as well as checking the latest releases.
    today = now().date()
    cutoff = today - timedelta(days=days - 1)
    pending = sorted(
        i.sourceId
        for i in items.values()
        if i.creatorId == creator_id
        and video_preview(i)
        and i.publishedAt.date() >= cutoff
    )
    if len(pending) <= 3:
        return pending
    offset = (today.toordinal() * 3 + now().hour // 8) % len(pending)
    return (pending + pending)[offset : offset + 3]


def apply_captions(settings, items, quality, fresh):
    # A saved subtitle can upgrade even an archived card without fetching the
    # video again. Only existing subscriptions and their known video IDs qualify.
    if not settings.subtitles.is_dir():
        return
    for i in items.values():
        if i.platform != "bilibili" or RANK[i.sourceQuality] >= 3 and i.id in quality:
            continue
        text, error = imported(settings.subtitles, i.sourceId, i.durationSeconds)
        if text:
            fresh[i.id] = Candidate.model_validate(
                i.model_dump()
                | {
                    "transcript": text,
                    "sourceQuality": "imported_subtitle",
                    "sourceIssue": "",
                    "fetchedAt": now(),
                }
            )
            quality[i.id] = RANK["imported_subtitle"]
        elif error and video_preview(i):
            i.sourceIssue = error


def sync(settings):
    sources = settings.subscriptions().subscriptions
    feed, items = load(settings.data)
    previous = {c.subscriptionId or c.id: c for c in feed.creators}
    quality = {
        k: RANK[v.sourceQuality]
        for k, v in items.items()
        if not settings.key
        or video_preview(v)
        or (v.generatedBy == "model" and v.summaryVersion >= required_version(v))
    }
    creators = {}
    events = []
    fresh = {}
    apply_captions(settings, items, quality, fresh)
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
                if sub.platform == "bilibili":
                    adapter.retry_videos = retry_videos(
                        items, creator.id, settings.days
                    )
            rows = adapter.fetch_recent(creator, settings.count, quality)
            for key, issue in getattr(adapter, "unavailable", {}).items():
                if key in items and video_preview(items[key]):
                    items[key].sourceIssue = issue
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
    for i in items.values():
        if video_preview(i):
            i.summary = description_preview(i)
            i.sourceQualityLabel = "仅有简介"
            i.generatedBy = "extract"
    ai = Summarizer(settings)
    updates = 0
    upgraded = set()
    eligible = [
        row
        for row in fresh.values()
        if row.creatorId in creators
        and (
            row.id not in items
            or RANK[row.sourceQuality] >= RANK[items[row.id].sourceQuality]
        )
    ]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for new in pool.map(ai.item, eligible):
            if better(items.get(new.id), new):
                if (
                    new.id in items
                    and RANK[new.sourceQuality] > RANK[items[new.id].sourceQuality]
                ):
                    upgraded.add(str(new.publishedAt.date()))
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
    for n, brief in enumerate(feed.dailyBriefings):
        if brief.date in upgraded:
            stories = sorted(
                (v for v in items.values() if str(v.publishedAt.date()) == brief.date),
                key=lambda v: v.publishedAt,
                reverse=True,
            )
            replacement = ai.brief(brief.date, stories, brief)
            if replacement.generatedBy == "model" or brief.generatedBy != "model":
                feed.dailyBriefings[n] = replacement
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
