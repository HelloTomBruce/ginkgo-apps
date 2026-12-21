// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { countComponentOccurrences, getComponentUsage, incrementComponentUsage } from "./componentUsage";
import { promptExample } from "./prompt";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "component-usage-"));
}

describe("countComponentOccurrences（ginkgo 块 → 组件名计数）", () => {
  it("内置 few-shot 示例解析：元素组件逐节点计数（含嵌套 MetricCard）", () => {
    const text = `分析结论如下：\n\n\`\`\`ginkgo\n${promptExample}\n\`\`\`\n\n以上。`;
    const names = countComponentOccurrences(text);
    expect(names).toContain("Root");
    expect(names).toContain("MetricCard");
    expect(names).toContain("MetricGrid");
    // promptExample 中 MetricCard 出现 2 次（c1/c2），逐节点计数
    expect(names.filter((n) => n === "MetricCard")).toHaveLength(2);
  });

  it("无 ginkgo 块的文本 → 空数组", () => {
    expect(countComponentOccurrences("普通回答，没有看板。")).toEqual([]);
    expect(countComponentOccurrences("")).toEqual([]);
  });

  it("结构坏块静默跳过，好块仍计数（多块累积）", () => {
    const text = [
      "```ginkgo\nroot = Root([根本不是合法组件!!]])\n```",
      '```ginkgo\nroot = Root([insight])\ninsight = InsightBox("tip", "总结", "内容")\n```',
    ].join("\n");
    const names = countComponentOccurrences(text);
    expect(names).toContain("Root");
    expect(names).toContain("InsightBox");
    expect(names).not.toContain("根本不是合法组件!!]");
  });

  it("非 element 节点不计数（props 内字符串/数据不产生幽灵组件名）", () => {
    const text =
      '```ginkgo\nroot = Root([table])\ntable = DataTable("明细", [{"key":"type","header":"类型"}], [{"type":"MetricCard"}])\n```';
    const names = countComponentOccurrences(text);
    // props 行数据里出现 "MetricCard" 字符串不是组件节点
    expect(names.filter((n) => n === "MetricCard")).toHaveLength(0);
  });
});

describe("计数器存储（increment/get 往返）", () => {
  it("累加写读往返：多次增量求和", async () => {
    const dir = makeTmpDir();
    await incrementComponentUsage(["SpecChart", "MetricCard"], dir);
    await incrementComponentUsage(["SpecChart"], dir);
    const usage = await getComponentUsage(dir);
    expect(usage.usage.SpecChart).toBe(2);
    expect(usage.usage.MetricCard).toBe(1);
    expect(usage.updatedAt).toBeGreaterThan(0);
  });

  it("空增量不写盘", async () => {
    const dir = makeTmpDir();
    await incrementComponentUsage([], dir);
    await expect(getComponentUsage(dir)).resolves.toEqual({ usage: {} });
  });

  it("损坏文件 → 读空表；再增量可恢复", async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "component-usage.json"), "garbage", "utf-8");
    expect(await getComponentUsage(dir)).toEqual({ usage: {} });
    await incrementComponentUsage(["InsightBox"], dir);
    expect((await getComponentUsage(dir)).usage.InsightBox).toBe(1);
  });
});
