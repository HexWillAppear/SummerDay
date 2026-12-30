import {
  useState,
  useRef,
  useMemo,
  useEffect,
  useDeferredValue,
  useCallback,
} from "react";
import { useExposure } from "./utils/exposure";
import * as mobile from "./utils/mobile";
import { ReaderError } from "./utils/readerStore";
import Fuse from "fuse.js";
import {
  SlidersHorizontal,
  ArrowLeft,
  SearchX,
  X,
  RefreshCw,
  Archive,
} from "lucide-react";
import { TopNav } from "./components/TopNav";
import { EmptyOnboarding } from "./components/EmptyOnboarding";
import {
  CreatorStrip,
  DailyBriefingCard,
  DetailDrawer,
  FeedCard,
} from "./components/Stories";
import {
  LeftSidebar,
  RightSidebar,
  views,
  type View,
} from "./components/Sidebars";
import { Dialog } from "./components/Common";
import { SubscriptionModal } from "./components/SubscriptionModal";
import { SettingsModal } from "./components/SettingsModal";
import { demoData } from "./data/demoFixture";
import type {
  Feed,
  Health,
  Item,
  Modal,
  Platform,
  Subscription,
  Binding,
} from "./types/feed";
import {
  day,
  group,
  remember,
  readStorage,
  needsVideoCaptions,
} from "./utils/format";
import {
  local,
  session,
  dispatch,
  remoteConfig,
  saveRemote,
  getFeed,
  readFile,
  openFolder,
  dropFolder,
} from "./utils/githubSync";
import { normalize } from "./utils/importExport";

