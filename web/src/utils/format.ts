import type { Briefing, Item } from "../types/feed";
export const platformName = { xiaoyuzhou: "小宇宙", bilibili: "哔哩哔哩" };
export const guide = "https://github.com/HexWillAppear/SummerDay#quick-start";
export const day = (when: Date | string = new Date()) =>
  new Date(+new Date(when) + 28800000).toISOString().slice(0, 10);
export const clock = (when: string) =>
  new Date(when).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
export function group(when: string) {
  const d = day(when);
  return d === day()
    ? "今天"
    : d === day(new Date(Date.now() - 86400000))
      ? "昨天"
      : d.slice(5).replace("-", " 月 ") +
        " 日" +
        (d.slice(0, 4) !== day().slice(0, 4) ? " · " + d.slice(0, 4) : "");
}
export const duration = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .slice(s < 3600 ? 1 : 0)
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export function safe(url?: string) {
  if (!url) return "";
  if (url.startsWith("data:image/svg+xml,")) return url;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}
export const jump = (i: Item, t: number) =>
  safe(i.url) + (i.platform === "bilibili" ? "?t=" + t : "");
export function note(i: Item) {
  const s = i.summary;
  return [
    "# " + i.title,
    "[" +
      i.creatorName +
      "](" +
      safe(i.url) +
      ") · " +
      day(i.publishedAt) +
      " · " +
      i.sourceQualityLabel,
    s.tldr,
    s.keyTakeaways.map((v) => "- " + v).join("\n"),
    ...(s.analysis ?? []).map((a) =>
      [
        "## " + a.topic + (a.timestamp ? " · " + a.timestamp : ""),
        a.evidence,
        a.explanation,
        a.implication,
        a.caveat,
      ]
        .filter(Boolean)
        .join("\n\n"),
    ),
    s.watchFor?.length
      ? "## 后续观察\n\n" + s.watchFor.map((x) => "- " + x).join("\n")
      : "",
    s.chapters
      .map(
        (c) =>
          "- [" +
          c.timestamp +
          "](" +
          jump(i, c.seconds) +
          ") " +
          c.title +
          " " +
          c.summary,
      )
      .join("\n"),
    s.quotes.map((q) => "> " + q).join("\n"),
    s.insight,
    s.tags.map((t) => "#" + t).join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
}
export const digest = (b: Briefing, items: Item[]) =>
  [
    "# " + b.date + " · " + b.headline,
    b.overview,
    ...b.highlights.map(
      (h) =>
        "## " +
        h.topic +
        "\n\n" +
        h.summary +
        (h.whyItMatters ? "\n\n" + h.whyItMatters : "") +
        (h.watchFor ? "\n\n后续观察 · " + h.watchFor : "") +
        "\n\n" +
        items
          .filter((i) => h.relatedItemIds.includes(i.id))
          .map((i) => "[" + i.title + "](" + safe(i.url) + ")")
          .join(" · "),
    ),
  ].join("\n\n");
export function download(name: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export const readStorage = <T>(key: string, fallback: T): T => {
  try {
    return (
      JSON.parse(localStorage.getItem("summerday:" + key) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
};
export function remember(key: string, value: unknown) {
  try {
    localStorage.setItem("summerday:" + key, JSON.stringify(value));
  } catch (error) {
    // Preferences must not prevent the reader or the recovery screen loading.
    if (key !== "read" && key !== "dark" && key !== "stars") throw error;
  }
}
