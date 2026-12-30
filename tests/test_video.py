import json
from datetime import timedelta

import pytest

from pipeline import asr, engine
from pipeline.adapters import bilibili
from pipeline.captions import full_captions, imported, subtitle_file
from pipeline.config import Settings
from pipeline.models import Candidate, Config, Feed, now
from pipeline.privacy import check
from pipeline.storage import load, save
from pipeline.summarizer import Summarizer

VIDEO = "BV1abcdefghj"
SRT = """1
00:00:01,100 --> 00:00:25,500
开场。

2
00:00:26,700 --> 00:00:59,100
例子。

3
00:01:00,100 --> 00:01:29,200
总结。
"""


@pytest.fixture
def settings(tmp_path, monkeypatch):
    s = Settings()
    s.data = tmp_path / "generated"
    s.subtitles = tmp_path / "subtitles"
    s.subtitles.mkdir()
    s.key = ""
    s.asr_enabled = True
    s.offline = tmp_path
    s.subscriptions = lambda: Config(subscriptions=["123"])
    monkeypatch.setattr(engine, "notify", lambda _: None)
    return s


def video():
    return Candidate(
        id="bilibili:" + VIDEO,
        sourceId=VIDEO,
        platform="bilibili",
        creatorId="bilibili:123",
        creatorName="example",
        title="Example",
        url="https://example.org",
        publishedAt=now() - timedelta(days=2),
        rawShownotes="主讲人分享了一个例子。\n付费咨询请联系作者。",
        sourceIssue="preview",
        durationSeconds=90,
    )


@pytest.mark.parametrize("extension", [".srt", ".vtt", ".json"])
def test_timecoded_files_and_partial_rejection(settings, extension):
    body = subtitle_file(SRT)
    content = {
        ".srt": SRT,
        ".vtt": "WEBVTT\n\n" + SRT.replace(",", "."),
        ".json": json.dumps({"body": body}),
    }[extension]
    path = settings.subtitles / (VIDEO + extension)
    path.write_text(content, encoding="utf-8-sig")
    text, error = imported(settings.subtitles, VIDEO, 90)
    assert "[01:00] 总结。" in text and not error
    assert imported(settings.subtitles, VIDEO, 800) == ("", "incomplete_subtitle")
    assert not full_captions(body[1:], 90)
    assert not full_captions(body[:2], 90)
    assert not full_captions(body[::-1], 90)
    path.write_text("broken", encoding="utf8")
    assert imported(settings.subtitles, VIDEO, 90) == ("", "incomplete_subtitle")
    with pytest.raises(ValueError):
        check("data/subtitles/" + path.name, b"captions", [], True)
    check("data/subtitles/" + path.name, b"captions", [], False)


def test_import_extension_filename_only_for_matching_video(settings):
    folder = settings.subtitles
    (folder / f"标题_{VIDEO}_字幕.srt").write_text("bad", encoding="utf8")
    (folder / f"标题_{VIDEO}_字幕 (1).srt").write_text(SRT, encoding="utf8")
    text, error = imported(folder, VIDEO, 90)
    assert not error and "总结。" in text
    other = VIDEO[:-1] + "x"
    (folder / f"标题_{other}_字幕_{VIDEO}_字幕.srt").write_text(SRT, encoding="utf8")
    assert imported(folder, other, 90) == ("", "")


def test_summary_preserves_complete_sentence_over_sixty_characters(
    settings, monkeypatch
):
    ai = Summarizer(settings)
    full = "这是一个例子。" * 9 + "最后一句。"
    monkeypatch.setattr(ai, "generate", lambda _, data, parse: parse({"tldr": full}))
    story = video()
    story.sourceQuality = "imported_subtitle"
    story.transcript = "字幕内容"
    story.sourceIssue = ""
    assert ai.item(story).summary.tldr == full


