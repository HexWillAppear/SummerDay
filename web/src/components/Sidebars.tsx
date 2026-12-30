import {
  BarChart3,
  ListFilter,
  Layers,
  Bookmark,
  CircleDot,
  Hash,
  Download,
  FileText,
  Settings2,
  Plus,
  RefreshCw,
  Check,
  AlertCircle,
  History,
  Captions,
} from "lucide-react";
import { Art, PlatformIcon } from "./Common";
import type {
  Creator,
  Item,
  Briefing,
  Health,
  Subscription,
} from "../types/feed";
import {
  clock,
  day,
  digest,
  download,
  needsVideoCaptions,
} from "../utils/format";
import { config, opml } from "../utils/importExport";
export const views = {
  all: "全部动态",
  xiaoyuzhou: "小宇宙",
  bilibili: "哔哩哔哩",
  unread: "未读",
  saved: "已收藏",
  captions: "待补字幕",
};
export type View = keyof typeof views;
export function LeftSidebar(p: {
  items: Item[];
  creators: Creator[];
  read: string[];
  stars: string[];
  selected: string;
  view: View;
  choose: (s: string) => void;
  filter: (v: View) => void;
  manage: () => void;
  add: () => void;
  last: string | null;
}) {
  const { items, creators, read, stars } = p;
  const unread = items.filter((i) => !read.includes(i.id));
  const count = {
    all: items.length,
    xiaoyuzhou: items.filter((i) => i.platform === "xiaoyuzhou").length,
    bilibili: items.filter((i) => i.platform === "bilibili").length,
    unread: unread.length,
    saved: items.filter((i) => stars.includes(i.id)).length,
    captions: items.filter(needsVideoCaptions).length,
  };
  return (
    <div className="side">
      <section className="panel stats">
        <div className="row between">
          {[
            creators.length,
            items.filter((i) => day(i.publishedAt) === day()).length,
            count.saved,
          ].map((v, n) => (
            <div key={n}>
              <b>{v}</b>
              <small>{["已订阅", "今日更新", "已收藏"][n]}</small>
            </div>
          ))}
        </div>
        <small className="row last">
          <RefreshCw size={13} />
          {p.last
            ? (day(p.last) === day() ? "今天" : day(p.last).slice(5)) +
              " " +
              clock(p.last) +
              " 同步"
            : "等待首次同步"}
        </small>
      </section>
      <section className="panel filters">
        {(Object.keys(views) as View[])
          .filter((k) => k !== "captions" || count.captions > 0)
          .map((k) => (
            <button
              key={k}
              onClick={() => p.filter(k)}
              className={"row " + (p.view === k && !p.selected ? "active" : "")}
            >
              {k === "all" ? (
                <Layers />
              ) : k === "unread" ? (
                <CircleDot />
              ) : k === "saved" ? (
                <Bookmark />
              ) : k === "captions" ? (
                <Captions />
              ) : (
                <PlatformIcon p={k} />
              )}
              {views[k]}
              <small>{count[k]}</small>
            </button>
          ))}
      </section>
      <section className="panel creators">
        <div className="row between">
          <h3>我的订阅</h3>
          <button
            aria-label="管理订阅"
            title="管理订阅"
            className="icon"
            onClick={p.manage}
          >
            <Settings2 />
          </button>
        </div>
        {creators.map((c) => (
          <button
            className={"row person " + (p.selected === c.id ? "active" : "")}
            key={c.id}
            onClick={() => p.choose(c.id)}
          >
            <Art p={c.platform} url={c.avatar} />
            <span className="truncate">{c.name || c.sourceId}</span>
            {unread.some((i) => i.creatorId === c.id) && <i />}
          </button>
        ))}
        <button className="row addSide" onClick={p.add}>
          <Plus size={17} />
          添加订阅
        </button>
      </section>
    </div>
  );
}

type Right = {
  tag: string;
  items: Item[];
  read: string[];
  pick: (t: string) => void;
  subs: Subscription[];
  health: Health;
  brief?: Briefing;
  older?: string;
  load: () => void;
  demo: boolean;
  busy: boolean;
};
export function RightSidebar(p: Right) {
  const { health: h, items } = p;
  const tags = new Map<string, number>();
  for (const i of items)
    for (const t of i.summary.tags) tags.set(t, (tags.get(t) || 0) + 1);
  const today = new Date(day()),
    first = +today - ((today.getUTCDay() + 6) % 7) * 86400000;
  const week = items.filter((i) => +new Date(day(i.publishedAt)) >= first);
  const read = week.filter((i) => p.read.includes(i.id));
  return (
    <div className="side">
      <section className="panel tools">
        <h3 className="row">
          <Hash />
          热门话题
        </h3>
        <div className="row cloud">
          {[...tags]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(([tag]) => (
              <button
                className={tag === p.tag ? "active" : ""}
                key={tag}
                onClick={() => p.pick(tag)}
              >
                {tag}
              </button>
            ))}
        </div>
      </section>
      <section className="panel tools">
        <h3 className="row">
          <BarChart3 />
          本周阅读
        </h3>
        <div className="row between reading">
          <strong>已读 {read.length} 条</strong>
          <small>共 {week.length} 条</small>
        </div>
        <progress value={read.length} max={week.length || 1} />
        <small>
          已读内容原长约{" "}
          {Math.round(read.reduce((a, i) => a + i.durationSeconds, 0) / 60)}{" "}
          分钟
        </small>
        <details className="health">
          <summary>
            <span className="row">
              {h.failed ? <AlertCircle /> : <Check />}
              {p.demo
                ? "示例数据"
                : h.failed
                  ? h.failed + " 个来源更新失败"
                  : "同步完成"}
            </span>
          </summary>
          <p>
            本次更新 {h.updates} 条<br />
            仅有简介 {h.notesOnly} 条 · 原文摘录 {h.extractOnly} 条
          </p>
          {h.events.map((e) => (
            <p key={e.creatorId}>
              {items.find((i) => i.creatorId === e.creatorId)?.creatorName ||
                e.platform}{" "}
              · {e.state === "ok" ? "已检查" : "获取失败，稍后重试"}
            </p>
          ))}
        </details>
      </section>
      <section className="panel tools links">
        <h3 className="row">
          <ListFilter />
          快捷操作
        </h3>
        {p.brief && (
          <button
            onClick={() =>
              download(p.brief!.date + ".md", digest(p.brief!, items))
            }
          >
            <FileText />
            导出晨报 Markdown
          </button>
        )}
        {!p.demo && (
          <>
            <button
              onClick={() => download("subscriptions.json", config(p.subs))}
            >
              <Download />
              导出订阅 JSON
            </button>
            <button
              onClick={() => download("subscriptions.opml", opml(p.subs))}
            >
              <Download />
              导出订阅 OPML
            </button>
          </>
        )}
        {p.older && (
          <button disabled={p.busy} onClick={p.load}>
            <History />
            加载 {p.older} 归档
          </button>
        )}
      </section>
    </div>
  );
}
