"""Accept time-coded captions for a known video. Do not promote a trial clip."""

import json
import math
import re

from .sections import CLOCK, seconds


def subtitles(lines):
    chunks = []
    last = -30
    for row in lines:
        sec = int(row["from"])
        if sec - last >= 30:
            chunks.append(f"\n[{sec // 60:02d}:{sec % 60:02d}]")
            last = sec
        chunks.append(row["content"].strip())
    return " ".join(chunks).strip()


def full_captions(lines, duration):
    """Require speech near both ends and reject sparse or truncated exports."""
    if not duration or not isinstance(lines, list):
        return ""
    cues = []
    last = 0
    for row in lines:
        start, end = float(row["from"]), float(row["to"])
        content = row["content"].strip()
        if not content:
            continue
        if not (
            math.isfinite(start)
            and math.isfinite(end)
            and 0 <= start < end <= duration + 5
        ):
            return ""
        if cues and (
            start < cues[-1]["from"] or start - last > max(60, duration * 0.15)
        ):
            return ""
        cues.append({"from": start, "content": content})
        last = end
    margin = min(60, duration * 0.12)
    if not cues or cues[0]["from"] > margin or last < duration - margin:
        return ""
    if len(cues) < max(1, duration // 45):
        return ""
    return subtitles(cues)


def subtitle_file(text):
    """Parse Bilibili JSON, SubRip or WebVTT copied from a caption exporter."""
    if text.lstrip().startswith(("{", "[")):
        body = json.loads(text)
        return body["body"] if isinstance(body, dict) else body
    cues = []
    for block in re.split(r"\n[ \t]*\n", text.replace("\r\n", "\n")):
        lines = block.strip().splitlines()
        for n, line in enumerate(lines[:2]):
            if "-->" not in line:
                continue
            start, end = [CLOCK.search(part) for part in line.split("-->", 1)]
            if not start or not end:
                raise ValueError("missing caption time")

            def at(m):
                fraction = re.match(r"[,.](\d{1,3})", m.string[m.end() :])
                return seconds(m) + (float("0." + fraction[1]) if fraction else 0)

            content = re.sub(r"<[^>\n]{1,120}>", "", " ".join(lines[n + 1 :]))
            cues.append({"from": at(start), "to": at(end), "content": content})
            break
    return cues


def imported(folder, video, duration):
    if not re.fullmatch(r"BV[a-zA-Z0-9]{10}", video):
        return "", ""
    candidates = [folder / (video + ext) for ext in (".srt", ".vtt", ".json")]
    # The extension puts the BV number at the end, after the video title.
    # Require the exact suffix so an unrelated BV mentioned in a title cannot match.
    suffix = re.compile(rf"_{video}_字幕(?: \(\d+\))?\.srt$")
    candidates.extend(
        path
        for path in sorted(folder.glob(f"*_{video}_字幕*.srt"))
        if suffix.search(path.name)
    )
    error = ""
    for path in candidates:
        if not path.is_file():
            continue
        error = "incomplete_subtitle"
        try:
            if not path.is_symlink() and path.stat().st_size <= 2 * 1024 * 1024:
                rows = subtitle_file(path.read_text(encoding="utf-8-sig"))
                if result := full_captions(rows, duration):
                    return result, ""
        except (
            OSError,
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            RecursionError,
            OverflowError,
        ):
            pass
    return "", error
