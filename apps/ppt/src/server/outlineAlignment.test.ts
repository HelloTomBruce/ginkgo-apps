// @vitest-environment node
// 大纲对齐检查纯函数（T2）：页数漂移 / 章节覆盖 / 无大纲三语义。
import { describe, it, expect } from "vitest";
import { checkOutlineAlignment, type OutlinePage } from "./outlineAlignment";

const SPEC_PAGES = [
  { layout: "title", title: "Q3 效能复盘" },
  { layout: "section", title: "01 / 交付节奏" },
  { layout: "bullets", title: "交付明细" },
  { layout: "section", title: "02 / 质量收敛" },
  { layout: "bullets", title: "缺陷明细" },
];

describe("checkOutlineAlignment（大纲 ↔ spec 对齐）", () => {
  it("无大纲（null/空数组）→ no-outline（静默跳过语义）", () => {
    expect(checkOutlineAlignment(null, SPEC_PAGES).status).toBe("no-outline");
    expect(checkOutlineAlignment([], SPEC_PAGES).status).toBe("no-outline");
  });

  it("页数与章节全对 → aligned（附双方计数）", () => {
    const outline: OutlinePage[] = [
      { layout: "title", title: "Q3 效能复盘" },
      { layout: "section", title: "01 / 交付节奏" },
      { layout: "section", title: "02 / 质量收敛" },
      { layout: "bullets", title: "内容页" },
      { layout: "bullets", title: "内容页 2" },
    ];
    const r = checkOutlineAlignment(outline, SPEC_PAGES);
    expect(r).toEqual({ status: "aligned", outlinePages: 5, specPages: 5 });
  });

  it("页数漂移 → drift 附两计数", () => {
    const outline: OutlinePage[] = [
      { layout: "title", title: "Q3 效能复盘" },
      { layout: "section", title: "01 / 交付节奏" },
    ];
    const r = checkOutlineAlignment(outline, SPEC_PAGES);
    expect(r.status).toBe("drift");
    if (r.status === "drift") {
      expect(r.outlinePages).toBe(2);
      expect(r.specPages).toBe(5);
      expect(r.note).toContain("2");
      expect(r.note).toContain("5");
    }
  });

  it("章节缺失 → drift 附缺失标题清单（大小写不敏感、双向包含）", () => {
    const outline: OutlinePage[] = [
      { layout: "title", title: "Q3 效能复盘" },
      { layout: "section", title: "01 / 交付节奏" },
      { layout: "section", title: "03 / 安全加固" },
      { layout: "bullets", title: "x" },
      { layout: "bullets", title: "y" },
    ];
    const r = checkOutlineAlignment(outline, SPEC_PAGES);
    expect(r.status).toBe("drift");
    if (r.status === "drift") {
      expect(r.missingSectionTitles).toEqual(["03 / 安全加固"]);
    }
  });

  it("spec 页标题包含大纲章节标题即覆盖（包含任一方向）", () => {
    const outline: OutlinePage[] = [{ layout: "section", title: "交付" }];
    const r = checkOutlineAlignment(outline, [{ layout: "section", title: "01 / 交付节奏" }]);
    expect(r.status).toBe("aligned");
  });
});
