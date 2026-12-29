import { useState } from "react";
import {
  CheckCheck,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  AudioLines,
  Layers,
  Sunrise,
  ExternalLink,
  Clock3,
} from "lucide-react";
import type { Item, Briefing, Creator } from "../types/feed";
import { Art, Dialog, SiteLink, PlatformIcon } from "./Common";
import {
  captionLink,
  clock,
  duration,
  digest,
  note,
  day,
  platformName,
  jump,
  videoNotice,
} from "../utils/format";
export function CreatorStrip({
  creators,
  selected,
  choose,
}: {
  creators: Creator[];
  selected: string;
  choose: (id: string) => void;
}) {
  return (
    <div className="panel row strip">
      <button className={!selected ? "chosen" : ""} onClick={() => choose("")}>
        <span className="art all">
          <Layers size={22} />
        </span>
        <small>全部动态</small>
      </button>
      {creators.map((c) => (
        <button
          title={c.name || c.sourceId}
          key={c.id}
          className={
            (c.id === selected ? "chosen " : "") +
            (c.latestPublishedAt &&
            Date.now() - Date.parse(c.latestPublishedAt) < 86400000
              ? "updated"
              : "")
          }
          onClick={() => choose(c.id)}
        >
          <Art url={c.avatar} p={c.platform} />
          <small className="truncate">{c.name || c.sourceId}</small>
        </button>
      ))}
    </div>
  );
}

