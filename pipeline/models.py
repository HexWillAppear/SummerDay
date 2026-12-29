from datetime import datetime, timedelta, timezone
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

TZ = timezone(timedelta(hours=8))
Platform = Literal["xiaoyuzhou", "bilibili"]
Quality = Literal[
    "official_subtitle", "imported_subtitle", "asr_transcript", "shownotes_only"
]
SourceIssue = Literal[
    "",
    "preview",
    "multipart",
    "no_transcript",
    "disabled",
    "duration",
    "incomplete_subtitle",
]
LABEL = {
    "official_subtitle": "官方字幕总结",
    "imported_subtitle": "导入字幕总结",
    "asr_transcript": "全文转录总结",
    "shownotes_only": "简介解析总结",
}
RANK = {
    "official_subtitle": 3,
    "imported_subtitle": 3,
    "asr_transcript": 2,
    "shownotes_only": 1,
}


def now():
    return datetime.now(TZ)


class Subscription(BaseModel):
    id: str = ""
    platform: Platform
    sourceId: str
    name: str = Field(default="", max_length=200)
    url: str = ""
    enabled: bool = True
    tags: list[str] = []
    addedAt: AwareDatetime | None = None
    avatar: str = ""
    bio: str = ""

    @model_validator(mode="after")
    def canonical(self):
        from .url_parser import canonical_url

        self.id = f"{self.platform}:{self.sourceId}"
        self.url = canonical_url(self.platform, self.sourceId)
        return self


class Config(BaseModel):
    version: Literal[1] = 1
    subscriptions: list[Subscription] = Field(max_length=500)

    @field_validator("subscriptions", mode="before")
    @classmethod
    def parse_links(cls, value):
        from .url_parser import parse_link

        if not isinstance(value, list):
            raise ValueError("需要订阅列表")
        return [
            parse_link(x)
            if isinstance(x, str)
            else (x | parse_link(x["url"]))
            if isinstance(x, dict) and "sourceId" not in x and "url" in x
            else x
            for x in value
        ]

    @field_validator("subscriptions")
    @classmethod
    def unique(cls, value):
        return list({s.id: s for s in value}.values())


class Creator(Subscription):
    latestPublishedAt: AwareDatetime | None = None
    itemCount: int = 0
    subscriptionId: str = ""


class Chapter(BaseModel):
    timestamp: str
    seconds: int = Field(ge=0)
    title: str
    summary: str = ""


class Analysis(BaseModel):
    topic: str = Field(min_length=1, max_length=90)
    evidence: str = Field(min_length=1)
    explanation: str = Field(min_length=1)
    implication: str = ""
    caveat: str = ""
    timestamp: str = ""
    seconds: int | None = None


class Summary(BaseModel):
    tldr: str = Field(min_length=1)
    keyTakeaways: list[str] = []
    chapters: list[Chapter] = []
    quotes: list[str] = []
    insight: str = ""
    tags: list[str] = []
    analysis: list[Analysis] = []
    watchFor: list[str] = []


class Story(BaseModel):
    id: str
    platform: Platform
    sourceId: str
    creatorId: str
    creatorName: str
    creatorAvatar: str = ""
    title: str
    url: str
    cover: str = ""
    audioUrl: str | None = None
    publishedAt: AwareDatetime
    fetchedAt: AwareDatetime = Field(default_factory=now)
    durationSeconds: int = 0
    rawShownotes: str = ""
    sourceQuality: Quality = "shownotes_only"
    sourceIssue: SourceIssue = ""

    @field_validator("publishedAt")
    @classmethod
    def local_date(cls, value):
        return value.astimezone(TZ)


class Candidate(Story):
    transcript: str = Field(default="", exclude=True)


class Item(Story):
    sourceQualityLabel: str
    transcriptExcerpt: str = ""
    summary: Summary
    generatedBy: Literal["model", "extract"]
    summaryVersion: int = 1


class Highlight(BaseModel):
    topic: str
    summary: str
    relatedItemIds: list[str]
    whyItMatters: str = ""
    watchFor: str = ""


class Briefing(BaseModel):
    date: str
    headline: str
    overview: str
    highlights: list[Highlight]
    itemCount: int
    generatedAt: AwareDatetime = Field(default_factory=now)
    fingerprint: str = ""
    generatedBy: Literal["model", "extract"] = "extract"
    notified: bool = False


class Feed(BaseModel):
    schemaVersion: Literal[1] = 1
    generatedAt: AwareDatetime | None = None
    timezone: str = "Asia/Shanghai"
    creators: list[Creator] = []
    dailyBriefings: list[Briefing] = []
    items: list[Item] = []
    archiveMonths: list[str] = []
