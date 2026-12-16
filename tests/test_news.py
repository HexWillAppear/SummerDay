import json

from pipeline.config import Settings
from pipeline.models import Candidate, now
from pipeline.sections import news_block
from pipeline.storage import better
from pipeline.summarizer import Summarizer, briefing_source, required_version

NOTES = """感谢赞助商。
展览馆将延长开放时间。为什么夜游受欢迎？本期轻解读就与之相关
05:10
。欢迎留言。
本期还有关于轮渡、铁路、公交和机场的新动态
01:20
，欢迎收听！"""


def episode(notes=NOTES):
    return Candidate(
        platform="xiaoyuzhou",
        id="sample",
        sourceId="episode",
        creatorId="publisher",
        creatorName="example",
        title="展览馆的夜间经济",
        url="https://example.org",
        rawShownotes=notes,
        transcript=(
            "[00:05] 预告展览馆的特别活动\n"
            "[01:18] 轮渡增加一班\n[02:02] 铁路加开列车\n"
            "[03:14] 公交调整路线\n[04:18] 机场延长服务时间\n"
            "[04:55] 下面让我们走进今天的轻解读，展览馆夜游\n"
            "[05:15] 展览馆夜游详情" + "特别活动" * 250
        ),
        durationSeconds=900,
        publishedAt=now(),
        sourceQuality="asr_transcript",
    )


def test_roundup_uses_publisher_times_not_order_or_runtime():
    block = news_block(episode())
    assert (block.start, block.end) == (80, 310)
    assert block.subjects == ("轮渡", "铁路", "公交", "机场")
    assert block.closing == "展览馆将延长开放时间。"
    chronological = news_block(episode("01:00 今日新闻\n07:15 微专题 · 夜间开放"))
    assert (chronological.start, chronological.end, chronological.closing) == (
        60,
        435,
        "夜间开放",
    )
    assert news_block(episode("01:00 访谈开始\n07:00 轻解读")) is None
    assert news_block(episode("08:00 新闻\n04:00 微专题")) is None
    assert news_block(episode("00:15 新闻\n20:00 微专题")) is None


def test_one_closing_item_and_four_distinct_news_stories(monkeypatch):
    ai = Summarizer(Settings())
    source = episode()

    def model(prompt, data, parse):
        body = json.dumps(data, ensure_ascii=False)
        assert "展览馆" not in body and "赞助" not in body
        assert "轮渡增加一班" in body and "机场延长服务时间" in body
        return parse(
            {
                "tldr": "轮渡增班；铁路加车；公交调整路线；机场延长服务时间",
                "keyTakeaways": [
                    "轮渡增班",
                    "轮渡客流",
                    "公交改线",
                    "铁路加车",
                    "铁路加车",
                ],
                "chapters": [
                    {
                        "timestamp": "04:18",
                        "title": "机场消息",
                        "summary": "机场延长服务时间",
                    },
                    {"timestamp": "05:15", "title": "越界章节"},
                ],
                "analysis": [
                    {
                        "topic": "轮渡",
                        "evidence": "加一班",
                        "explanation": "缩短等待",
                        "timestamp": "01:18",
                    },
                ],
            }
        )

    monkeypatch.setattr(ai, "generate", model)
    result = ai.item(source)
    s = result.summary
    assert s.tldr == "轮渡增班。铁路加车。"
    assert s.keyTakeaways == [
        "轮渡增班",
        "铁路加车",
        "公交改线",
        "机场延长服务时间",
        "展览馆将延长开放时间。",
    ]
    assert [ch.seconds for ch in s.chapters] == [258, 310]
    assert s.analysis[0].seconds == 78
    assert result.title == source.title
    assert "展览馆" not in json.dumps(briefing_source(result), ensure_ascii=False)
    assert better(result.model_copy(update={"summaryVersion": 2}), result)
    assert not better(result, result)


def test_notes_without_transcript_do_not_invent_headlines(monkeypatch):
    ai = Summarizer(Settings())
    candidate = episode()
    candidate.transcript = ""
    candidate.sourceQuality = "shownotes_only"
    monkeypatch.setattr(ai, "client", None)
    item = ai.item(candidate)
    assert item.generatedBy == "extract"
    assert "轮渡" in item.summary.tldr
    assert item.summary.keyTakeaways == ["展览馆将延长开放时间。"]
    assert item.summary.analysis == []
    brief = ai.brief(str(now().date()), [item])
    assert "展览馆" not in brief.headline


def test_single_topic_does_not_trigger_an_upgrade(monkeypatch):
    ai = Summarizer(Settings())
    candidate = episode("01:20 演出筹备\n05:10 舞美设计")
    assert required_version(candidate) == 2

    def model(prompt, data, parse):
        assert data["标题"] == candidate.title
        assert data["字幕或语音转写"] == candidate.transcript
        return parse(
            {
                "tldr": "完整节目",
                "keyTakeaways": ["舞美", "灯光"],
                "analysis": [
                    {"topic": "布置", "evidence": "实景", "explanation": "还原现场"}
                ],
            }
        )

    monkeypatch.setattr(ai, "generate", model)
    item = ai.item(candidate)
    assert item.summary.keyTakeaways == ["舞美", "灯光"]
    assert briefing_source(item)["title"] == candidate.title
