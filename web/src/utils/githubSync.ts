import type { Binding, Subscription, Feed, Health } from "../types/feed";
import { config, normalize } from "./importExport";
export const local =
  location.hostname === "127.0.0.1" && location.port === "17836";
const picker = window as Window & {
  showDirectoryPicker?: (opts: {
    mode: "read";
  }) => Promise<FileSystemDirectoryHandle>;
};
export const canPick = !!picker.showDirectoryPicker;
let folder: FileSystemDirectoryHandle | undefined;
export async function openFolder() {
  if (!picker.showDirectoryPicker) throw Error("请使用桌面版 Chrome 或 Edge。");
  const handle = await picker.showDirectoryPicker({ mode: "read" });
  folder = handle;
  try {
    return await getFeed();
  } catch {
    folder = undefined;
    throw Error(
      "请选择含 feed.json 和 sync-status.json 的 data/local 文件夹。",
    );
  }
}
export function dropFolder() {
  folder = undefined;
}

export async function request<T>(
  b: Binding,
  path: string,
  body?: unknown,
  method = "GET",
  raw = false,
): Promise<T> {
  if (
    !/^[a-zA-Z0-9-]+\/[\w.-]+$/.test(b.repo) ||
    !b.branch.trim() ||
    !b.token.trim()
  )
    throw Error("请填写仓库、分支和访问令牌。");
  const r = await fetch("https://api.github.com/repos/" + b.repo + path, {
    method,
    headers: {
      Accept: raw
        ? "application/vnd.github.raw+json"
        : "application/vnd.github+json",
      Authorization: "Bearer " + b.token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  if (!r.ok)
    throw Error(
      r.status === 404
        ? "找不到仓库、文件或工作流，请检查仓库权限。"
        : r.status === 409
          ? "订阅已在其他设备修改，请刷新后再试。"
          : "GitHub 请求失败（" + r.status + "），请检查令牌和授权。",
    );
  return r.status === 204 ? (undefined as T) : await r.json();
}
export async function verify(b: Binding) {
  const repo = await request<{
    private: boolean;
    full_name: string;
    default_branch: string;
  }>(b, "");
  if (!repo.private || repo.full_name.toLowerCase() !== b.repo.toLowerCase())
    throw Error("为保护订阅，请使用自己的 GitHub 私有仓库。");
  if (repo.default_branch !== b.branch)
    throw Error("请使用仓库的默认分支 " + repo.default_branch + "。");
  return repo;
}
export async function remoteConfig(b: Binding) {
  await verify(b);
  const d = await request<{ sha: string; content: string }>(
    b,
    "/contents/config/subscriptions.json?ref=" + encodeURIComponent(b.branch),
  );
  const value = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(d.content), (c) => c.charCodeAt(0)),
    ),
  );
  if (!Array.isArray(value.subscriptions)) throw Error("仓库配置格式有误。");
  const subscriptions: Subscription[] = value.subscriptions.map(normalize);
  if (subscriptions.some((x) => !x))
    throw Error("仓库存在无法识别的订阅，请先检查配置。");
  return { subscriptions, sha: d.sha };
}
export async function saveRemote(
  b: Binding,
  subs: Subscription[],
  sha: string,
) {
  await verify(b);
  if (!sha) throw Error("请先读取仓库配置。");
  const content = btoa(
    Array.from(new TextEncoder().encode(config(subs)), (n) =>
      String.fromCharCode(n),
    ).join(""),
  );
  const r = await request<{ content: { sha: string } }>(
    b,
    "/contents/config/subscriptions.json",
    { branch: b.branch, message: "chore: update subscriptions", content, sha },
    "PUT",
  );
  return r.content.sha;
}
export async function dispatch(b: Binding) {
  await verify(b);
  await request(
    b,
    "/actions/workflows/sync-and-deploy.yml/dispatches",
    { ref: b.branch },
    "POST",
  );
}
export async function session(subs?: Subscription[], sync = false) {
  const r = await fetch(
    "./local/" + (subs ? "subscriptions" : sync ? "sync" : "session"),
    {
      method: subs || sync ? "POST" : "GET",
      headers: { "X-SummerDay": "1", "Content-Type": "application/json" },
      body: subs ? config(subs) : undefined,
      cache: "no-store",
    },
  );
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "同步进行中，请稍后操作。"
        : "本机服务不可用，请重新启动。",
    );
  return r.json() as Promise<{ busy: boolean; subscriptions: Subscription[] }>;
}
export async function readFile<T>(file: string, b?: Binding) {
  if (folder && !b) {
    const dir = file.startsWith("archive/")
      ? await folder.getDirectoryHandle("archive")
      : folder;
    const handle = await dir.getFileHandle(file.split("/").at(-1)!);
    return JSON.parse(await (await handle.getFile()).text()) as T;
  }
  if (b)
    return request<T>(
      b,
      "/contents/data/generated/" +
        file +
        "?ref=" +
        encodeURIComponent(b.branch),
      undefined,
      "GET",
      true,
    );
  const res = await fetch("./data/" + file, { cache: "no-store" });
  if (!res.ok) throw Error("读取数据失败，请重试。");
  return res.json() as Promise<T>;
}
export async function getFeed(b?: Binding) {
  const [feed, status] = await Promise.all([
    readFile<Feed>("feed.json", b),
    readFile<Health>("sync-status.json", b),
  ]);
  if (feed.schemaVersion !== 1 || !Array.isArray(feed.items))
    throw Error("信息流版本不兼容。");
  return { feed, status };
}