@pytest.mark.parametrize(
    "duration, expected", [(90, "official_subtitle"), (600, "shownotes_only")]
)
def test_captions_independent_of_playback(settings, monkeypatch, duration, expected):
    a = bilibili.BilibiliAdapter(settings)
    c = engine.Creator(platform="bilibili", sourceId="123")
    monkeypatch.setattr(a, "recent", lambda _: [VIDEO])

    def api(path, *args, **params):
        if path == "web-interface/view":
            return {
                "owner": {"mid": 123, "name": "example"},
                "title": "Sample",
                "cid": 1,
                "pubdate": 1700000000,
                "duration": duration,
                "is_upower_preview": True,
                "is_upower_play": False,
                "is_upower_exclusive": True,
            }
        assert path == "player/wbi/v2"
        return {
            "subtitle": {
                "subtitles": [
                    {"lan": "ai-zh", "subtitle_url": "//example.hdslb.com/full"}
                ]
            }
        }

    class Reply:
        def raise_for_status(self):
            return self

        def json(self):
            return {"body": subtitle_file(SRT)}

    monkeypatch.setattr(a, "api", api)
    monkeypatch.setattr(a.client, "get", lambda url: Reply())
    monkeypatch.setattr(a, "audio", lambda *args: pytest.fail("trial audio"))
    card = a.fetch_recent(c, 3, {})[0]
    assert card.sourceQuality == expected
    assert card.sourceIssue == ("" if duration == 90 else "preview")
    assert bool(card.transcript) == (duration == 90)
    a.close()


def test_prefer_complete_caption_track_even_when_first_track_partial(
    settings, monkeypatch
):
    a = bilibili.BilibiliAdapter(settings)
    tracks = [{"lan": "zh-cn", "subtitle_url": "//example.hdslb.com/preview"}]
    monkeypatch.setattr(
        a, "api", lambda *args, **kw: {"subtitle": {"subtitles": tracks}}
    )

    class Reply:
        def __init__(self, url):
            self.url = url

        def raise_for_status(self):
            return self

        def json(self):
            rows = subtitle_file(SRT)
            return {"body": rows[:1] if self.url.endswith("preview") else rows}

    monkeypatch.setattr(a.client, "get", Reply)
    view = {
        "duration": 90,
        "subtitle": {
            "list": [{"lan": "ai-zh", "subtitle_url": "//example.hdslb.com/complete"}]
        },
    }
    assert "总结。" in a.transcript(VIDEO, 1, view)
    a.close()


def test_try_full_video_after_audio_failures_only_for_offline_decoder(
    settings, monkeypatch
):
    a = bilibili.BilibiliAdapter(settings)
    formats = []

    def api(*args, **kw):
        formats.append(kw["fnval"])
        if formats[-1] == 16:
            return {
                "timelength": 90000,
                "dash": {
                    "audio": [
                        {
                            "bandwidth": 32,
                            "baseUrl": "//a.bilivideo.com/audio",
                            "backupUrl": ["//b.bilivideo.com/audio"],
                        }
                    ]
                },
            }
        return {
            "timelength": 90000,
            "durl": [{"length": 90000, "url": "//c.bilivideo.com/video"}],
        }

    def transcribe(s, address, duration, referer):
        return "full" if address.endswith("/video") else ""

    monkeypatch.setattr(a, "api", api)
    monkeypatch.setattr(bilibili, "transcribe", transcribe)
    assert a.audio(VIDEO, 1, 90) == "full" and formats == [16, 0]
    formats.clear()
    settings.offline = None
    assert a.audio(VIDEO, 1, 90) == "" and formats == [16]
    assert asr.download("https://other.akamaized.net/data", "") is None
    a.close()


@pytest.mark.parametrize(
    "media",
    [
        {"is_preview": True, "timelength": 90000},
        {"timelength": 9000},
        {
            "timelength": 90000,
            "durl": [{"length": 6000, "url": "//a.bilivideo.com/clip"}],
        },
    ],
)
def test_no_retry_or_transcription_of_preview_media(settings, monkeypatch, media):
    a = bilibili.BilibiliAdapter(settings)

    def api(*args, **kw):
        assert kw["fnval"] == 16
        return media

    monkeypatch.setattr(a, "api", api)
    monkeypatch.setattr(bilibili, "transcribe", lambda *args: pytest.fail("trial"))
    assert not a.audio(VIDEO, 1, 90)
    a.close()


