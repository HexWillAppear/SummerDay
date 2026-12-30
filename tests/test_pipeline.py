from datetime import timedelta

import pytest

from pipeline import engine
from pipeline.adapters.bilibili import BilibiliAdapter, sign, subtitles
from pipeline.adapters.xiaoyuzhou import page_data
from pipeline.config import Settings
from pipeline.models import Candidate, Config, Creator, Feed, now
from pipeline.privacy import check
from pipeline.storage import better, load, save
from pipeline.summarizer import Summarizer, chapters
from pipeline.url_parser import parse_link, parse_opml

P = "a" * 24
V = "BV1abcdefghj"


def test_search_fallback_verifies_both_author_ids(settings, monkeypatch):
    adapter = BilibiliAdapter(settings)
    creator = Creator(platform="bilibili", sourceId="123", name="example")
    viewed = []

    def api(path, *args, **params):
        if path.startswith(("space/", "polymer/")):
            raise ValueError("source unavailable")
        if path == "web-interface/wbi/search/type":
            assert params["order"] == "pubdate" and params["keyword"] == creator.name
            return {
                "result": [
                    {"mid": 321, "bvid": V[:-1] + "x"},
                    {"mid": 123, "bvid": V[:-1] + "y"},
                    {"mid": 123, "bvid": V},
                    {"mid": 123, "bvid": V},
                ]
            }
        assert path == "web-interface/view"
        vid = params["bvid"]
        viewed.append(vid)
        return {
            "owner": {"mid": 123 if vid == V else 456, "name": "example"},
            "title": "title",
            "pubdate": 1700000000,
            "duration": 100,
            "is_upower_preview": True,
        }

    monkeypatch.setattr(adapter, "api", api)
    assert [c.sourceId for c in adapter.fetch_recent(creator, 3, {})] == [V]
    assert viewed == [V[:-1] + "y", V]
    adapter.close()


@pytest.mark.parametrize(
    "flags",
    [
        {"is_upower_preview": True},
        {"is_upower_exclusive": True, "is_upower_play": False},
        {"pages": [{}, {}]},
    ],
)
def test_partial_media_is_never_a_full_transcript(settings, monkeypatch, flags):
    adapter = BilibiliAdapter(settings)
    creator = Creator(platform="bilibili", sourceId="123")
    monkeypatch.setattr(adapter, "recent", lambda _: [V])
    monkeypatch.setattr(
        adapter,
        "api",
        lambda *a, **kw: {
            "owner": {"mid": 123, "name": "test"},
            "title": "title",
            "pubdate": 1700000000,
            "cid": 3,
            "duration": 600,
            "desc": "A brief description",
            **flags,
        },
    )
    monkeypatch.setattr(adapter, "audio", lambda *a: pytest.fail("preview audio"))
    checks = []

    def no_full_captions(*args):
        checks.append(args[0])
        return ""

    monkeypatch.setattr(adapter, "transcript", no_full_captions)
    assert adapter.fetch_recent(creator, 3, {})[0].sourceQuality == "shownotes_only"
    assert checks == ([] if "pages" in flags else [V])
    adapter.close()


@pytest.mark.parametrize(
    ("url", "id"),
    [
        ("https://www.xiaoyuzhoufm.com/podcast/" + P + "?utm_source=x", P),
        ("https://www.xiaoyuzhoufm.com/episode/" + P, "episode-" + P),
        ("https://www.bilibili.com/video/" + V, V),
        ("https://b23.tv/abc123", "short-abc123"),
        ("UID: 999", "999"),
        ("space.bilibili.com/888/video", "888"),
    ],
)
def test_parser(url, id):
    assert parse_link(url)["sourceId"] == id


