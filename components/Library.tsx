"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LibraryResponse, MediaItem, StatusResponse } from "@/lib/types";
import {
  basenameOf,
  dayLabel,
  extLabel,
  folderOf,
  formatBytes,
  thumbUrl,
  timeOf,
} from "@/lib/format";
import { apiFetch } from "@/lib/client";
import FolderSheet from "./FolderSheet";
import PlateViewer from "./PlateViewer";
import {
  IconClose,
  IconPlay,
  IconRefresh,
  IconSearch,
  IconTrash,
} from "./Icons";
import { IconChevronRight } from "./Icons";

const PAGE = 120;
const KILL_MS = 380;
const GROUP_KEY = "glimpse:group";

type GroupBy = "date" | "folder";

type ToastState =
  | {
      kind: "trashed";
      message: string;
      undo: { trashedPath: string; originalPath: string } | null;
    }
  | { kind: "error" | "restored"; message: string; undo: null };

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function useLongPress(onLongPress: () => void, ms = 430) {
  const timer = useRef<number | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const suppress = useRef(false);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    origin.current = null;
  }, []);

  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      suppress.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        suppress.current = true;
        window.setTimeout(() => {
          suppress.current = false;
        }, 800);
        onLongPress();
      }, ms);
    },
    [onLongPress, ms],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (!origin.current) return;
      const distance = Math.hypot(
        event.clientX - origin.current.x,
        event.clientY - origin.current.y,
      );
      if (distance > 10) clear();
    },
    [clear],
  );

  const onClickCapture = useCallback((event: React.MouseEvent) => {
    if (suppress.current) {
      event.preventDefault();
      event.stopPropagation();
      suppress.current = false;
    }
  }, []);

  const onContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClickCapture,
    onContextMenu,
  };
}

interface FrameProps {
  item: MediaItem;
  ordinal: number;
  lead?: boolean;
  eager?: boolean;
  killing: boolean;
  onOpen: (item: MediaItem) => void;
  onKill: (item: MediaItem) => void;
}

