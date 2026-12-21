import fs from "node:fs/promises";
import path from "node:path";

/**
 * 旁路 JSON 文件的串行化读改写原语。
 *
 * 说明：本文件与 analytics 包的 jsonRmw 同源（apps 独立包无共享通道，各自持
 * 副本）；候选随基座共享包提案下沉统一。消费方：renderEstimate（T4 遥测）。
 *
 * 统一提供**写队列串行化**：并发读改写会互相丢更新（读同一份
 * 初始态、后写覆盖前写），队列链保证任何交错顺序都不丢计数/状态。
 *
 * 容错契约（与既有三模块一致）：读失败/文件损坏/形态异常 → 静默返回空态
 * （旁路面是增强面，绝不阻塞主链路）；写失败由调用方决定（warn 不抛出）。
 */

export interface JsonRmw<T> {
  /** 读（目录可注入，缺省用模块默认目录）；任何异常 → empty 态 */
  read(dir?: string): Promise<T>;
  /**
   * 串行化读改写：mutate 在队列内执行，返回新状态（或原地修改后返回原对象）。
   * 写失败会 reject——调用方 .catch(warn) 保持「告警不抛出」契约。
   */
  update(mutate: (state: T) => T, dir?: string): Promise<void>;
}

export interface JsonRmwConfig<T> {
  /** 文件名（与目录拼接） */
  fileName: string;
  /** 默认目录（惰性求值：模块加载期不固化存储根，与 dashboardStore 同纪律） */
  defaultDir: () => string;
  /** 空态/损坏态 */
  empty: () => T;
  /** 形态校验性解析：raw 不是期望形状时返回 empty 态（缺省仅透传） */
  reviver?: (raw: unknown) => T;
  /** 日志前缀（写失败告警用） */
  logTag: string;
}

export function createJsonRmw<T>(cfg: JsonRmwConfig<T>): JsonRmw<T> {
  let queue: Promise<unknown> = Promise.resolve();

  const resolvePath = (dir?: string): string => path.join(dir ?? cfg.defaultDir(), cfg.fileName);

  async function read(dir?: string): Promise<T> {
    try {
      const raw: unknown = JSON.parse(await fs.readFile(resolvePath(dir), "utf-8"));
      return cfg.reviver ? cfg.reviver(raw) : (raw as T);
    } catch {
      return cfg.empty();
    }
  }

  function update(mutate: (state: T) => T, dir?: string): Promise<void> {
    const next = queue.then(async () => {
      const state = await read(dir);
      const result = mutate(state);
      await fs.mkdir(path.dirname(resolvePath(dir)), { recursive: true });
      await fs.writeFile(resolvePath(dir), JSON.stringify(result, null, 2), "utf-8");
    });
    queue = next.catch(() => {});
    return next;
  }

  void cfg.logTag;
  return { read, update };
}

/** 旁路模块通用的写失败告警（保持「告警不抛出」契约的统一出口） */
export function warnJsonRmwFailure(logTag: string, action: string, err: unknown): void {
  console.warn(`[${logTag}] ${action}落盘失败:`, err instanceof Error ? err.message : err);
}

/** 形态防御读取：从宽容对象里取第一个字符串字段值（不同引擎命名不一） */
export function firstStringField(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const v = row[key];
    if (typeof v === "string" && v) return v;
  }
  return null;
}
