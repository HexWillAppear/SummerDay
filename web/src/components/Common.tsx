import { useRef, useEffect, type ReactNode } from "react";
import { ArrowUpRight, X, Radio, TvMinimalPlay } from "lucide-react";
import type { Platform } from "../types/feed";
import { safe } from "../utils/format";

export function Dialog({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={drawer ? "drawer" : ""}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <header className="row between">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function SiteLink({
  href,
  children,
  cls = "",
}: {
  href: string;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <a
      className={"row " + cls}
      href={safe(href)}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
    >
      {children}
      <ArrowUpRight size={15} />
    </a>
  );
}
export function PlatformIcon({ p }: { p: Platform }) {
  return p === "xiaoyuzhou" ? (
    <svg className="xyzLogo" aria-hidden="true" viewBox="0 0 44 44">
      <g
        transform="rotate(-34,22,22)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.9"
      >
        <circle cx="22" cy="22" r="12" />
        <ellipse cx="22" cy="22" rx="20" ry="5" />
        <circle stroke="none" fill="currentColor" cx="31" cy="10" r="2.4" />
      </g>
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 44 44">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <rect x="6" y="12" width="32" height="24" rx="6" />
        <path d="M13 6l6 6m12-6-6 6M16 21v6m12-6v6" />
      </g>
    </svg>
  );
}
export function Art({
  url,
  p,
  cls = "",
}: {
  url?: string;
  p: Platform;
  cls?: string;
}) {
  return (
    <span className={"art " + p + " " + cls}>
      {p === "bilibili" ? <TvMinimalPlay /> : <Radio />}
      {safe(url) && (
        <img
          loading="lazy"
          referrerPolicy="no-referrer"
          src={safe(url)}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
    </span>
  );
}
