import {
  Settings,
  Moon,
  Sun,
  Search,
  Plus,
  RefreshCw,
  Menu,
  X,
} from "lucide-react";
import type { RefObject } from "react";
type Props = {
  search: RefObject<HTMLInputElement | null>;
  q: string;
  setQuery: (q: string) => void;
  add: () => void;
  sync: () => void;
  settings: () => void;
  home: () => void;
  theme: () => void;
  dark: boolean;
  busy: boolean;
  menu: () => void;
  showMenu: boolean;
  paired: boolean;
};
export function TopNav(p: Props) {
  return (
    <nav>
      <div className="page row navInner">
        {p.showMenu && (
          <button
            className="icon mobile"
            aria-label="打开筛选"
            onClick={p.menu}
          >
            <Menu />
          </button>
        )}
        <button
          className="row logo"
          onClick={p.home}
          aria-label="SummerDay 首页"
        >
          <img src="./sun.svg" alt="" />
          SummerDay
        </button>
        <label className="row search">
          <Search size={18} />
          <input
            ref={p.search}
            aria-label="搜索动态"
            placeholder="搜索动态、博主或话题"
            value={p.q}
            onChange={(e) => p.setQuery(e.target.value)}
          />
          {p.q ? (
            <button aria-label="清除搜索" onClick={() => p.setQuery("")}>
              <X size={16} />
            </button>
          ) : (
            <kbd>{navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} K</kbd>
          )}
        </label>
        <div className="row navActions">
          <button className="btn primary" onClick={p.add}>
            <Plus />
            {p.paired ? "管理订阅" : "添加订阅"}
          </button>
          <button
            className="icon"
            aria-label={p.paired ? "刷新云端动态" : "立即同步"}
            title={p.paired ? "刷新云端动态" : "立即同步"}
            onClick={p.sync}
            disabled={p.busy}
          >
            <RefreshCw className={p.busy ? "animate-spin" : ""} />
          </button>
          <i />
          <button
            className="icon"
            aria-label={p.dark ? "浅色模式" : "深色模式"}
            title="切换主题"
            onClick={p.theme}
          >
            {p.dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="icon"
            title="设置"
            aria-label="设置"
            onClick={p.settings}
          >
            <Settings />
          </button>
        </div>
      </div>
    </nav>
  );
}
