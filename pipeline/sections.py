"""Identify a news roundup and its closing feature from the publisher's cues."""

import re
from dataclasses import dataclass

CLOCK = re.compile(r"(?<![\d:])(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![:\d])")
ASR_CUE = re.compile(r"\[" + CLOCK.pattern + r"\]")
NEWS = re.compile(
    r"(?:本期|今天|本集)?还有关于(.{2,120}?)的(?:最新动态|新动态|最新消息|新闻)"
)
FEATURE = re.compile(r"轻解读|微专题|小专题|本期.{0,16}回复|专题解读|深度专题")
ROUNDUP = re.compile(r"^(?:今日|本期|早间|每日)?(?:新闻|快讯|要闻|简讯|商业科技动态)")
TRANSITION = re.compile(r"下面.{0,14}走进|欢迎来到|^.{0,10}回复时间|以上这些就是")


def seconds(m):
    h, minute, sec = m.groups()
    return int(h or 0) * 3600 + int(minute) * 60 + int(sec)


@dataclass(frozen=True)
class NewsBlock:
    start: int
    end: int
    subjects: tuple[str, ...]
    closing: str

    def transcript(self, text):
        # ASR timestamps mark chunk starts and can differ from chapter markers.
        chunks = list(ASR_CUE.finditer(text))
        if not chunks:
            return text
        rows = []
        for n, mark in enumerate(chunks):
            t = seconds(mark)
            if not self.start - 8 <= t < self.end:
                continue
            stop = chunks[n + 1].start() if n + 1 < len(chunks) else len(text)
            line = text[mark.end() : stop].strip()
            if t >= self.end - 30 and (transition := TRANSITION.search(line)):
                line = line[: transition.start()].strip()
                if line:
                    rows.append(f"{mark[0]} {line}")
                break
            if line:
                rows.append(f"{mark[0]} {line}")
        return "\n".join(rows)


def news_block(story):
    """Require both a news cue and a later feature. Never split by runtime alone."""
    notes = story.rawShownotes
    marks = list(CLOCK.finditer(notes))
    if len(marks) < 2:
        return None
    start = end = None
    subjects = ()
    closing = ""
    for n, mark in enumerate(marks):
        before = notes[marks[n - 1].end() if n else 0 : mark.start()].rstrip(
            " \t\r\n[【（("
        )
        after = notes[
            mark.end() : marks[n + 1].start() if n + 1 < len(marks) else len(notes)
        ]
        after = after.lstrip(" \t\r\n]】）)·-|｜").split("\n")[0]
        # Some publishers put the time *after* a description and list the
        # feature first. Use actual clock values, not the order in the notes.
        if cue := NEWS.search(before[-160:]):
            start = seconds(mark)
            subjects = tuple(
                x.strip() for x in re.split(r"[、，,]|以及|和|与", cue[1]) if x.strip()
            )
        elif FEATURE.search(before[-24:]):
            end = seconds(mark)
            paragraph = before.splitlines()[-1]
            first = re.match(r"[^。！？\n]{6,80}。", paragraph)
            if first and not re.search(r"赞助|感谢|优惠|扫码|https?://", first[0]):
                closing = first[0]
        elif start is None and ROUNDUP.match(after):
            start = seconds(mark)
        elif end is None and FEATURE.match(after):
            end = seconds(mark)
            label = FEATURE.sub("", after, count=1).lstrip(" ·：:-｜|")
            closing = re.split(r"(?<=[。！？])", label, maxsplit=1)[0]
    if start is None or end is None or end <= start:
        return None
    if story.durationSeconds and end >= story.durationSeconds:
        return None
    return NewsBlock(start, end, subjects, closing or story.title)