const empty: Feed = {
  schemaVersion: 1,
  generatedAt: null,
  items: [],
  creators: [],
  archiveMonths: [],
  dailyBriefings: [],
};
const init: Health = {
  events: [],
  failed: 0,
  generatedAt: null,
  updates: 0,
  notesOnly: 0,
  extractOnly: 0,
};
const demo = demoData();
export default function App() {
  const [live, setLive] = useState({ feed: empty, status: init });
  const [binding, bind] = useState<Binding | undefined>(() =>
    local ? undefined : readStorage("binding", undefined),
  );
  const [sha, version] = useState("");
  const [subs, subscribe] = useState<Subscription[]>(() =>
    local || binding ? [] : readStorage("subscriptions", []),
  );
  const [preview, setPreview] = useState(false);
  const [folder, setFolder] = useState(false);
  const [reader, setReader] = useState("");
  const [recovery, setRecovery] = useState("");
  const [unreadStart, snapshotRead] = useState<string[]>([]);
  const manualUnread = useRef(new Set<string>());
  const [dark, setDark] = useState(() => readStorage("dark", false));
  const [modal, open] = useState<Modal>(null);
  const [platform, setPlatform] = useState<Platform>();
  const [detail, show] = useState<Item>();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [flash, notice] = useState("");
  const [err, report] = useState("");
  const [q, query] = useState("");
  const [view, filter] = useState<View>("all");
  const [creator, choose] = useState("");
  const [tag, selectTag] = useState("");
  const [highlight, highlightId] = useState("");
  const [count, setCount] = useState(15);
  const search = useRef<HTMLInputElement>(null);
  const clock = useRef<number>(0);
  const toastTimer = useRef<number>(0);
  const { feed, status } = preview ? demo : live;
  const { items, creators } = feed;
  const connected = !!binding || local;
  const active =
    preview ||
    folder ||
    !!reader ||
    items.length > 0 ||
    feed.archiveMonths.length > 0;
  const [read, setRead] = useState<string[]>(() => readStorage("read", []));
  const [stars, setStars] = useState<string[]>(() => readStorage("stars", []));
  const brief = feed.dailyBriefings.find((b) => b.date <= day());
  const term = useDeferredValue(q.trim());
  const index = useMemo(
    () =>
      new Fuse(items, {
        keys: [
          "title",
          "creatorName",
          "summary.tldr",
          "summary.keyTakeaways",
          "summary.tags",
          "summary.insight",
          "summary.analysis.topic",
          "summary.analysis.evidence",
          "summary.analysis.explanation",
          "summary.analysis.implication",
          "summary.watchFor",
          "summary.chapters.title",
          "rawShownotes",
          "transcriptExcerpt",
        ],
        threshold: 0.3,
        ignoreLocation: true,
      }),
    [items],
  );
  const visible = useMemo(() => {
    const find = term
      ? new Set(index.search(term).map((r) => r.item.id))
      : null;
    return items.filter(
      (i) =>
        (!find || find.has(i.id)) &&
        (!creator || i.creatorId === creator) &&
        (!tag || i.summary.tags.includes(tag)) &&
        (view === "all" ||
          i.platform === view ||
          (view === "captions" && needsVideoCaptions(i)) ||
          (view === "saved" && stars.includes(i.id)) ||
          (view === "unread" && !unreadStart.includes(i.id))),
    );
  }, [term, view, creator, tag, unreadStart, stars, index, items]);
  const exposed = useCallback((ids: string[]) => {
    setRead((old) => {
      const added = ids.filter(
        (id) => !old.includes(id) && !manualUnread.current.has(id),
      );
      return added.length ? [...old, ...added] : old;
    });
  }, []);
  useExposure(
    visible
      .slice(0, count)
      .map((i) => i.id)
      .join("|"),
    !!(modal || detail || !ready),
    exposed,
  );
  useEffect(() => {
    remember("read", read);
  }, [read]);
  const named = subs.map((s) => {
    const match = live.feed.creators.find(
      (c) => c.subscriptionId === s.id || c.id === s.id,
    );
    return match ? { ...s, name: match.name || s.name } : s;
  });
  function toast(text: string) {
    clearTimeout(toastTimer.current);
    notice(text);
    toastTimer.current = window.setTimeout(() => notice(""), 3600);
  }
  function close() {
    open(null);
  }
  function reset(v: View = "all", id = "", t = "") {
    if (v === "unread") snapshotRead(read);
    filter(v);
    query("");
    selectTag(t);
    choose(id);
    setCount(15);
    highlightId("");
    close();
    show(undefined);
    window.scrollTo({ top: 0 });
  }
  function add(p?: Platform) {
    if (reader) {
      open("settings");
      return;
    }
    if (folder) {
      toast("文件只读，请在本机私人版管理订阅。");
      return;
    }
    setPlatform(p);
    open("add");
  }
  function pick(t: string) {
    reset("all", "", tag === t ? "" : t);
  }
  function creatorFilter(id: string) {
    reset("all", creator === id ? "" : id);
  }
  function toggle(id: string, star: boolean) {
    const prev = star ? stars : read;
    if (!star) {
      if (prev.includes(id)) manualUnread.current.add(id);
      else manualUnread.current.delete(id);
    }
    const next = prev.includes(id)
      ? prev.filter((k) => k !== id)
      : [...prev, id];
    if (star) setStars(next);
    else setRead(next);
    if (star) remember("stars", next);
  }
  function inspect(i: Item) {
    show(i);
  }
  function enter(id?: string) {
    reset();
    setPreview(true);
    const item = demo.feed.items.find((i) => i.id === id);
    if (item) inspect(item);
  }
  function exit() {
    reset();
    setPreview(false);
    if (folder) {
      dropFolder();
      setFolder(false);
      setLive({ feed: empty, status: init });
      subscribe(readStorage("subscriptions", []));
    }
  }
  async function pickFolder() {
    const data = await openFolder();
    reset();
    setPreview(false);
    setLive(data);
    setFolder(true);
    subscribe(data.feed.creators);
    report("");
  }
  function copy(v: string) {
    navigator.clipboard
      .writeText(v)
      .then(() => toast("已复制 Markdown"))
      .catch(() => toast("复制失败，请允许访问剪贴板"));
  }
  function locate(id: string) {
    reset();
    highlightId(id);
    setCount(Math.max(items.findIndex((i) => i.id === id) + 1, 15));
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .getElementById(id)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      ),
    );
    setTimeout(() => highlightId(""), 2600);
  }
  function action(item: Item) {
    return {
      item,
      starred: stars.includes(item.id),
      read: read.includes(item.id),
      star: () => toggle(item.id, true),
      mark: () => toggle(item.id, false),
      copy,
    };
  }
  function poll(b?: Binding) {
    setBusy(true);
    clearTimeout(clock.current);
    let attempt = 0;
    const start = live.feed.generatedAt;
    async function check() {
      attempt++;
      try {
        if (!b && local) {
          const res = await session();
          if (res.busy) throw Error();
          subscribe(res.subscriptions);
        }
        const data = await getFeed(b);
        if (b && data.feed.generatedAt === start) throw Error();
        setLive(data);
        report("");
        setBusy(false);
        toast(
          data.status.failed
            ? "部分来源同步失败，已保留旧卡片"
            : "同步完成，更新 " + data.status.updates + " 条",
        );
        return;
      } catch {
        if (attempt >= (b ? 45 : 240)) {
          setBusy(false);
          toast("暂未收到新的同步结果，请稍后刷新。");
          return;
        }
      }
      clock.current = window.setTimeout(check, b ? 12000 : 3500);
    }
    clock.current = window.setTimeout(check, b ? 12000 : 2500);
  }
  async function load(b?: Binding) {
    setRecovery("");
    try {
      if (b) {
        const cfg = await remoteConfig(b);
        version(cfg.sha);
        subscribe(cfg.subscriptions);
        try {
          setLive(await getFeed(b));
        } catch {
          setLive({ feed: empty, status: init });
          toast("尚未读取到私有动态，可点击立即同步");
        }
      } else {
        if (local) {
          const data = await session();
          subscribe(data.subscriptions);
          if (data.busy) poll();
        } else subscribe(readStorage("subscriptions", []));
        setLive(await getFeed());
      }
      report("");
    } catch (e) {
      report((e as Error).message);
      throw e;
    } finally {
      setReady(true);
    }
  }
  function applySnapshot(
    data: NonNullable<Awaited<ReturnType<typeof mobile.restore>>>,
  ) {
    setRecovery("");
    setReader(data.repository);
    setLive((current) =>
      reader === data.repository &&
      current.feed.generatedAt === data.feed.generatedAt
        ? current
        : { feed: data.feed, status: data.status },
    );
    subscribe(data.feed.creators);
    setReady(true);
    report("");
  }
  async function refreshReader(force = false) {
    if (document.hidden || busy) return;
    try {
      if (force) setBusy(true);
      const data = await mobile.refresh(force);
      if (data) {
        applySnapshot(data);
        if (force) toast("已读取云端最新版本");
      }
    } catch {
      report("云端更新暂不可用，正在显示上次保存的内容");
    } finally {
      if (force) setBusy(false);
    }
  }
  async function begin() {
    setReady(false);
    if (local || (binding && !mobile.hasPairRequest())) {
      await load(binding).catch(() => {});
      return;
    }
    try {
      const data = await mobile.restore();
      if (!data) {
        await load().catch(() => {});
        return;
      }
      bind(undefined);
      if (binding) remember("binding", null);
      applySnapshot(data);
      await refreshReader();
    } catch (error) {
      setReady(true);
      setRecovery(
        error instanceof ReaderError
          ? error.message
          : "暂时打不开私人晨报。请检查网络并重试，或重新打开私人入口。",
      );
    }
  }
  async function pairDevice(value: string) {
    const data = await mobile.pair(value);
    reset();
    setPreview(false);
    applySnapshot(data);
    toast("私人阅读已启用");
    await refreshReader();
  }
  async function unpair() {
    await mobile.unpair();
    setReader("");
    setLive({ feed: empty, status: init });
    reset();
    setPreview(false);
    await load().catch(() => {});
    toast("已断开此设备");
  }
  useEffect(() => {
    if (!reader || busy) return;
    const refresh = () => refreshReader();
    const timer = window.setInterval(refresh, 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reader, busy]);
  useEffect(() => {
    begin();
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
      if (e.key === "Escape" && document.activeElement === search.current) {
        query("");
        search.current?.blur();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("keydown", shortcut);
      clearTimeout(clock.current);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    remember("dark", dark);
  }, [dark]);
  useEffect(() => {
    if ((!local && !folder) || busy) return;
    const check = async () => {
      if (document.hidden) return;
      try {
        const h = await readFile<Health>("sync-status.json");
        if (h.generatedAt !== live.feed.generatedAt) {
          if (folder) {
            const data = await getFeed();
            setLive(data);
            subscribe(data.feed.creators);
          } else await load();
        }
      } catch {
        /* The next focus retries. */
      }
    };
    const id = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, [busy, live.feed.generatedAt, folder]);
  async function connect(b?: Binding, persist = false) {
    clearTimeout(clock.current);
    setBusy(false);
    await load(b);
    bind(b);
    remember("binding", persist && b ? b : null);
    exit();
    toast(b ? "已连接私有仓库" : "已断开连接");
  }
  async function save(rows: Subscription[]) {
    if (reader) throw Error("请在私人仓库管理订阅。");
    if (folder) throw Error("文件夹为只读模式。");
    if (rows.length > 500) throw Error("最多可添加 500 个订阅。");
    if (local) {
      await session(rows);
      poll();
    } else if (binding) {
      version(await saveRemote(binding, rows, sha));
      poll(binding);
    } else remember("subscriptions", rows);
    subscribe(rows);
    exit();
    toast(connected ? "已保存订阅，正在更新动态" : "已保存到此浏览器");
  }
  async function sync() {
    if (reader) {
      await refreshReader(true);
      return;
    }
    if (folder) {
      try {
        const data = await getFeed();
        setLive(data);
        subscribe(data.feed.creators);
        toast("已重新读取本机文件");
      } catch {
        toast("文件读取失败，请重新选择文件夹。");
      }
      return;
    }
    if (preview) {
      toast("示例为虚构内容。退出预览后可以同步。");
      return;
    }
    if (!connected) {
      open("settings");
      return;
    }
    if (!subs.length) {
      add();
      return;
    }
    try {
      setBusy(true);
      if (local) await session(undefined, true);
      else await dispatch(binding!);
      poll(binding);
      toast("已发起同步，请稍候");
    } catch (e) {
      setBusy(false);
      toast((e as Error).message);
    }
  }
  const older = feed.archiveMonths[0];
  async function archive() {
    if (!/^\d{4}-\d{2}$/.test(older) || busy) return;
    try {
      setBusy(true);
      const data = reader
        ? await mobile.historyMonth(older)
        : await readFile<{ items: Item[] }>(
            "archive/" + older + ".json",
            binding,
          );
      setLive({
        ...live,
        feed: {
          ...feed,
          items: [...items, ...data.items],
          archiveMonths: feed.archiveMonths.slice(1),
        },
      });
      toast("已加载 " + older + " 的内容");
      close();
    } catch {
      toast("归档读取失败");
    } finally {
      setBusy(false);
    }
  }
  const left = (
    <LeftSidebar
      items={items}
      creators={creators}
      read={read}
      stars={stars}
      selected={creator}
      view={view}
      choose={creatorFilter}
      filter={reset}
      manage={() => (folder || reader ? open("settings") : open("manage"))}
      add={() => add()}
      last={feed.generatedAt}
    />
  );
  const right = (
    <RightSidebar
      items={items}
      read={read}
      tag={tag}
      pick={pick}
      subs={named}
      health={status}
      brief={brief}
      older={older}
      load={archive}
      demo={preview}
      busy={busy}
    />
  );
  const filtered = !!(term || creator || tag || view !== "all");
  return (
    <>
      <TopNav
        search={search}
        q={q}
        setQuery={(v) => {
          if (!active && v && !folder) setPreview(true);
          query(v);
          setCount(15);
        }}
        settings={() => open("settings")}
        add={() => add()}
        home={exit}
        sync={sync}
        dark={dark}
        theme={() => setDark(!dark)}
        busy={busy}
        paired={!!reader}
        showMenu={active}
        menu={() => open("filters")}
      />
      {folder && (
        <div className="demoBar row justify-center">
          本机文件 · 只读 · 每分钟检查更新<button onClick={exit}>断开</button>
        </div>
      )}
      {preview && (
        <div className="demoBar row justify-center">
          正在浏览示例动态 · 内容为虚构示例
          <button className="row" onClick={exit}>
            <ArrowLeft size={14} />
            退出预览
          </button>
        </div>
      )}
      {err && (
        <button
          className="errorLine"
          onClick={() => (reader ? refreshReader(true) : begin())}
        >
          {err} · 重试
        </button>
      )}
      {!ready ? (
        <div className="loading">
          <RefreshCw className="animate-spin" />
          读取订阅中
        </div>
      ) : recovery && !active ? (
        <main className="onboard page">
          <section className="panel recovery" role="alert">
            <h1>恢复私人阅读</h1>
            <p>{recovery}</p>
            <div className="row flex-wrap">
              <button className="btn primary" onClick={begin}>
                重新读取
              </button>
              <button className="btn ghost" onClick={() => open("pair")}>
                输入配对码
              </button>
              <button className="subtle" onClick={() => load().catch(() => {})}>
                查看公开首页
              </button>
            </div>
          </section>
        </main>
      ) : !active ? (
        <EmptyOnboarding
          examples={demo.feed}
          preview={enter}
          add={add}
          open={open}
          subs={named}
          connected={connected}
          busy={busy}
          sync={sync}
        />
      ) : (
        <main className="page columns">
          <aside>{left}</aside>
          <section className="stream">
            <CreatorStrip
              creators={creators}
              selected={creator}
              choose={creatorFilter}
            />
            <div className="row mobile mobileFilters">
              {(["all", "xiaoyuzhou", "bilibili", "saved"] as View[]).map(
                (v) => (
                  <button
                    key={v}
                    className={v === view ? "active" : ""}
                    onClick={() => reset(v)}
                  >
                    {views[v]}
                  </button>
                ),
              )}
              <button aria-label="更多工具" onClick={() => open("tools")}>
                <SlidersHorizontal size={17} />
              </button>
            </div>
            {!filtered && brief && (
              <DailyBriefingCard
                brief={brief}
                items={items}
                copy={copy}
                locate={locate}
              />
            )}
            {filtered && (
              <div className="row between filterLine">
                <strong className="truncate">
                  {term
                    ? "“" + term + "”"
                    : tag
                      ? "# " + tag
                      : creator
                        ? creators.find((c) => c.id === creator)?.name
                        : views[view]}{" "}
                  · {visible.length} 条
                </strong>
                <button className="row subtle" onClick={() => reset()}>
                  清除筛选
                  <X size={15} />
                </button>
              </div>
            )}
            {visible.slice(0, count).map((i, n) => (
              <div key={i.id}>
                {(!n ||
                  day(i.publishedAt) !== day(visible[n - 1].publishedAt)) && (
                  <div className="row dayLine">
                    <span>{group(i.publishedAt)}</span>
                    <small>
                      {day(i.publishedAt).slice(5).replace("-", " / ")}
                    </small>
                  </div>
                )}
                <FeedCard
                  {...action(i)}
                  detail={() => inspect(i)}
                  tag={pick}
                  creator={() => creatorFilter(i.creatorId)}
                  highlight={i.id === highlight}
                />
              </div>
            ))}
            {!visible.length && (
              <div className="panel nothing">
                <SearchX size={32} />
                <h3>
                  {view === "saved" && !term
                    ? "暂时没有收藏"
                    : view === "captions" && !term
                      ? "没有待补字幕的视频"
                      : "没有匹配的动态"}
                </h3>
                <button className="btn ghost" onClick={() => reset()}>
                  查看全部动态
                </button>
              </div>
            )}
            {visible.length > count ? (
              <button
                className="btn ghost more"
                onClick={() => setCount(count + 15)}
              >
                加载更多
              </button>
            ) : older ? (
              <button
                className="btn ghost more"
                disabled={busy}
                onClick={archive}
              >
                <Archive />
                加载 {older} 归档
              </button>
            ) : (
              <p className="bottomNote">已显示全部动态</p>
            )}
          </section>
          <aside>{right}</aside>
        </main>
      )}
      {(modal === "settings" || modal === "pair") && (
        <SettingsModal
          startPairing={modal === "pair"}
          close={close}
          connect={connect}
          binding={binding}
          manage={() => open("manage")}
          pick={pickFolder}
          folder={folder}
          disconnectFolder={exit}
          reader={reader}
          pairDevice={pairDevice}
          unpair={unpair}
        />
      )}
      {(modal === "add" || modal === "manage" || modal === "batch") && (
        <SubscriptionModal
          start={modal}
          close={close}
          platform={platform}
          subs={named.map((s) => normalize(s)!).filter(Boolean)}
          save={save}
          target={
            local
              ? "保存到本机并同步"
              : binding
                ? "保存到 " + binding.repo + " 并同步"
                : "仅保存到此浏览器，连接私有仓库后可自动更新。"
          }
        />
      )}
      {(modal === "filters" || modal === "tools") && (
        <Dialog
          title={modal === "filters" ? "筛选动态" : "阅读工具"}
          drawer
          close={close}
        >
          {modal === "filters" ? left : right}
        </Dialog>
      )}
      {detail && (
        <DetailDrawer
          {...action(detail)}
          reader={reader}
          close={() => show(undefined)}
        />
      )}
      {flash && (
        <div role="status" className="toast">
          {flash}
        </div>
      )}
    </>
  );
}
