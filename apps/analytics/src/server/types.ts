import type { CertifiedQueryStore, DatasourceManager } from "@ginkgolab/datasources";
import type { MethodLibrary } from "../methodology";
import type { CrossSourceRegistry } from "./crossSource";
import type { AnalyticsArtifactServices } from "./artifactTypes";
import type { DashboardStore } from "./dashboardFsStore";

export type { AnalyticsArtifactServices };

/** 产物服务依赖（宿主注入；Phase 1 / T1.2 自 index.ts 迁入） */
export interface AnalyticsServerDeps {
  /** 数据源单例（宿主 src/lib/datasources.ts 注入，包不自建） */
  datasources: DatasourceManager;
  /** 方法论库（可选；缺省内置 10 卡，宿主可注入「内置 + 用户卡」合并库） */
  methodology?: MethodLibrary;
  /** 认证口径知识库（可选；缺省读取 config/certified-queries.json） */
  certifiedStore?: CertifiedQueryStore;
  /** 跨源映射注册表（可选；缺省全局单例） */
  crossSourceRegistry?: CrossSourceRegistry;
  /** 产物服务（可选；宿主注入看板存储与刷新引擎单例） */
  artifacts?: AnalyticsArtifactServices;
}

/**
 * 组合根内部依赖视图（createAnalyticsServer 由 AnalyticsServerDeps 装配出本结构，
 * 各构建模块经它取用——模块间不再互相感知彼此的初始化逻辑）。
 */
export interface CompositionDeps {
  datasources: DatasourceManager;
  methodLibrary: MethodLibrary;
  /** 渲染好的方法卡索引文本（plan/build 档 prompt 注入用，工厂预渲染一次） */
  methodIndexText: string;
  certifiedStore: CertifiedQueryStore;
  crossSourceRegistry: CrossSourceRegistry;
  /** 看板收藏存储（T1.4：唯一在组合根 import 单例并分发） */
  dashboardStore: DashboardStore;
  artifacts?: AnalyticsArtifactServices;
}
