"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaItem } from "@/lib/types";
import {
  dayLabel,
  formatBytes,
  mediaUrl,
  previewUrl,
  thumbUrl,
  timeOf,
} from "@/lib/format";
import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDownload,
  IconTrash,
} from "./Icons";
import { useFocusTrap } from "./useFocusTrap";

interface Props {
  items: MediaItem[];
  startIndex: number;
  total: number;
  hasMore: boolean;
  onClose: () => void;
  onDelete: (item: MediaItem) => Promise<boolean>;
  onNeedMore: () => void;
}

type Mode = "none" | "swipe" | "pan" | "pinch";

export default function PlateViewer({
  items,
  startIndex,
  total,
  hasMore,
  onClose,
  onDelete,
  onNeedMore,
}: Props) {
  const [index, setIndex] = useState(startIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [killing, setKilling] = useState(false);
  const [failed, setFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ x: 0, y: 0 });
  const gesture = useRef({
    mode: "none" as Mode,
    startX: 0,
    startY: 0,
    startDistance: 0,
    startScale: 1,
    moved: false,
    lastTap: 0,
  });

  const item = items[index];
  useFocusTrap(rootRef);

  const go = useCallback(
    (direction: 1 | -1) => {
      setIndex((current) => {
        const next = current + direction;
        if (next < 0) return current;
        if (next >= items.length) {
          if (hasMore) onNeedMore();
          return current;
        }
        return next;
      });
    },
    [items.length, hasMore, onNeedMore],
  );

  const close = useCallback(() => {
    if (window.history.state?.glimpseViewer) {
      window.history.back();
    } else {
      onClose();
    }
  }, [onClose]);

  const deleteCurrent = useCallback(() => {
    if (killing) return;
    const currentItem = items[index];
    if (!currentItem) return;
    const currentIndex = index;
    const currentLength = items.length;
    setKilling(true);

    window.setTimeout(async () => {
      const removed = await onDelete(currentItem);
      if (!removed) {
        setKilling(false);
        return;
      }
      const remaining = currentLength - 1;
      if (remaining <= 0) {
        close();
        return;
      }
      const nextIndex = Math.min(currentIndex, remaining - 1);
      if (nextIndex !== currentIndex) setIndex(nextIndex);
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setImageFailed(false);
      setFailed(false);
      setKilling(false);
      drag.current = { x: 0, y: 0 };
      gesture.current.mode = "none";
    }, 340);
  }, [killing, items, index, onDelete, close]);

  useEffect(() => {
    history.pushState({ glimpseViewer: true }, "");
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteCurrent();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, go, deleteCurrent]);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    setFailed(false);
    setImageFailed(false);
    setKilling(false);
    drag.current = { x: 0, y: 0 };
    gesture.current.mode = "none";
  }, [index]);

  useEffect(() => {
    if (items.length === 0) onClose();
    else if (index > items.length - 1) setIndex(items.length - 1);
  }, [items.length, index, onClose]);

  useEffect(() => {
    for (const neighbor of [index + 1, index - 1]) {
      const next = items[neighbor];
      if (next && next.kind === "image") {
        const image = new Image();
        image.src = previewUrl(next);
      }
    }
  }, [index, items]);

  useEffect(() => {
    const video = videoRef.current;
    if (!item || item.kind !== "video" || !video) return;
    const key = `glimpse:pos:${item.path}`;
    const saved = Number(localStorage.getItem(key) || 0);
    const onLoaded = () => {
      if (saved > 1 && saved < video.duration - 2) video.currentTime = saved;
    };
    const onTime = () => {
      if (video.currentTime > 1) {
        localStorage.setItem(key, String(Math.floor(video.currentTime)));
      }
    };
    const onError = () => setFailed(true);
    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("error", onError);
    return () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("error", onError);
    };
  }, [item]);

  if (!item) return null;

  function clampOffset(x: number, y: number, zoom: number) {
    const stage = stageRef.current;
    if (!stage) return { x, y };
    const rect = stage.getBoundingClientRect();
    const maxX = (rect.width * (zoom - 1)) / 2;
    const maxY = (rect.height * (zoom - 1)) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const g = gesture.current;
    if (pointers.current.size === 1) {
      g.startX = event.clientX;
      g.startY = event.clientY;
      g.moved = false;
      g.mode = scale > 1 ? "pan" : "swipe";
      drag.current = { x: 0, y: 0 };
    } else if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      g.startDistance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      g.startScale = scale;
      g.mode = "pinch";
      setDragging(false);
    }
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!pointers.current.has(event.pointerId)) return;
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const g = gesture.current;

    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const next = Math.min(4, Math.max(1, (g.startScale * distance) / g.startDistance));
      setScale(next);
      setOffset((current) => clampOffset(current.x, current.y, next));
      return;
    }

    if (g.mode === "pan") {
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      setDragging(true);
      setOffset((current) =>
        clampOffset(current.x + dx, current.y + dy, scale),
      );
      return;
    }

    if (g.mode === "swipe") {
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        g.moved = true;
        setDragging(true);
      }
      drag.current = { x: dx * 0.55, y: dy * 0.55 };
      setOffset(drag.current);
    }
  }

  function onPointerUp(event: React.PointerEvent) {
    pointers.current.delete(event.pointerId);
    const g = gesture.current;

    if (g.mode === "pinch") {
      if (pointers.current.size < 2) {
        g.mode = "none";
        setDragging(false);
        if (scale <= 1.05) {
          setScale(1);
          setOffset({ x: 0, y: 0 });
        } else {
          setOffset((current) => clampOffset(current.x, current.y, scale));
        }
      }
      return;
    }

    if (g.mode === "swipe") {
      const { x, y } = drag.current;
      const now = Date.now();
      if (Math.abs(x) > 70 && Math.abs(y) < 90) {
        go(x < 0 ? 1 : -1);
      } else if (y > 100 && Math.abs(x) < 60) {
        close();
      } else if (!g.moved) {
        if (now - g.lastTap < 300) {
          const next = scale > 1 ? 1 : 2;
          setScale(next);
          setOffset({ x: 0, y: 0 });
          g.lastTap = 0;
        } else {
          g.lastTap = now;
        }
      }
      setOffset({ x: 0, y: 0 });
      setDragging(false);
    } else if (g.mode === "pan") {
      setDragging(false);
    }

    if (pointers.current.size === 0) g.mode = "none";
    drag.current = { x: 0, y: 0 };
  }

  function onPointerCancel(event: React.PointerEvent) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) {
      gesture.current.mode = "none";
      setDragging(false);
      setOffset({ x: 0, y: 0 });
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + mediaUrl(item));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const ordinal = index + 1;

  return (
    <div
      className={`viewer${killing ? " killing" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="照片查看器"
      ref={rootRef}
    >
      <header className="viewbar">
        <button
          className="iconbtn light"
          onClick={close}
          aria-label="关闭"
          ref={closeRef}
        >
          <IconClose size={22} />
        </button>
        <div className="vcounter">
          {String(ordinal).padStart(4, "0")} / {total}
          {scale > 1 && <span className="vzoom">{scale.toFixed(1)}×</span>}
        </div>
        <div className="vactions">
          <button
            className="iconbtn light"
            onClick={copyLink}
            aria-label="复制原文件链接"
          >
            <span className={`copylink${copied ? " on" : ""}`}>
              {copied ? "已复制" : "链接"}
            </span>
          </button>
          <a
            className="iconbtn light"
            href={mediaUrl(item, true)}
            aria-label="下载原文件"
          >
            <IconDownload size={20} />
          </a>
          <button
            className="iconbtn light danger"
            onClick={deleteCurrent}
            aria-label="删除这张"
          >
            <IconTrash size={20} />
          </button>
        </div>
      </header>

      <div
        className="stage"
        ref={stageRef}
        onPointerDown={item.kind === "image" ? onPointerDown : undefined}
        onPointerMove={item.kind === "image" ? onPointerMove : undefined}
        onPointerUp={item.kind === "image" ? onPointerUp : undefined}
        onPointerCancel={item.kind === "image" ? onPointerCancel : undefined}
      >
        {item.kind === "image" ? (
          imageFailed ? (
            <div
              className="imagefail"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <b>{item.name}</b>
              <p>浏览器无法加载这张照片。</p>
              <a href={mediaUrl(item, true)}>下载原文件</a>
            </div>
          ) : (
            <img
              key={item.path}
              className={`plate${dragging ? " dragging" : ""}`}
              src={previewUrl(item)}
              alt={item.name}
              draggable={false}
              onError={() => setImageFailed(true)}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transformOrigin: "center center",
              }}
            />
          )
        ) : (
          <div className="videowrap">
            <video
              key={item.path}
              ref={videoRef}
              src={mediaUrl(item)}
              poster={thumbUrl(item, 1280, 720)}
              controls
              playsInline
              preload="metadata"
            />
            {failed && (
              <div className="videofail">
                <p>浏览器无法播放这个格式。</p>
                <a href={mediaUrl(item, true)}>下载原文件</a>
              </div>
            )}
          </div>
        )}

        <button
          className="navzone prev"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="上一张"
        >
          <IconChevronLeft size={24} />
        </button>
        <button
          className="navzone next"
          onClick={() => go(1)}
          disabled={index >= items.length - 1 && !hasMore}
          aria-label="下一张"
        >
          <IconChevronRight size={24} />
        </button>

        <div className="killmark" aria-hidden="true">
          <span>KILL</span>
        </div>
      </div>

      <footer className="viewcap">
        <div className="vcname">{item.name}</div>
        <div className="vcmeta">
          {dayLabel(item.date)} · {timeOf(item.ts)} · {item.ext.toUpperCase()} ·{" "}
          {formatBytes(item.size)} · {item.rel}
        </div>
      </footer>
    </div>
  );
}
