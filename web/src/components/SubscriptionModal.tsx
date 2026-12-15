import { useState, useMemo, useRef } from "react";
import {
  ArrowRight,
  Upload,
  Trash2,
  Download,
  Check,
  Pause,
  Play,
} from "lucide-react";
import { parseInput, opml, config } from "../utils/importExport";
import { download, platformName } from "../utils/format";
import type { Subscription, Platform } from "../types/feed";
import { Dialog, PlatformIcon } from "./Common";
type Props = {
  subs: Subscription[];
  start: "batch" | "add" | "manage";
  platform?: Platform;
  save: (rows: Subscription[]) => Promise<void>;
  close: () => void;
  target: string;
};
export function SubscriptionModal({
  subs,
  start,
  platform,
  save,
  close,
  target,
}: Props) {
  const [tab, setTab] = useState(start);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState(subs);
  const ref = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseInput(text), [text]);
  const incoming = parsed.rows.filter((s) => !rows.some((x) => x.id === s.id));
  const manage = tab === "manage";
  const placeholder =
    platform === "bilibili"
      ? "B 站空间、视频链接或 UID"
      : platform === "xiaoyuzhou"
        ? "小宇宙播客主页或单集链接"
        : "小宇宙、B 站链接或 UID";
  async function submit() {
    setPending(true);
    setMessage("");
    try {
      await save(manage ? rows : [...rows, ...incoming]);
      close();
    } catch (e) {
      setMessage((e as Error).message);
      setPending(false);
    }
  }
  return (
    <Dialog title="我的订阅" close={close}>
      <div className="tabs row">
        {(["add", "batch", "manage"] as const).map((k, i) => (
          <button
            className={tab === k ? "active" : ""}
            key={k}
            onClick={() => {
              setTab(k);
              setMessage("");
            }}
          >
            {["添加订阅", "批量导入", "管理 (" + rows.length + ")"][i]}
          </button>
        ))}
      </div>
      {manage ? (
        <>
          <div className="manageList">
            {!rows.length && (
              <p className="help">还没有订阅，可以先添加一位博主。</p>
            )}
            {rows.map((s) => (
              <div className="row compactSource" key={s.id}>
                <span className={"brandIcon " + s.platform}>
                  <PlatformIcon p={s.platform} />
                </span>
                <span className="grow min-w-0">
                  <strong className="block truncate">
                    {s.name || platformName[s.platform]}
                  </strong>
                  <small className="block truncate">
                    {s.enabled ? s.sourceId : "已暂停更新"}
                  </small>
                </span>
                <button
                  className="icon"
                  aria-label={s.enabled ? "暂停订阅" : "恢复订阅"}
                  title={s.enabled ? "暂停订阅" : "恢复订阅"}
                  onClick={() =>
                    setRows(
                      rows.map((x) =>
                        x.id === s.id ? { ...s, enabled: !s.enabled } : x,
                      ),
                    )
                  }
                >
                  {s.enabled ? <Pause /> : <Play />}
                </button>
                <button
                  className="icon"
                  aria-label="删除订阅"
                  title="删除订阅"
                  onClick={() => setRows(rows.filter((x) => x.id !== s.id))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
          {rows.length > 0 && (
            <div className="row exports">
              <button
                onClick={() => download("subscriptions.json", config(rows))}
              >
                <Download />
                导出 JSON
              </button>
              <button
                onClick={() => download("subscriptions.opml", opml(rows))}
              >
                <Download />
                导出 OPML
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {tab === "batch" ? (
            <>
              <input
                type="file"
                hidden
                ref={ref}
                accept=".json,.xml,.opml,.txt"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.size > 1e6) {
                      setMessage("文件大小不能超过 1 MB");
                      return;
                    }
                    setText(await file.text());
                    setMessage("");
                  }
                }}
              />
              <button className="drop row" onClick={() => ref.current?.click()}>
                <Upload />
                选择 JSON、OPML 或 TXT 文件
              </button>
              <textarea
                aria-label="批量链接"
                rows={4}
                placeholder="每行粘贴一个链接，或直接粘贴 JSON / OPML 内容"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </>
          ) : (
            <>
              <label className="field">
                博主或节目链接
                <input
                  autoFocus
                  placeholder={placeholder}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && incoming.length && !pending)
                      submit();
                  }}
                />
              </label>
              {!text && (
                <p className="help">
                  支持小宇宙节目、单集链接和 B 站空间、视频链接、短链或
                  UID。单集和视频将在同步时匹配到创作者。
                </p>
              )}
            </>
          )}
          <div className="manageList">
            {parsed.rows.slice(0, 50).map((s) => (
              <div className="row compactSource" key={s.id}>
                <span className={"brandIcon " + s.platform}>
                  <PlatformIcon p={s.platform} />
                </span>
                <span className="grow min-w-0">
                  <strong className="block truncate">
                    {s.name || platformName[s.platform]}
                  </strong>
                  <small className="block truncate">{s.sourceId}</small>
                </span>
                {incoming.includes(s) ? (
                  <Check size={18} />
                ) : (
                  <small>已添加</small>
                )}
              </div>
            ))}
          </div>
          {parsed.error && <p className="help">{parsed.error}</p>}
        </>
      )}
      <p className="help">
        {target}
        {manage &&
        subs.some((s) => s.enabled && !rows.find((x) => x.id === s.id)?.enabled)
          ? " · 保存后将移除已取消或暂停订阅的卡片。"
          : ""}
      </p>
      {message && <p role="alert">{message}</p>}
      <div className="row end">
        <button className="btn ghost" onClick={close}>
          取消
        </button>
        <button
          onClick={submit}
          disabled={
            pending ||
            (!manage && !incoming.length) ||
            (manage && JSON.stringify(rows) === JSON.stringify(subs))
          }
          className="btn primary"
        >
          {pending
            ? "保存中…"
            : manage
              ? "保存更改"
              : incoming.length > 1
                ? "添加 " + incoming.length + " 条订阅"
                : "确认添加"}
          <ArrowRight />
        </button>
      </div>
    </Dialog>
  );
}