def test_constrained_links_and_opml():
    with pytest.raises(ValueError):
        parse_link("https://evil.test/space.bilibili.com/12")
    with pytest.raises(ValueError):
        parse_link("https://space.bilibili.com.evil.test/12")
    items = parse_opml(
        '<opml><body><outline htmlUrl="https://space.bilibili.com/123"/><outline title="skip" xmlUrl="https://example.org/rss"/></body></opml>'
    )
    assert items[0]["sourceId"] == "123" and len(items) == 1
    assert len(Config(subscriptions=["123", items[0]]).subscriptions) == 1


def test_subtitles_and_signing():
    text = subtitles([{"from": i, "content": "test"} for i in [1, 5, 60]])
    assert text.count("[") == 2 and "[01:00]" in text
    signed = sign({"k": "a'!()b"}, "0123456789abcdef" * 4)
    assert signed["k"] == "ab" and len(signed["w_rid"]) == 32
    assert page_data(
        '<script id="__NEXT_DATA__">{"props":{"pageProps":{"podcast":{}}}}</script>'
    ) == {"podcast": {}}


def test_timestamps():
    result = chapters(
        [dict(timestamp=t, title="t") for t in ["01:23", "11:11", "12:34", "01:23"]],
        "01:23 text 12:34",
        600,
    )
    assert len(result) == 1 and result[0].seconds == 83


@pytest.fixture
def settings(tmp_path, monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.delenv("NOTIFY_WEBHOOK_URL", raising=False)
    s = Settings()
    s.data = tmp_path
    s.subscriptions = lambda: Config(subscriptions=["123"])
    return s


def story(days=0, quality="shownotes_only"):
    return Candidate(
        id="bilibili:" + V,
        platform="bilibili",
        sourceId=V,
        creatorId="bilibili:123",
        creatorName="neutral",
        title="title",
        url="https://example.org",
        publishedAt=now() - timedelta(days=days),
        sourceQuality=quality,
        rawShownotes="00:12 This is a sample sentence.",
    )


def test_archive_and_quality(settings):
    ai = Summarizer(settings)
    old = ai.item(story(31))
    new = ai.item(story(31, "official_subtitle"))
    assert better(old, new) and not better(new, old) and not better(new, new)
    feed = Feed(generatedAt=now())
    save(settings.data, feed, {old.id: old}, {}, 30)
    assert not feed.items and len(feed.archiveMonths) == 1
    assert load(settings.data)[1][old.id] == old
    save(settings.data, feed, {new.id: new}, {}, 30)
    assert load(settings.data)[1][new.id] == new
    save(settings.data, feed, {}, {}, 30)
    assert not load(settings.data)[1]


def test_sync_is_idempotent_and_survives_failure(settings, monkeypatch):
    class Fake:
        def __init__(self, settings):
            pass

        def resolve_subscription(self, s):
            return Creator(**s.model_dump())

        def fetch_recent(self, *args):
            return [story(), story()]

        def close(self):
            pass

    monkeypatch.setitem(engine.ADAPTERS, "bilibili", Fake)
    assert engine.sync(settings)["updates"] == 1
    assert engine.sync(settings)["updates"] == 0
    Fake.fetch_recent = lambda *args: 1 / 0
    assert engine.sync(settings)["failed"] == 1
    feed, items = load(settings.data)
    assert len(feed.dailyBriefings) == len(items) == 1
    settings.subscriptions = lambda: Config(subscriptions=[])
    engine.sync(settings)
    assert not load(settings.data)[1]


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("api.txt", b"x"),
        ("foo/.env", b"abc"),
        ("config/subscriptions.local.json", b"{}"),
        ("src/test", b"sk-" + b"0" * 24),
        ("doc", b"SESSDATA=" + b"x" * 20),
        ("config/subscriptions.json", b'{"subscriptions":[{}]}'),
        ("data/feed.json", b'{"items":[{}]}'),
        ("page.js", b"private_sample"),
    ],
)
def test_privacy(name, value):
    with pytest.raises(ValueError):
        check(name, value, [b"private_sample"], True)