function Frame({
  item,
  ordinal,
  lead,
  eager,
  killing,
  onOpen,
  onKill,
}: FrameProps) {
  const press = useLongPress(() => onKill(item));
  const padded = String(ordinal).padStart(4, "0");

  return (
    <div
      className={`${lead ? "lead" : "tile"}${killing ? " killing" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`${item.name}，${item.date} ${timeOf(item.ts)}${item.kind === "video" ? "，视频" : ""}`}
      onClick={() => onOpen(item)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(item);
        }
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          onKill(item);
        }
      }}
      {...press}
    >
      <img
        className="frameimg"
        src={thumbUrl(item, lead ? 1200 : 480, lead ? 900 : 480)}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
      />
      <span className="ord">{padded}</span>
      {item.kind === "video" && !lead && (
        <span className="videotag">
          <IconPlay size={10} /> VIDEO
        </span>
      )}
      {lead && (
        <span className="leadcap">
          <b>{item.name}</b>
          <span>
            {item.kind === "video" && <IconPlay size={9} />}
            {item.kind === "video" ? "VIDEO · " : ""}
            {timeOf(item.ts)} · {extLabel(item.ext)}
          </span>
        </span>
      )}
      <button
        className="tilekill"
        aria-label={`删除 ${item.name}`}
        onClick={(event) => {
          event.stopPropagation();
          onKill(item);
        }}
      >
        <IconTrash size={15} />
      </button>
      <span className="killstamp" aria-hidden="true">
        KILL
      </span>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="day skeleton">
      <div className="dayhead">
        <span className="sk sk-date" />
        <span className="sk sk-meta" />
      </div>
      <div className="sklead" />
      <div className="skrail" />
      <div className="grid">
        {Array.from({ length: 9 }).map((_, index) => (
          <div className="sktile" key={index} />
        ))}
      </div>
    </div>
  );
}

export default function Library() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [folder, setFolder] = useState<{ path: string; name: string } | null>(
    null,
  );
  const [groupBy, setGroupBy] = useState<GroupBy>("date");
  const [booting, setBooting] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [viewer, setViewer] = useState<{ index: number } | null>(null);
  const [killing, setKilling] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanFound, setScanFound] = useState(0);
  const [scanIndexed, setScanIndexed] = useState(0);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const moreRef = useRef(false);
  const killingRef = useRef(false);
  const stateRef = useRef<{
    query: string;
    folderPath: string | null;
    groupBy: GroupBy;
  }>({
    query: "",
    folderPath: null,
    groupBy: "date",
  });

  const fetchPage = useCallback(
    async (offset: number, mode: "reset" | "more") => {
      if (mode === "more" && moreRef.current) return;
      const id = ++seqRef.current;
      if (mode === "more") moreRef.current = true;
      if (mode === "reset") {
        setLoading(true);
        setError(null);
        setItems([]);
        setTotal(0);
        setHasMore(false);
      } else {
        setLoadingMore(true);
      }

      let scanResponse = false;

      try {
        const {
          query: activeQuery,
          folderPath,
          groupBy: activeGroupBy,
        } = stateRef.current;
        const params = new URLSearchParams({
          offset: String(offset),
          limit: String(PAGE),
        });
        if (activeQuery) params.set("q", activeQuery);
        if (folderPath) params.set("path", folderPath);
        if (activeGroupBy === "folder") params.set("group", "folder");
        const response = await apiFetch(`/api/library?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await response.json()) as LibraryResponse & {
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "读取照片失败");
        if (id !== seqRef.current) return;

        if (data.scanning) {
          scanResponse = true;
          setScanning(true);
          setScanFound(data.scanFound ?? 0);
          setScanIndexed(data.scanIndexed ?? 0);
          setItems([]);
          setTotal(0);
          setHasMore(false);
          return;
        }

        setScanning(false);
        setItems((previous) =>
          mode === "reset" ? data.items : [...previous, ...data.items],
        );
        setTotal(data.total);
        setHasMore(data.hasMore);
      } catch (err) {
        if (id !== seqRef.current) return;
        setError((err as Error).message);
      } finally {
        if (mode === "more") moreRef.current = false;
        if (id === seqRef.current) {
          if (!scanResponse) setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  const loadStatus = useCallback(async () => {
    try {
      const response = await apiFetch("/api/status", { cache: "no-store" });
      if (response.ok) setStatus((await response.json()) as StatusResponse);
    } catch {
      // the folder sheet will show the error state
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const folderParam = params.get("folder");
    if (folderParam) {
      setFolder({ path: folderParam, name: basenameOf(folderParam) });
    }
    if (params.get("folders") === "1") {
      setSheetOpen(true);
    }
    try {
      if (window.localStorage.getItem(GROUP_KEY) === "folder") {
        setGroupBy("folder");
      }
    } catch {
      // localStorage can be unavailable in private contexts
    }
    setBooting(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    // Wait for the URL/localStorage boot read so the first request already
    // carries the persisted grouping mode.
    if (booting) return;
    stateRef.current = { query, folderPath: folder?.path ?? null, groupBy };
    void fetchPage(0, "reset");
  }, [booting, query, folder, groupBy, fetchPage]);

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;

    const tick = async () => {
      const {
        query: activeQuery,
        folderPath,
        groupBy: activeGroupBy,
      } = stateRef.current;
      const params = new URLSearchParams({
        offset: "0",
        limit: String(PAGE),
      });
      if (activeQuery) params.set("q", activeQuery);
      if (folderPath) params.set("path", folderPath);
      if (activeGroupBy === "folder") params.set("group", "folder");

      try {
        const response = await apiFetch(`/api/library?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await response.json()) as LibraryResponse & {
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok) {
          setScanning(false);
          setLoading(false);
          setError(data.error || "建立索引失败");
          return;
        }
        if (data.scanning) {
          setScanFound(data.scanFound ?? 0);
          setScanIndexed(data.scanIndexed ?? 0);
          return;
        }
        setScanning(false);
        setItems(data.items);
        setTotal(data.total);
        setHasMore(data.hasMore);
        setLoading(false);
        setError(null);
        void loadStatus();
      } catch {
        // keep polling while the index is still being built
      }
    };

    const id = window.setInterval(() => void tick(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [scanning, loadStatus]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchPage(items.length, "more");
        }
      },
      { rootMargin: "800px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, items.length, fetchPage]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast(null),
      toast.undo ? 8000 : 4200,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);

  const sections = useMemo(() => {
    const grouped: Array<{
      key: string;
      label: string;
      groupPath: string | null;
      date: string | null;
      list: Array<{ item: MediaItem; ord: number }>;
    }> = [];
    let current: (typeof grouped)[number] | null = null;
    items.forEach((item, index) => {
      const ord = index + 1;
      const group = groupBy === "folder" ? item.group : undefined;
      const key = groupBy === "folder" ? (group?.key ?? item.root) : item.date;
      if (!current || current.key !== key) {
        current = {
          key,
          label: groupBy === "folder" ? (group?.name ?? "本目录") : item.date,
          groupPath: groupBy === "folder" ? (group?.path ?? null) : null,
          date: groupBy === "date" ? item.date : null,
          list: [],
        };
        grouped.push(current);
      }
      current.list.push({ item, ord });
    });
    return grouped;
  }, [items, groupBy]);

  const rootName = useMemo(() => {
    if (!folder) {
      if (status?.roots.length === 1) return basenameOf(status.roots[0].path);
      return "本机";
    }
    const root = status?.roots.find(
      (entry) =>
        folder.path === entry.path ||
        folder.path.startsWith(entry.path + "/"),
    );
    return root ? root.name : "本机";
  }, [folder, status]);

  const open = useCallback(
    (item: MediaItem) => {
      const index = items.findIndex((entry) => entry.path === item.path);
      if (index >= 0) setViewer({ index });
    },
    [items],
  );

  const kill = useCallback(
    async (item: MediaItem, options?: { instant?: boolean }) => {
      if (killingRef.current) return false;
      killingRef.current = true;
      setKilling(item.path);
      if (!options?.instant) await delay(KILL_MS);
      try {
        const response = await apiFetch("/api/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ path: item.path }),
        });
        const data = (await response.json()) as {
          trashedPath?: string | null;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "删除失败");
        setItems((previous) =>
          previous.filter((entry) => entry.path !== item.path),
        );
        setTotal((value) => Math.max(0, value - 1));
        setToast({
          kind: "trashed",
          message: "已移入废纸篓",
          undo: data.trashedPath
            ? { trashedPath: data.trashedPath, originalPath: item.path }
            : null,
        });
        setStatus((value) =>
          value
            ? {
                ...value,
                total: Math.max(0, value.total - 1),
                size: Math.max(0, value.size - item.size),
              }
            : value,
        );
        return true;
      } catch (err) {
        setToast({
          kind: "error",
          message: (err as Error).message,
          undo: null,
        });
        return false;
      } finally {
        killingRef.current = false;
        setKilling(null);
      }
    },
    [],
  );

  const undo = useCallback(
    async (current: ToastState) => {
      if (!current.undo) return;
      try {
        const response = await apiFetch("/api/restore", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            trashedPath: current.undo.trashedPath,
            originalPath: current.undo.originalPath,
          }),
        });
        if (!response.ok) {
          const data = (await response.json()) as { error?: string };
          throw new Error(data.error || "撤销失败");
        }
        setToast({ kind: "restored", message: "已恢复", undo: null });
        await fetchPage(0, "reset");
        void loadStatus();
      } catch (err) {
        setToast({
          kind: "error",
          message: (err as Error).message,
          undo: null,
        });
      }
    },
    [fetchPage, loadStatus],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await apiFetch("/api/refresh", { method: "POST" });
      if (!response.ok) throw new Error("无法开始重新扫描");
      while (true) {
        const statusResponse = await apiFetch("/api/status", {
          cache: "no-store",
        });
        if (!statusResponse.ok) throw new Error("无法读取扫描状态");
        const state = (await statusResponse.json()) as StatusResponse;
        setScanFound(state.scanFound ?? 0);
        setScanIndexed(state.scanIndexed ?? 0);
        if (!state.scanning) break;
        await delay(1200);
      }
      await fetchPage(0, "reset");
      await loadStatus();
    } catch (err) {
      setToast({
        kind: "error",
        message: (err as Error).message,
        undo: null,
      });
    } finally {
      setRefreshing(false);
    }
  }, [fetchPage, loadStatus]);

  const closeViewer = useCallback(() => setViewer(null), []);

  const loadMore = useCallback(() => {
    void fetchPage(items.length, "more");
  }, [fetchPage, items.length]);

  const toggleGroupBy = useCallback(() => {
    const next: GroupBy = groupBy === "date" ? "folder" : "date";
    seqRef.current += 1;
    setGroupBy(next);
    setLoading(true);
    setError(null);
    setItems([]);
    setTotal(0);
    setHasMore(false);
    try {
      window.localStorage.setItem(GROUP_KEY, next);
    } catch {
      // ignore storage failures
    }
    window.scrollTo({ top: 0 });
  }, [groupBy]);

  const enterGroup = useCallback((path: string | null, name: string) => {
    if (!path) return;
    setFolder({ path, name });
    window.scrollTo({ top: 0 });
  }, []);

  const rootMissing = status?.roots.filter((root) => root.missing) ?? [];

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand">
          <button
            className="wordmark"
            onClick={() => {
              setFolder(null);
              setQueryInput("");
              setQuery("");
              window.scrollTo({ top: 0 });
            }}
          >
            GLIMPSE
          </button>
        </h1>

        <button
          className="folderline"
          onClick={() => setSheetOpen(true)}
          aria-label="切换文件夹"
        >
          <span className="station" />
          {folder && folder.name !== rootName ? (
            <>
              <span className="crumb root">{rootName}</span>
              <span className="wire" />
              <span className="crumb current">{folder.name}</span>
            </>
          ) : (
            <span className="crumb current">{folder?.name ?? "全部照片"}</span>
          )}
          <IconChevronRight size={12} />
        </button>

        <button
          className="groupbtn"
          data-active={groupBy === "folder"}
          onClick={toggleGroupBy}
          aria-label={`当前按${groupBy === "date" ? "日期" : "文件夹"}分组，点击改为按${groupBy === "date" ? "文件夹" : "日期"}分组`}
          title={`当前按${groupBy === "date" ? "日期" : "文件夹"}分组，点击切换`}
        >
          {groupBy === "date" ? "日期" : "文件夹"}
        </button>

        <button
          className="iconbtn"
          onClick={() => setSearchOpen((value) => !value)}
          aria-label="搜索"
          aria-expanded={searchOpen}
        >
          <IconSearch size={20} />
        </button>
      </header>

      {searchOpen && (
        <div className="searchrow">
          <IconSearch size={16} />
          <input
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="搜索文件名、日期或文件夹"
            autoFocus
            inputMode="search"
            enterKeyHint="search"
            aria-label="搜索照片"
          />
          {queryInput && (
            <button
              className="searchclear"
              onClick={() => {
                setQueryInput("");
                setQuery("");
              }}
            >
              清除
            </button>
          )}
          <button
            className="searchdone"
            onClick={() => setSearchOpen(false)}
          >
            完成
          </button>
        </div>
      )}

      {(folder || query) && (
        <div className="filterrow">
          {folder && (
            <button className="filterchip" onClick={() => setFolder(null)}>
              文件夹 · {folder.name} <span>×</span>
            </button>
          )}
          {query && (
            <button
              className="filterchip"
              onClick={() => {
                setQueryInput("");
                setQuery("");
              }}
            >
              搜索 · {query} <span>×</span>
            </button>
          )}
          <button
            className="filterreset"
            onClick={() => {
              setFolder(null);
              setQueryInput("");
              setQuery("");
            }}
          >
            显示全部
          </button>
        </div>
      )}

      <main>
        {((scanning && items.length === 0) || refreshing) && (
          <div className="scanbar">
            <span className="livedot" />
            <span className="scanlabel">
              {refreshing ? "正在更新索引" : "正在建立索引"}
            </span>
            <span className="scanmeta">
              {scanFound > 0
                ? `${scanFound.toLocaleString("zh-CN")} 项已找到`
                : "读取文件夹…"}
              {scanIndexed > 0
                ? ` · ${scanIndexed.toLocaleString("zh-CN")} 项已处理`
                : ""}
            </span>
          </div>
        )}
        {loading && items.length === 0 && <Skeleton />}

        {!loading && error && items.length === 0 && (
          <div className="state">
            <h2>读不到照片</h2>
            <p>{error}</p>
            <button className="stateaction" onClick={refresh} disabled={refreshing}>
              <IconRefresh size={15} />
              重新扫描
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (folder || query) && (
          <div className="state">
            <h2>没有符合条件的照片</h2>
            <p>换一个关键词，或清除文件夹与搜索条件。</p>
            <button
              className="stateaction"
              onClick={() => {
                setFolder(null);
                setQueryInput("");
                setQuery("");
              }}
            >
              清除筛选
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && !folder && !query && (
          <div className="state">
            <h2>还没有找到照片</h2>
            <p>
              把 <code>GLIMPSE_ROOTS</code> 指向照片所在的文件夹，然后重新扫描。
            </p>
            {status && status.roots.length > 0 && (
              <ul className="statelist">
                {status.roots.map((root) => (
                  <li key={root.path}>
                    <span>{root.path}</span>
                    <b>{root.missing ? "不存在" : `${root.count} 项`}</b>
                  </li>
                ))}
              </ul>
            )}
            {rootMissing.length > 0 && (
              <p className="statewarn">
                找不到这些文件夹：{rootMissing.map((root) => root.path).join("、")}
              </p>
            )}
            <button className="stateaction" onClick={refresh} disabled={refreshing}>
              <IconRefresh size={15} />
              重新扫描
            </button>
          </div>
        )}

        {sections.map((section, sectionIndex) => {
          const lead = section.list[0];
          const rest = section.list.slice(1);
          const videos = section.list.filter(
            (entry) => entry.item.kind === "video",
          ).length;
          return (
            <section className="day" key={section.key}>
              <header className="dayhead">
                {groupBy === "folder" ? (
                  section.groupPath ? (
                    <h2 className="daydate foldername">
                      <button
                        type="button"
                        className="folderopen"
                        onClick={() =>
                          enterGroup(section.groupPath, section.label)
                        }
                        aria-label={`只看文件夹 ${section.label}`}
                      >
                        <span className="foldernamelabel">
                          {section.label}
                        </span>
                        <IconChevronRight size={12} />
                      </button>
                    </h2>
                  ) : (
                    <h2 className="daydate foldername">{section.label}</h2>
                  )
                ) : (
                  <h2 className="daydate">
                    {dayLabel(section.date as string)}
                  </h2>
                )}
                <div className="daymeta">
                  {loading && items.length === 0
                    ? "—"
                    : `${section.list.length} ${section.list.length === 1 ? "FRAME" : "FRAMES"}`}
                  {videos > 0 ? ` · ${videos} VIDEO` : ""}
                </div>
              </header>
              <Frame
                item={lead.item}
                ordinal={lead.ord}
                lead
                eager={sectionIndex === 0}
                killing={killing === lead.item.path}
                onOpen={open}
                onKill={kill}
              />
              <div className="captionrail">
                <span>
                  <b>{String(lead.ord).padStart(4, "0")}</b>{" "}
                  <span>{timeOf(lead.item.ts)}</span>
                </span>
                <span>{extLabel(lead.item.ext)}</span>
                <span>{formatBytes(lead.item.size)}</span>
                <span className="railpath">
                  {groupBy === "folder"
                    ? dayLabel(lead.item.date)
                    : folderOf(lead.item) || basenameOf(lead.item.root)}
                </span>
              </div>
              {rest.length > 0 && (
                <div className="grid">
                  {rest.map(({ item, ord }) => (
                    <Frame
                      key={item.path}
                      item={item}
                      ordinal={ord}
                      killing={killing === item.path}
                      onOpen={open}
                      onKill={kill}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}

        <div className="sentinel" ref={sentinelRef}>
          {loadingMore ? "正在读取下一页…" : ""}
        </div>

        {items.length > 0 && (
          <footer className="closing">
            <div className="closingrule" />
            <div className="closingmeta">
              <span>{total.toLocaleString("zh-CN")} 项</span>
              {status && <span>{formatBytes(status.size)}</span>}
              {status && <span>扫描于 {timeOf(status.scannedAt)}</span>}
            </div>
            <button
              className="closingrefresh"
              onClick={refresh}
              disabled={refreshing}
            >
              <IconRefresh size={14} />
              {refreshing ? "正在扫描…" : "重新扫描"}
            </button>
          </footer>
        )}
      </main>

      <div className="statusbar">
        <span className="livedot" />
        <span className="statuslabel">电脑 · 局域网</span>
        <span className="statusright">
          {total.toLocaleString("zh-CN")}
          {status && (folder || query) ? ` / ${status.total.toLocaleString("zh-CN")}` : ""} 项
          {status ? ` · ${formatBytes(status.size)}` : ""}
        </span>
      </div>

      {sheetOpen && (
        <FolderSheet
          currentPath={folder?.path ?? null}
          status={status}
          onClose={() => setSheetOpen(false)}
          onSelect={(next) => setFolder(next)}
          onRefreshed={() => {
            void fetchPage(0, "reset");
            void loadStatus();
          }}
        />
      )}

      {viewer && items[viewer.index] && (
        <PlateViewer
          items={items}
          startIndex={viewer.index}
          total={total}
          hasMore={hasMore}
          onClose={closeViewer}
          onDelete={(item) => kill(item, { instant: true })}
          onNeedMore={loadMore}
        />
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status" aria-live="polite">
          <span className="toastdot" />
          <span className="toastmsg">{toast.message}</span>
          {toast.undo && (
            <button className="toastundo" onClick={() => void undo(toast)}>
              撤销
            </button>
          )}
          <button
            className="toastclose"
            onClick={() => setToast(null)}
            aria-label="关闭提示"
          >
            <IconClose size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
