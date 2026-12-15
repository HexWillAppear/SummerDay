import type { Subscription, Platform } from "../types/feed";
const vid = /^BV[a-zA-Z0-9]{10}$/,
  pid = /^[0-9a-f]{24}$/i,
  uid = /^[1-9][0-9]{0,19}$/;
export function parseLink(input: string, name = ""): Subscription | null {
  let v = input.trim().replace(/^UID[：:\s]*/i, "");
  if (uid.test(v)) v = "https://space.bilibili.com/" + v;
  if (vid.test(v)) v = "https://www.bilibili.com/video/" + v;
  let u: URL;
  try {
    u = new URL(v.match(/https?:\/\/[^\s<>"，。]+/i)?.[0] ?? "https://" + v);
  } catch {
    return null;
  }
  const [a, b] = u.pathname.slice(1).split("/");
  const host = u.hostname;
  let platform: Platform = "bilibili",
    sourceId = "",
    path = "";
  if (
    ["www.xiaoyuzhoufm.com", "xiaoyuzhoufm.com"].includes(host) &&
    ["podcast", "episode"].includes(a) &&
    pid.test(b)
  ) {
    platform = "xiaoyuzhou";
    sourceId = (a === "episode" ? "episode-" : "") + b.toLowerCase();
    path = "www.xiaoyuzhoufm.com/" + a + "/" + b.toLowerCase();
  } else if (
    (host === "space.bilibili.com" && uid.test(a)) ||
    (host === "m.bilibili.com" && a === "space" && uid.test(b))
  ) {
    sourceId = a === "space" ? b : a;
    path = "space.bilibili.com/" + sourceId;
  } else if (
    ["bilibili.com", "www.bilibili.com", "m.bilibili.com"].includes(host) &&
    a === "video" &&
    vid.test(b)
  ) {
    sourceId = b;
    path = "www.bilibili.com/video/" + b;
  } else if (host === "b23.tv" && /^[\w-]{2,40}$/.test(a)) {
    sourceId = "short-" + a;
    path = host + "/" + a;
  } else return null;
  return {
    id: platform + ":" + sourceId,
    platform,
    sourceId,
    name: name.slice(0, 200),
    url: "https://" + path,
    enabled: true,
    addedAt: new Date().toISOString(),
  };
}
export function normalize(x: unknown): Subscription | null {
  if (typeof x === "string") return parseLink(x);
  if (!x || typeof x !== "object") return null;
  const a = x as Partial<Subscription>;
  const id = String(a.sourceId ?? "");
  const url =
    a.url ||
    (a.platform === "xiaoyuzhou"
      ? "https://www.xiaoyuzhoufm.com/" +
        (id.startsWith("episode-") ? "episode/" + id.slice(8) : "podcast/" + id)
      : id);
  const sub = parseLink(String(url), String(a.name ?? ""));
  if (!sub || (a.platform && a.platform !== sub.platform)) return null;
  return {
    ...sub,
    enabled: a.enabled !== false,
    tags: Array.isArray(a.tags)
      ? a.tags.filter((t) => typeof t === "string")
      : [],
    addedAt: a.addedAt || sub.addedAt,
  };
}
export function parseInput(raw: string) {
  const text = raw.trim();
  let list: unknown[] = [];
  if (!text) return { rows: [], error: "" };
  try {
    if (text.startsWith("<")) {
      const xml = new DOMParser().parseFromString(text, "application/xml");
      if (xml.querySelector("parsererror")) throw Error();
      for (const o of xml.querySelectorAll("outline")) {
        const link = ["htmlUrl", "xmlUrl", "url", "text"]
          .map((k) => o.getAttribute(k))
          .find((s) => s && parseLink(s));
        if (link || !o.children.length)
          list.push({
            url: link,
            name: o.getAttribute("title") || o.getAttribute("text") || "",
          });
      }
    } else if (/^[\[{]/.test(text)) {
      const d = JSON.parse(text);
      list = Array.isArray(d) ? d : (d.subscriptions ?? [d]);
    } else list = text.split(/\r?\n/).filter((v) => v.trim());
    const valid = list.map(normalize).filter((x): x is Subscription => !!x);
    const rows = Array.from(new Map(valid.map((x) => [x.id, x])).values());
    const bad = list.length - valid.length;
    return {
      rows,
      error: !rows.length
        ? "未识别到支持的链接，请检查平台和格式。"
        : bad
          ? "已略过 " + bad + " 条不支持的链接。"
          : "",
    };
  } catch {
    return { rows: [], error: "无法解析文件，请检查 JSON 或 OPML 格式。" };
  }
}
export const config = (subscriptions: Subscription[]) =>
  JSON.stringify(
    { version: 1, subscriptions: subscriptions.map(normalize) },
    null,
    2,
  );
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export const opml = (rows: Subscription[]) =>
  '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>SummerDay</title></head><body>\n' +
  rows
    .map(
      (s) =>
        '<outline type="link" text="' +
        escape(s.name || s.id) +
        '" htmlUrl="' +
        escape(s.url) +
        '"/>',
    )
    .join("\n") +
  "\n</body></opml>";
