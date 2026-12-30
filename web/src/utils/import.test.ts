import { test, expect } from "vitest";
import { parseLink, parseInput, config, opml } from "./importExport";
import {
  captionLink,
  day,
  duration,
  safe,
  jump,
  videoNotice,
  needsVideoCaptions,
} from "./format";
import { demoData } from "../data/demoFixture";
test("normalize share links and reject unrelated hosts", () => {
  expect(parseLink("UID 123")?.sourceId).toBe("123");
  expect(parseLink("https://b23.tv/abcdef?utm=1")?.sourceId).toBe(
    "short-abcdef",
  );
  expect(
    parseLink("https://www.bilibili.com/video/BV1234567890/")?.sourceId,
  ).toBe("BV1234567890");
  expect(parseLink("https://space.bilibili.com.fake.com/123")).toBeNull();
  expect(
    parseLink(
      "小宇宙 https://www.xiaoyuzhoufm.com/episode/" + "a".repeat(24) + "?x=1",
    )?.sourceId,
  ).toBe("episode-" + "a".repeat(24));
});
test("deduplicate and strip tracking params and secrets from export", () => {
  const rows = parseInput(
    "123\nhttps://space.bilibili.com/123?from=share\n456",
  ).rows;
  expect(rows).toHaveLength(2);
  expect(config(rows)).not.toContain("from=share");
  expect(parseInput(config(rows)).rows).toMatchObject(rows);
  expect(opml([{ ...rows[0], name: "A&B" }])).toContain("A&amp;B");
  expect(
    parseInput('[{"sourceId":"12","platform":"bilibili","token":"secret"}]')
      .rows[0],
  ).not.toHaveProperty("token");
});
test("use Shanghai day, elapsed time and optional deep links", () => {
  expect(day("2026-03-17T17:16:00Z")).toBe("2026-03-18");
  expect(duration(3644)).toBe("01:00:44");
  expect(safe("javascript:alert(1)")).toBe("");
  expect(jump(demoData().feed.items[1], 35)).toContain("?t=35");
});
test("pending captions include only Bilibili videos without a full source", () => {
  const card = {
    ...demoData().feed.items[1],
    platform: "bilibili",
    sourceQuality: "shownotes_only",
  } as const;
  expect(needsVideoCaptions(card)).toBe(true);
  expect(needsVideoCaptions({ ...card, platform: "xiaoyuzhou" })).toBe(false);
  for (const sourceQuality of [
    "official_subtitle",
    "imported_subtitle",
    "asr_transcript",
  ] as const) {
    expect(needsVideoCaptions({ ...card, sourceQuality })).toBe(false);
  }
});
test("video access messages and subtitle editor links are scoped to a known video", () => {
  const i = demoData().feed.items[1];
  expect(
    videoNotice({
      ...i,
      platform: "bilibili",
      sourceQuality: "shownotes_only",
      sourceIssue: "preview",
    }),
  ).toContain("试看");
  expect(videoNotice({ ...i, sourceQuality: "imported_subtitle" })).toBe("");
  expect(captionLink("user/private", "BV1234567890")).toBe(
    "https://github.com/user/private/new/main?filename=data/subtitles/BV1234567890.srt",
  );
  expect(captionLink("user/private", "../config")).toBe("");
  expect(captionLink("", "BV1234567890")).toBe("");
});
