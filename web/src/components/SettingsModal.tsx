import { useEffect, useState } from "react";
import { LockKeyhole, Monitor, Check, BookOpen } from "lucide-react";
import { Dialog, SiteLink } from "./Common";
import type { Binding } from "../types/feed";
import { guide } from "../utils/format";
import { local, canPick } from "../utils/githubSync";
import { ReaderError, retained } from "../utils/readerStore";

type Props = {
  startPairing: boolean;
  close: () => void;
  binding?: Binding;
  connect: (b?: Binding, persist?: boolean) => Promise<void>;
  manage: () => void;
  pick: () => Promise<void>;
  folder: boolean;
  disconnectFolder: () => void;
  reader: string;
  pairDevice: (code: string) => Promise<void>;
  unpair: () => Promise<void>;
};
export function SettingsModal({
  startPairing,
  binding,
  connect,
  close,
  manage,
  pick,
  folder,
  disconnectFolder,
  reader,
  pairDevice,
  unpair,
}: Props) {
  const [b, set] = useState<Binding>(
    binding || { repo: "", branch: "main", token: "" },
  );
  const [message, error] = useState("");
  const [working, wait] = useState(false);
  const [persist, retain] = useState(false);
  const [code, setCode] = useState("");
  const [durable, setDurable] = useState<boolean>();
  useEffect(() => {
    if (reader) void retained().then(setDurable);
  }, [reader]);
  if (reader)
    return (
      <Dialog title="私人阅读" close={close}>
        <h3 className="row">
          <LockKeyhole size={18} />
          已连接云端晨报
        </h3>
        <p className="help">
          当前设备可以阅读订阅和晨报。北京时间 01:15、08:45、20:45
          自动抓取，打开页面时获取最新结果。
        </p>
        <section className="retention" aria-live="polite">
          <strong>{durable ? "已启用持久存储" : "已记住此浏览器"}</strong>
          <p className="help">
            {durable === false ? "浏览器仍可能在空间不足时回收站点数据。" : ""}
            清除站点数据后，可用私人入口或配对码恢复订阅。
          </p>
          {durable === false && (
            <button
              className="subtle"
              disabled={working}
              onClick={async () => {
                wait(true);
                const granted = await retained(true);
                setDurable(granted);
                error(
                  granted
                    ? ""
                    : "浏览器这次没有启用持久存储，原有配对仍然有效。",
                );
                wait(false);
              }}
            >
              申请持久存储
            </button>
          )}
          {message && <p role="alert">{message}</p>}
        </section>
        <SiteLink
          cls="btn primary"
          href={
            "https://github.com/" +
            reader +
            "/edit/main/config/subscriptions.json"
          }
        >
          在私有仓库管理订阅
        </SiteLink>
        <p className="help">
          编辑需要登录
          GitHub。保存后会自动同步。收藏和已读状态保存在当前浏览器。
        </p>
        <SiteLink
          cls="subtle"
          href={
            "https://github.com/" +
            reader +
            "/actions/workflows/sync-and-deploy.yml"
          }
        >
          查看云端任务
        </SiteLink>
        <div className="end row">
          <button
            className="btn ghost"
            disabled={working}
            onClick={async () => {
              wait(true);
              try {
                await unpair();
              } catch {
                error("移除失败，请关闭其他阅读页面后重试。");
              } finally {
                wait(false);
              }
            }}
          >
            移除此设备的阅读权限
          </button>
        </div>
        <p className="help">
          断开会清除此浏览器保存的配对密钥和缓存。请妥善保管私人入口和二维码，持有者可重新配对。
        </p>
      </Dialog>
    );
  async function submit(next?: Binding) {
    wait(true);
    error("");
    try {
      await connect(next, persist);
      close();
    } catch (e) {
      error((e as Error).message);
      wait(false);
    }
  }
  if (folder)
    return (
      <Dialog title="本机信息流" close={close}>
        <p className="help">
          当前页面只读访问本机的 data/local
          文件夹。请在本机私人版管理订阅或触发抓取。
        </p>
        <button onClick={disconnectFolder} className="btn ghost">
          断开文件夹
        </button>
      </Dialog>
    );
  return (
    <Dialog title="设置" close={close}>
      {!local && !binding && (
        <details className="pairBox" open={startPairing || undefined}>
          <summary>配对私人阅读设备</summary>
          <p className="help">
            用系统相机扫描私人二维码即可连接，也可以粘贴配对码。请仅在自己的设备上操作。
          </p>
          <label className="field">
            阅读配对码
            <input
              type="password"
              autoComplete="off"
              placeholder="请输入配对码或粘贴配对链接"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button
            className="btn primary"
            disabled={!code || working}
            onClick={async () => {
              wait(true);
              try {
                await pairDevice(code);
              } catch (e) {
                error(
                  e instanceof ReaderError
                    ? e.message
                    : "配对失败，请检查配对码和网络。",
                );
              } finally {
                wait(false);
              }
            }}
          >
            连接并记住此设备
          </button>
        </details>
      )}
      {canPick && !binding && !local && (
        <div className="folderOption">
          <button
            className="btn ghost"
            onClick={() =>
              pick().catch((e) => {
                if (e.name !== "AbortError") error(e.message);
              })
            }
          >
            <Monitor />
            打开本机信息流
          </button>
          <p className="help">
            选择 data/local 文件夹。本页只读访问，关闭或刷新后断开，不上传文件。
          </p>
        </div>
      )}
      <div className="row between settingsTitle">
        <h3 className="row">
          {local ? <Monitor /> : <LockKeyhole />}
          {local ? "本机私人空间" : "GitHub 私有仓库"}
        </h3>
        <SiteLink href={guide} cls="subtle">
          <BookOpen size={15} />
          部署指南
        </SiteLink>
      </div>
      {local ? (
        <>
          <p className="help">
            订阅、卡片与转写保存在本机。生成摘要时会向配置的模型服务发送标题、简介和转写文本。
          </p>
          <button className="btn ghost" onClick={manage}>
            管理订阅与导出
          </button>
        </>
      ) : binding ? (
        <>
          <p className="help">
            已连接 {binding.repo} · {binding.branch}
            。断开后将恢复浏览器中的独立订阅列表。
          </p>
          <button className="btn ghost" onClick={() => submit()}>
            断开连接
          </button>
        </>
      ) : (
        <>
          <p className="help">
            使用模板创建自己的私有仓库后，在仓库的 Actions Secrets
            中配置模型密钥。连接后可以在这里管理订阅并触发同步。
          </p>
          <label className="field">
            仓库
            <input
              value={b.repo}
              placeholder="用户名/私有仓库名"
              onChange={(e) => set({ ...b, repo: e.target.value.trim() })}
            />
          </label>
          <label className="field">
            分支
            <input
              value={b.branch}
              onChange={(e) => set({ ...b, branch: e.target.value.trim() })}
            />
          </label>
          <label className="field">
            GitHub 细粒度访问令牌
            <input
              type="password"
              autoComplete="off"
              placeholder="仅授权选定仓库"
              value={b.token}
              onChange={(e) => set({ ...b, token: e.target.value.trim() })}
            />
          </label>
          <p className="help">
            授予 Contents 和 Actions 读写权限。令牌只发送给 GitHub
            API。请勿在这里填写模型密钥。
          </p>
          <label className="row remember">
            <input
              type="checkbox"
              checked={persist}
              onChange={(e) => retain(e.target.checked)}
            />
            在这台私人设备记住令牌（同域网页可读）
          </label>
          <p className="help">
            连接时只读取仓库。浏览器中的订阅可在管理页导出后另行导入。
          </p>
          <button
            className="btn primary w-full"
            disabled={working || !b.token || !b.repo}
            onClick={() => submit(b)}
          >
            <Check />
            {working ? "验证中…" : "连接私有仓库"}
          </button>
        </>
      )}
      {message && <p role="alert">{message}</p>}
      <div className="settingsTimes">
        <h3>每日更新时间</h3>
        <p className="help">
          北京时间 01:15、08:45 和 20:45，实际更新取决于任务调度和来源状态。
        </p>
      </div>
    </Dialog>
  );
}
