"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DashboardRecord } from "@ginkgolab/app-analytics/isomorphic";
import { listWorkset, readWorksetDashboard, type WorksetItem } from "./dashboardWorkset";

/**
 * 看板工作集状态（工作台激活 M3 / §3.1 多看板切换）：
 * - 列表 = 目录扫描（dashboards/*.dash.json），isStreaming 期间 2s 轮询感知工具落盘
 * - activeId 切换策略：localStorage 恢复 → 最新；流式期新文件自动跟随，
 *   用户手动切换后本次会话关闭跟随（manualOverrideRef）
 * - record 随 activeId 加载；scopeId 绑定 activeId（筛选/追问天然隔离）
 */
export interface DashboardWorkset {
  list: WorksetItem[];
  /** id → 标题（扫描后批量读文件元数据；未加载完成的项回落 id） */
  titles: Record<string, string>;
  activeId: string | null;
  activeRecord: DashboardRecord | null;
  loadingRecord: boolean;
  /** 流式期间发现的新看板 id 集合（自动跟随被手动关闭时累积，评审 Co2） */
  pendingNewIds: string[];
  setActiveId: (id: string) => void;
  /** 手动重扫目录（刷新按钮） */
  rescan: () => void;
}

const ACTIVE_KEY_PREFIX = "analytics.canvas.active.";

export function useDashboardWorkset(opts: {
  request?: (path: string, init?: RequestInit) => Promise<Response>;
  appId?: string;
  sessionId?: string;
  isStreaming?: boolean;
}): DashboardWorkset {
  const { request, appId, sessionId, isStreaming } = opts;
  const [list, setList] = useState<WorksetItem[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<DashboardRecord | null>(null);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [pendingNewIds, setPendingNewIds] = useState<string[]>([]);

  // 手动优先：用户点过 tab 后，本次会话不再自动跟随新文件
  const manualOverrideRef = useRef(false);
  // 已见过的 id 集合（判定"新文件"）
  const seenIdsRef = useRef<Set<string>>(new Set());
  const requestRef = useRef(request);
  requestRef.current = request;
  const titlesRef = useRef<Record<string, string>>({});
  titlesRef.current = titles;
  // 评审 Co1：流式轮询是热路径——标题水合（整文件拉取）跳过，新条目短暂显示
  // id；流式结束的 rescan 会补齐标题
  const isStreamingRef = useRef(false);
  isStreamingRef.current = Boolean(isStreaming);
  const optsRef = useRef({ appId, sessionId });
  optsRef.current = { appId, sessionId };

  const storageKey = `${ACTIVE_KEY_PREFIX}${sessionId || appId || "default"}`;

  const scan = useCallback(async (): Promise<WorksetItem[]> => {
    if (!requestRef.current) return [];
    const items = await listWorkset(requestRef.current, optsRef.current);
    void hydrateTitles(items);
    return items;
  }, []);

  /** 批量读取条目标题（工作集 ≤ 上限，文件为小型 JSON；并发拉取，失败的项回落 id 显示） */
  const hydrateTitles = useCallback(async (items: WorksetItem[]) => {
    const req = requestRef.current;
    if (!req || isStreamingRef.current) return;
    const pending = items.filter((i) => titlesRef.current[i.id] === undefined).slice(0, 20);
    if (pending.length === 0) return;
    const entries = await Promise.all(
      pending.map(async (i) => {
        const record = await readWorksetDashboard(req, optsRef.current, i);
        return [i.id, record?.title ?? ""] as const;
      }),
    );
    const next: Record<string, string> = {};
    for (const [id, title] of entries) next[id] = title || id;
    setTitles((cur) => ({ ...cur, ...next }));
  }, []);

  // request 就绪信号：画布挂载可能早于宿主 authedFetch 就绪（首扫空结果
  // 且无 request 时不能永久停留空列表）——request 到位后重扫
  const hasRequest = Boolean(request);

  // 首扫 + 恢复 activeId（localStorage 有且文件仍在 → 恢复；否则最新）。
  // 网络异常吞掉为空列表（评审 R1：request reject 不得成为 unhandled rejection）
  useEffect(() => {
    if (!requestRef.current) return;
    let cancelled = false;
    void scan()
      .catch(() => [] as WorksetItem[])
      .then((items) => {
        if (cancelled) return;
        seenIdsRef.current = new Set(items.map((i) => i.id));
        setList(items);
        setActiveIdState((cur) => {
          if (cur && items.some((i) => i.id === cur)) return cur;
          try {
            const saved = window.localStorage.getItem(storageKey);
            if (saved && items.some((i) => i.id === saved)) return saved;
          } catch {
            /* 隐私模式等 storage 不可用：静默回落 */
          }
          return items[0]?.id ?? null;
        });
      });
    return () => {
      cancelled = true;
    };
  }, [scan, storageKey, hasRequest, isStreaming]);

  // 流式轮询（2s）：发现新文件 → 自动跟随或提示；结束时停。
  // hasRequest 入依赖：画布挂载早于 authedFetch 就绪时，轮询须待 request
  // 到位后建立（与首扫的重扫语义同源，评审 C1）
  useEffect(() => {
    if (!isStreaming || !hasRequest) return;
    const timer = window.setInterval(() => {
      void scan()
        .catch(() => [] as WorksetItem[])
        .then((items) => {
          const fresh = items.filter((i) => !seenIdsRef.current.has(i.id));
          if (fresh.length === 0) {
            setList(items);
            return;
          }
          for (const i of fresh) seenIdsRef.current.add(i.id);
          setList(items);
          const newest = fresh[0]; // updatedAt 降序首个 = 最新
          if (!manualOverrideRef.current) {
            setActiveIdState(newest.id);
            setPendingNewIds([]);
          } else {
            setPendingNewIds((cur) => [...new Set([...cur, ...fresh.map((f) => f.id)])]);
          }
        });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isStreaming, hasRequest, scan]);

  // activeId 持久化
  useEffect(() => {
    if (!activeId) return;
    try {
      window.localStorage.setItem(storageKey, activeId);
    } catch {
      /* storage 不可用：静默 */
    }
  }, [activeId, storageKey]);

  // activeId → record 加载
  useEffect(() => {
    if (!activeId || !requestRef.current) {
      setActiveRecord(null);
      return;
    }
    let cancelled = false;
    const item = list.find((i) => i.id === activeId);
    if (!item) {
      setActiveRecord(null);
      return;
    }
    setLoadingRecord(true);
    void readWorksetDashboard(requestRef.current, optsRef.current, item).then((record) => {
      if (!cancelled) {
        setActiveRecord(record);
        setLoadingRecord(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeId, list]);

  const setActiveId = useCallback((id: string) => {
    manualOverrideRef.current = true;
    setPendingNewIds([]);
    setActiveIdState(id);
  }, []);

  // 工作集变化后 activeId 失效（文件被删）→ 回落最新
  useEffect(() => {
    if (activeId && list.length > 0 && !list.some((i) => i.id === activeId)) {
      setActiveIdState(list[0].id);
    }
    if (list.length === 0) setActiveIdState(null);
  }, [list, activeId]);

  return {
    list,
    titles,
    activeId,
    activeRecord,
    loadingRecord,
    pendingNewIds,
    setActiveId,
    rescan: () =>
      void scan()
        .then((items) => {
          for (const i of items) seenIdsRef.current.add(i.id);
          setList(items);
        })
        .catch(() => {}),
  };
}
