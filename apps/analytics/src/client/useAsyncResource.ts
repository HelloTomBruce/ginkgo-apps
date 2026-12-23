"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 异步资源加载通用 hook（Phase 4 / T4.1）：加载/错误/重试/取消态收敛。
 *
 * 语义（对齐 CrossSourceSettings 既有手写模式；评审 R2 修正）：
 * - fetcher 返回 `AsyncResourceResult`：ok/error 判别联合，业务侧不抛异常；
 *   fetcher 自身 reject 兜底转为 error 态（loading 不会卡死）
 * - 卸载取消挂载期取数；retry 会作废前一次 in-flight 结果（后到者胜）
 * - loading 同时覆盖首次取数与手动 retry
 */
export type AsyncResourceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface UseAsyncResource<T> {
  /** 资源数据（未加载成功前为 null） */
  data: T | null;
  /** 加载失败文案（fetcher 返回 string 时） */
  error: string | null;
  /** 取数进行中（首载或 retry） */
  loading: boolean;
  /** 手动重试（error 展示区的重试按钮） */
  retry: () => void;
  /** 外部更新数据（保存成功后以服务端回传刷新，跳过重取） */
  applyData: (data: T) => void;
}

export function useAsyncResource<T>(
  fetcher: () => Promise<AsyncResourceResult<T>>,
  deps: React.DependencyList = [],
): UseAsyncResource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // fetcher 经 ref 供 retry 使用：宿主传入非稳定引用不会让取数 effect 反复重跑
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, deps);

  // 递增序号作废前序 in-flight（retry/重入时后到者胜；评审 R2）
  const seqRef = useRef(0);
  const run = useCallback(() => {
    const seq = ++seqRef.current;
    setLoading(true);
    void fetcherRef
      .current()
      .catch((err: unknown) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      }))
      .then((result) => {
        if (seq !== seqRef.current) return; // 已被更新的取动作作废
        if (result.ok) {
          setData(result.data);
          setError(null);
        } else {
          setError(result.error);
        }
        setLoading(false);
      });
  }, []);

  const retry = useCallback(() => {
    run();
  }, [run]);

  const applyData = useCallback((next: T) => {
    setData(next);
    setError(null);
  }, []);

  useEffect(() => {
    run();
    return () => {
      seqRef.current += 1; // 卸载：作废在途结果
    };
  }, [run]);

  return { data, error, loading, retry, applyData };
}
