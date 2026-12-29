import {
  CalendarDays,
  CirclePlay,
  Plus,
  ArrowRight,
  Files,
  ChevronRight,
  BookOpen,
  LockKeyhole,
  Settings2,
} from "lucide-react";
import type { Modal, Subscription, Feed, Platform } from "../types/feed";
import { SiteLink, Art, PlatformIcon } from "./Common";
import { guide, platformName } from "../utils/format";
type Props = {
  add: (p?: Platform) => void;
  open: (m: Modal) => void;
  preview: (id?: string) => void;
  examples: Feed;
  subs: Subscription[];
  connected: boolean;
  busy: boolean;
  sync: () => void;
};
export function EmptyOnboarding({
  add,
  open,
  preview,
  examples,
  subs,
  connected,
  busy,
  sync,
}: Props) {
  const has = subs.length > 0;
  return (
    <main className="onboard page">
      <section className="hero">
        <div className="row greeting">
          <CalendarDays size={16} />
          {new Intl.DateTimeFormat("zh-CN", {
            month: "long",
            day: "numeric",
            weekday: "long",
            timeZone: "Asia/Shanghai",
          })
            .format(new Date())
            .replace("星期", " · 星期")}
        </div>
        <h1>
          {has
            ? busy
              ? "正在整理最新动态"
              : "订阅已就绪"
            : "从第一条订阅开始"}
          <em>。</em>
        </h1>
        <p>
          {has
            ? connected
              ? "同步后，你可以在这里查看最新内容和每日晨报。"
              : "已保存在此浏览器，连接 GitHub 私有仓库即可自动更新。"
            : "用于订阅播客类型视频并自动总结推送"}
        </p>
        <div className="row heroActions">
          {has ? (
            <button className="btn primary" onClick={sync} disabled={busy}>
              <Settings2 />
              {connected ? "立即同步" : "连接 GitHub"}
            </button>
          ) : (
            <button className="btn primary" onClick={() => add()}>
              <Plus />
              添加第一条订阅
            </button>
          )}
          <button className="btn ghost" onClick={() => preview()}>
            <CirclePlay />
            体验示例动态
          </button>
        </div>
      </section>
      <div className="introGrid">
        <section className="panel quick">
          <div className="row between">
            <h2>{has ? "我的订阅" : "快速添加"}</h2>
            {has ? (
              <button className="subtle" onClick={() => open("manage")}>
                管理订阅
              </button>
            ) : (
              <SiteLink cls="subtle" href={guide}>
                部署指南
              </SiteLink>
            )}
          </div>
          {has ? (
            subs.slice(0, 3).map((s) => (
              <button
                className="row source"
                key={s.id}
                onClick={() => open("manage")}
              >
                <span className={"brandIcon " + s.platform}>
                  <PlatformIcon p={s.platform} />
                </span>
                <span>
                  <strong>{s.name || s.id}</strong>
                  <small>
                    {platformName[s.platform]} ·{" "}
                    {s.enabled ? "等待更新" : "已暂停"}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))
          ) : (
            <>
              {(["xiaoyuzhou", "bilibili"] as const).map((p) => (
                <button key={p} className="row source" onClick={() => add(p)}>
                  <span className={"brandIcon " + p}>
                    <PlatformIcon p={p} />
                  </span>
                  <span>
                    <strong>
                      {p === "xiaoyuzhou" ? "小宇宙播客" : "哔哩哔哩"}
                    </strong>
                    <small>
                      {p === "xiaoyuzhou"
                        ? "粘贴播客主页或单集链接"
                        : "粘贴 UP 主空间、视频链接或 UID"}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              <button className="row source" onClick={() => open("batch")}>
                <span className="brandIcon file">
                  <Files />
                </span>
                <span>
                  <strong>批量导入</strong>
                  <small>支持多行链接、JSON 和 OPML 文件</small>
                </span>
                <ChevronRight />
              </button>
            </>
          )}
        </section>
        <section className="panel peek">
          <div className="row between">
            <h2 className="row">
              动态预览 <span className="chip">示例</span>
            </h2>
            <button className="row subtle" onClick={() => preview()}>
              查看全部 <ArrowRight size={15} />
            </button>
          </div>
          {examples.items.slice(0, 2).map((i) => (
            <button
              className="row sample"
              key={i.id}
              onClick={() => preview(i.id)}
            >
              <Art p={i.platform} url={i.cover} />
              <span>
                <small className={"row " + i.platform}>
                  <PlatformIcon p={i.platform} />
                  {i.creatorName} <b>·</b>{" "}
                  {i.durationSeconds > 0
                    ? Math.floor(i.durationSeconds / 60)
                    : 1}{" "}
                  分钟
                </small>
                <strong>{i.title}</strong>
                <span className="previewtext">{i.summary.tldr}</span>
              </span>
            </button>
          ))}
        </section>
      </div>
      <footer className="row between">
        {connected ? (
          <span className="row">
            <LockKeyhole size={14} />
            私人空间已连接
          </span>
        ) : (
          <button className="row subtle" onClick={() => open("pair")}>
            <LockKeyhole size={14} />
            已有私人订阅？恢复阅读
          </button>
        )}
        <SiteLink href={guide}>
          <BookOpen size={15} />3 分钟自部署指南
        </SiteLink>
      </footer>
    </main>
  );
}