def test_subtitle_upgrade_and_dated_digest_without_platform_access(
    settings, monkeypatch
):
    class Offline:
        def __init__(self, settings):
            pass

        def resolve_subscription(self, sub):
            raise ValueError("platform unavailable")

        def close(self):
            pass

    monkeypatch.setitem(engine.ADAPTERS, "bilibili", Offline)
    ai = Summarizer(settings)
    old = ai.item(video())
    assert not old.summary.analysis and "付费" not in old.summary.tldr
    old_brief = ai.brief(str(old.publishedAt.date()), [old])
    feed = Feed(generatedAt=now(), dailyBriefings=[old_brief])
    save(settings.data, feed, {old.id: old}, {}, settings.days)
    path = settings.subtitles / (VIDEO + ".srt")
    path.write_text(SRT, encoding="utf8")
    assert engine.sync(settings)["updates"] == 1
    feed, items = load(settings.data)
    assert items[old.id].sourceQuality == "imported_subtitle"
    assert not items[old.id].sourceIssue and "总结。" in items[old.id].transcriptExcerpt
    assert feed.dailyBriefings[0].fingerprint != old_brief.fingerprint
    assert engine.sync(settings)["updates"] == 0
    settings.subscriptions = lambda: Config(subscriptions=[])
    assert engine.sync(settings)["updates"] == 0
    assert not load(settings.data)[1]


def test_only_full_story_drives_digest_when_available(settings):
    ai = Summarizer(settings)
    teaser = ai.item(video())
    full = video()
    full.id += "x"
    full.sourceQuality = "official_subtitle"
    full.sourceIssue = ""
    full.transcript = "这是正文中的完整例子。"
    result = ai.brief("2026-01-01", [teaser, ai.item(full)])
    assert result.itemCount == 1 and result.highlights[0].relatedItemIds == [full.id]
    assert engine.retry_videos({teaser.id: teaser}, teaser.creatorId, 30) == [VIDEO]
    assert not engine.retry_videos({teaser.id: teaser}, teaser.creatorId, 1)


@pytest.mark.parametrize("already_saved", [True, False])
def test_late_video_repairs_yesterdays_brief_without_resending(
    settings, monkeypatch, already_saved
):
    ai = Summarizer(settings)
    first = video()
    first.sourceQuality = "asr_transcript"
    first.sourceIssue = ""
    first.transcript = "这是一条完整的早间报道。"
    old = ai.item(first)
    brief = ai.brief(str(old.publishedAt.date()), [old])
    brief.notified = True
    second = first.model_copy(
        update={"id": first.id + "x", "transcript": "这是晚些时候发布的另一条新闻。"}
    )
    items = {old.id: old}
    if already_saved:
        items[second.id] = ai.item(second)
    save(
        settings.data,
        Feed(generatedAt=now(), dailyBriefings=[brief]),
        items,
        {},
        settings.days,
    )

    class Late:
        def __init__(self, settings):
            pass

        def resolve_subscription(self, sub):
            return engine.Creator(**sub.model_dump())

        def fetch_recent(self, *args):
            return [] if already_saved else [second]

        def close(self):
            pass

    monkeypatch.setitem(engine.ADAPTERS, "bilibili", Late)
    monkeypatch.setattr(
        engine, "notify", lambda _: pytest.fail("repeated notification")
    )
    assert engine.sync(settings)["failed"] == 0
    result = load(settings.data)[0].dailyBriefings[0]
    assert result.notified and result.itemCount == 2 and result.date == brief.date
    assert {i.relatedItemIds[0] for i in result.highlights} == {old.id, second.id}
    engine.sync(settings)
    assert result == load(settings.data)[0].dailyBriefings[0]
