import type { AppHttpHandler, AppPresetQuery } from "@ginkgolab/app-sdk";
import type { AnalyticsHttpRouteDeps } from "./shared";
import { buildMethodologyOverview } from "../methodologyLoader";
import { getComponentUsage } from "../componentUsage";
import { getReplayStats } from "../queryReplayStats";
import { getProfile, buildProfileRecommendations } from "../sourceProfile";
import { guard } from "./shared";
import { ANALYTICS_HTTP_POLICIES } from "../executionDeclarations";

/**
 * 洞察与遥测路由组（评审 Required 2 拆分）：方法卡查看 / 组件使用遥测 /
 * 重放重试遥测 / 数据源画像 / 画像驱动推荐。
 */
export function buildInsightRoutes(deps: {
  datasources: AnalyticsHttpRouteDeps["datasources"];
}): AppHttpHandler[] {
  const { datasources } = deps;
  return [
    {
      method: "GET",
      pattern: "methodology",
      policy: ANALYTICS_HTTP_POLICIES.methodology,
      handler: () => guard(async () => Response.json(buildMethodologyOverview())),
    },
    {
      method: "GET",
      pattern: "usage/replay-stats",
      policy: ANALYTICS_HTTP_POLICIES.usageReplayStats,
      handler: () =>
        guard(async () => {
          // T12 重放重试遥测（计数面）：retries/repaired/exhausted，不记录查询内容
          return Response.json(await getReplayStats());
        }),
    },
    {
      method: "GET",
      pattern: "usage/components",
      policy: ANALYTICS_HTTP_POLICIES.usageComponents,
      handler: () =>
        guard(async () => {
          // T9 组件使用遥测（计数面）：键 = 组件名，累计出现次数；无记录 = 空表
          return Response.json(await getComponentUsage());
        }),
    },
    {
      method: "GET",
      pattern: "recommendations",
      policy: ANALYTICS_HTTP_POLICIES.recommendations,
      handler: () =>
        guard(async () => {
          // T11b 推荐面：画像信号打头（数据相关问法），方法卡 presetQuery 合集
          // 兜底；画像任一环节失败静默降级为纯静态合集
          const cards = buildMethodologyOverview().cards;
          const staticPresets: AppPresetQuery[] = cards
            .filter((c) => typeof c.presetQuery === "string" && c.presetQuery)
            .map((c) => ({ id: c.id, text: c.presetQuery as string, category: c.name }));
          let presets: AppPresetQuery[] = staticPresets;
          try {
            const firstSource = datasources.resolveActive(undefined)[0];
            if (firstSource) {
              const result = await getProfile(firstSource.id, datasources);
              if (result.available) {
                presets = [...buildProfileRecommendations(result.profile), ...staticPresets];
              }
            }
          } catch {
            /* 画像不可得 → 纯静态兜底 */
          }
          return Response.json({ presets });
        }),
    },
    {
      method: "GET",
      pattern: "profile",
      policy: ANALYTICS_HTTP_POLICIES.profile,
      handler: (req) =>
        guard(async () => {
          // T11a 数据源画像：只读聚合 + TTL 缓存；失败静默降级（unavailable /
          // 陈旧缓存回退），绝不阻塞提问主链路
          const sourceId = new URL(req.raw.url).searchParams.get("sourceId");
          if (!sourceId) {
            return Response.json({ error: "缺少 sourceId 参数" }, { status: 400 });
          }
          return Response.json(await getProfile(sourceId, datasources));
        }),
    },
  ];
}