type CopyText = (v: string) => void;
type BriefProps = {
  brief: Briefing;
  items: Item[];
  copy: CopyText;
  locate: (id: string) => void;
};
export function DailyBriefingCard({
  brief: b,
  items,
  copy,
  locate,
}: BriefProps) {
  const [open, toggle] = useState(true);
  return (
    <section className="panel briefing">
      <div className="row between">
        <button
          className="row grow"
          onClick={() => toggle(!open)}
          aria-expanded={open}
        >
          <Sunrise />
          {b.date === day() ? "今日" : b.date.slice(5).replace("-", "/") + " "}
          {b.generatedBy === "model" ? " AI 晨报" : "动态速览"}
          <ChevronDown size={17} className={open ? "" : "-rotate-90"} />
        </button>
        <button
          aria-label="复制晨报"
          className="row subtle"
          onClick={() => copy(digest(b, items))}
        >
          <Copy size={15} />
          复制晨报
        </button>
      </div>
      {open && (
        <>
          <h2>{b.headline}</h2>
          <p>{b.overview}</p>
          {b.highlights.map((h, k) => (
            <div key={k} className="briefSection">
              <button
                className="row headline"
                onClick={() => locate(h.relatedItemIds[0])}
              >
                <span>{h.topic}</span>
                <span>{h.summary}</span>
                <ChevronRight size={15} />
              </button>
              {h.whyItMatters && <p className="why">{h.whyItMatters}</p>}
              {h.watchFor && (
                <p className="watch">
                  <b>关注</b>
                  {h.watchFor}
                </p>
              )}
              {h.relatedItemIds.length > 1 && (
                <div className="row briefLinks">
                  {items
                    .filter((i) => h.relatedItemIds.includes(i.id))
                    .map((i) => (
                      <button key={i.id} onClick={() => locate(i.id)}>
                        {i.creatorName} ↗
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}

type Actions = {
  item: Item;
  starred: boolean;
  read: boolean;
  star: () => void;
  mark: () => void;
  copy: CopyText;
  detail?: () => void;
};
function ActionsBar({
  item,
  starred,
  read,
  star,
  mark,
  copy,
  detail,
}: Actions) {
  return (
    <div className="row actions">
      {detail && (
        <button onClick={detail}>
          <BookOpen />
          {videoNotice(item) ? "查看简介" : "深度精读"}
        </button>
      )}
      <button
        className={starred ? "selected" : ""}
        onClick={star}
        aria-pressed={starred}
      >
        <Bookmark fill={starred ? "currentColor" : "none"} />
        {starred ? "已收藏" : "收藏"}
      </button>
      <button
        className={read ? "selected" : ""}
        onClick={mark}
        aria-pressed={read}
      >
        <CheckCheck />
        {read ? "已读" : "标为已读"}
      </button>
      <button
        title="复制 Markdown"
        aria-label="复制 Markdown"
        onClick={() => copy(note(item))}
      >
        <Copy />
        <span>复制</span>
      </button>
      {!item.id.startsWith("demo:") && (
        <SiteLink cls="external" href={item.url}>
          <ExternalLink />
          <span>原站</span>
        </SiteLink>
      )}
    </div>
  );
}
function Quality({ i }: { i: Item }) {
  const notice = videoNotice(i);
  return (
    <span
      title={notice || undefined}
      className={
        "row quality " +
        (i.sourceQuality === "shownotes_only" || i.generatedBy === "extract"
          ? "notes"
          : "")
      }
    >
      <AudioLines size={13} />
      {notice
        ? i.sourceIssue === "preview"
          ? "仅试看 · 简介"
          : "仅有简介"
        : i.generatedBy === "extract"
          ? "原文摘录"
          : i.sourceQualityLabel}
    </span>
  );
}
function Points({ item: i }: { item: Item }) {
  return (
    <>
      <p className="tldr">{i.summary.tldr}</p>
      {!videoNotice(i) && i.summary.keyTakeaways.length > 0 && (
        <ul>
          {i.summary.keyTakeaways.map((t, n) => (
            <li key={n}>{t}</li>
          ))}
        </ul>
      )}
    </>
  );
}
function Analysis({ item: i }: { item: Item }) {
  const s = i.summary;
  if (!s.analysis?.length) return null;
  return (
    <section className="longread">
      <h3>深度解读</h3>
      {s.analysis.map((a, n) => (
        <section className="reason" key={n}>
          <div className="row reasonHead">
            <b>{String(n + 1).padStart(2, "0")}</b>
            <h4>{a.topic}</h4>
            {a.seconds != null && a.timestamp && !i.id.startsWith("demo:") && (
              <SiteLink href={jump(i, a.seconds)}>{a.timestamp}</SiteLink>
            )}
          </div>
          <p>{a.evidence}</p>
          <p>{a.explanation}</p>
          {a.implication && (
            <p>
              <strong>影响</strong>
              {a.implication}
            </p>
          )}
          {a.caveat && (
            <p className="limits">
              <strong>适用范围</strong>
              {a.caveat}
            </p>
          )}
        </section>
      ))}
      {!!s.watchFor?.length && (
        <section className="follow">
          <h3>后续观察</h3>
          <ul>
            {s.watchFor.map((x, n) => (
              <li key={n}>{x}</li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
export function FeedCard(
  p: Actions & {
    tag: (t: string) => void;
    creator: () => void;
    highlight: boolean;
  },
) {
  const i = p.item;
  return (
    <article
      id={i.id}
      className={"panel story " + (p.highlight ? "highlight" : "")}
    >
      <div className="row byline">
        <button className="row" onClick={p.creator}>
          <Art url={i.creatorAvatar} p={i.platform} />
          <span>
            <strong>{i.creatorName}</strong>
            <small className={"row " + i.platform}>
              <PlatformIcon p={i.platform} />
              {platformName[i.platform]} · {clock(i.publishedAt)}
            </small>
          </span>
        </button>
        <Quality i={i} />
      </div>
      <button className="row storyTitle" onClick={p.detail}>
        <span className="cover">
          <Art url={i.cover} p={i.platform} />
          <small>{duration(i.durationSeconds)}</small>
        </span>
        <h2>{i.title}</h2>
      </button>
      <Points item={i} />
      {!videoNotice(i) && !!i.summary.analysis?.length && (
        <button className="argument" onClick={p.detail}>
          <span className="row">
            深入看 · {i.summary.analysis.length} 个主题
            <ChevronRight size={15} />
          </span>
          {i.summary.analysis[0].explanation}
        </button>
      )}
      <div className="row flex-wrap tags">
        {i.summary.tags.map((t) => (
          <button key={t} onClick={() => p.tag(t)}>
            # {t}
          </button>
        ))}
      </div>
      <ActionsBar {...p} />
    </article>
  );
}
export function DetailDrawer(
  p: Actions & { close: () => void; reader: string },
) {
  const i = p.item,
    s = i.summary;
  const notice = videoNotice(i);
  const link = notice && captionLink(p.reader, i.sourceId);
  return (
    <Dialog title={notice ? "视频简介" : "深度精读"} drawer close={p.close}>
      <div className="articleText">
        <div className="row byline">
          <Art p={i.platform} url={i.creatorAvatar} />
          <strong>{i.creatorName}</strong>
          <Quality i={i} />
        </div>
        <h1>{i.title}</h1>
        <small className="row">
          <Clock3 size={15} />
          {day(i.publishedAt)} · {duration(i.durationSeconds)} ·{" "}
          {platformName[i.platform]}
        </small>
        <Points item={i} />
        {notice ? (
          <section className="captionNotice">
            <strong>为什么只有简介？</strong>
            <p>{notice}</p>
            {link && (
              <details>
                <summary>用插件导出的字幕补全分析</summary>
                <p>
                  导出你有权使用的完整 SRT
                  字幕，点击下方链接，将字幕内容粘贴到预填文件名的编辑器并提交。同步后自动生成全文解读。
                </p>
                <p>
                  字幕会保存在私有仓库的提交历史中，并发送给已配置的总结模型。请先确认仓库为私有。
                </p>
                <SiteLink href={link}>在私有仓库补充字幕</SiteLink>
              </details>
            )}
          </section>
        ) : (
          <Analysis item={i} />
        )}
        {!notice && s.chapters.length > 0 && (
          <>
            <h3>章节速览</h3>
            {s.chapters.map((c) => (
              <div className="row chapter" key={c.seconds}>
                {i.id.startsWith("demo:") ? (
                  <span>{c.timestamp}</span>
                ) : (
                  <SiteLink href={jump(i, c.seconds)}>{c.timestamp}</SiteLink>
                )}
                <div>
                  <strong>{c.title}</strong>
                  <p>{c.summary}</p>
                </div>
              </div>
            ))}
          </>
        )}
        {!notice && s.quotes.length > 0 && (
          <>
            <h3>原文摘录</h3>
            {s.quotes.map((q) => (
              <blockquote key={q}>{q}</blockquote>
            ))}
          </>
        )}
        {!notice && s.insight && (
          <>
            <h3>延伸思考</h3>
            <p>{s.insight}</p>
          </>
        )}
        {i.rawShownotes && (
          <details>
            <summary>原始简介</summary>
            <p>{i.rawShownotes}</p>
          </details>
        )}
        {i.transcriptExcerpt && (
          <details>
            <summary>字幕或转写片段</summary>
            <p>{i.transcriptExcerpt}</p>
          </details>
        )}
        {i.id.startsWith("demo:") && (
          <p className="help">这是虚构的体验示例，实际卡片可打开原节目。</p>
        )}
        <ActionsBar {...p} detail={undefined} />
      </div>
    </Dialog>
  );
}
