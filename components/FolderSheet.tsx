"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FoldersResponse, StatusResponse } from "@/lib/types";
import { apiFetch } from "@/lib/client";
import {
  IconChevronRight,
  IconClose,
  IconFolder,
  IconRefresh,
} from "./Icons";
import { useFocusTrap } from "./useFocusTrap";

interface Props {
  currentPath: string | null;
  status: StatusResponse | null;
  onSelect: (folder: { path: string; name: string } | null) => void;
  onClose: () => void;
  onRefreshed: () => void;
}

export default function FolderSheet({
  currentPath,
  status,
  onSelect,
  onClose,
  onRefreshed,
}: Props) {
  const [path, setPath] = useState<string | null>(currentPath);
  const [data, setData] = useState<FoldersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useFocusTrap(rootRef);

  const load = useCallback(async (target: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const query = target ? `?path=${encodeURIComponent(target)}` : "";
      const res = await apiFetch(`/api/folders${query}`, { cache: "no-store" });
      const json = (await res.json()) as FoldersResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || "读取文件夹失败");
      setData(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(path);
  }, [path, load]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  async function refresh() {
    setRefreshing(true);
    try {
      await apiFetch("/api/refresh", { method: "POST" });
      while (true) {
        const response = await apiFetch("/api/status", { cache: "no-store" });
        if (!response.ok) break;
        const state = (await response.json()) as StatusResponse;
        if (!state.scanning) break;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      onRefreshed();
      await load(path);
    } finally {
      setRefreshing(false);
    }
  }

  async function copyUrl() {
    if (!status?.urls[0]) return;
    try {
      await navigator.clipboard.writeText(status.urls[0]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
    } finally {
      window.location.replace("/login");
    }
  }

  const missing = status?.roots.filter((root) => root.missing) ?? [];
  const currentName = data?.path
    ? data.path.split("/").filter(Boolean).pop() || data.path
    : "全部照片";

  return (
    <div
      className="sheet"
      role="dialog"
      aria-modal="true"
      aria-label="文件夹"
      ref={rootRef}
    >
      <header className="sheethead">
        <button
          className="iconbtn"
          onClick={onClose}
          aria-label="关闭文件夹"
          ref={closeRef}
        >
          <IconClose size={22} />
        </button>
        <div className="sheettitle">文件夹</div>
        <button
          className="iconbtn"
          onClick={refresh}
          aria-label="重新扫描"
          disabled={refreshing}
        >
          <IconRefresh size={20} className={refreshing ? "spin" : undefined} />
        </button>
      </header>

      {data?.path && (
        <div className="sheetpath">
          <button className="pathstep" onClick={() => setPath(null)}>
            全部照片
          </button>
          {data.ancestors.map((ancestor) => (
            <span className="pathpart" key={ancestor.path}>
              <span className="pathslash">/</span>
              <button
                className="pathstep"
                onClick={() => setPath(ancestor.path)}
              >
                {ancestor.name}
              </button>
            </span>
          ))}
          <span className="pathpart">
            <span className="pathslash">/</span>
            <span className="pathhere">{currentName}</span>
          </span>
        </div>
      )}

      <div className="sheetlist">
        <button
          className="sheetrow sheetall"
          onClick={() => {
            onSelect(null);
            onClose();
          }}
        >
          <span className="folderlabel">全部照片</span>
          <span className="foldercount">{status?.total ?? 0}</span>
        </button>

        {data?.scanning && (
          <div className="sheetloading">
            正在建立索引 · {(data.scanFound ?? 0).toLocaleString()} 项已找到
          </div>
        )}
        {loading && data === null && (
          <div className="sheetloading">正在读取文件夹…</div>
        )}
        {error && <div className="sheeterror">{error}</div>}

        {data?.nodes.map((node) => (
          <button
            className="sheetrow"
            key={node.path}
            onClick={() => setPath(node.path)}
          >
            <span className="folderlabel">
              <IconFolder size={17} />
              {node.name}
            </span>
            <span className="foldercount">{node.count}</span>
            <IconChevronRight size={14} className="rowchev" />
          </button>
        ))}

        {data && data.nodes.length === 0 && !loading && (
          <div className="sheetempty">这里没有子文件夹</div>
        )}
      </div>

      <footer className="sheetfoot">
        {data?.path && (
          <>
            <button
              className="sheetuse"
              onClick={() => {
                onSelect({
                  path: data.path as string,
                  name: currentName,
                });
                onClose();
              }}
            >
              只看这个文件夹 · {data.total} 项
            </button>
            <div className="sheetnote">包含全部子文件夹</div>
          </>
        )}

        {missing.length > 0 && (
          <div className="sheetwarn">
            找不到：{missing.map((root) => root.path).join("、")}
            <span>用 GLIMPSE_ROOTS 指定照片所在的文件夹。</span>
          </div>
        )}

        {status?.urls[0] && (
          <div className="lanlabel">手机在同一 Wi-Fi 或热点下打开</div>
        )}
        {status?.urls[0] && (
          <button className="lanurl" onClick={copyUrl}>
            <span>{status.urls[0]}</span>
            <b>{copied ? "已复制" : "复制"}</b>
          </button>
        )}

        <button className="logout" onClick={logout}>
          退出登录
        </button>
      </footer>
    </div>
  );
}
