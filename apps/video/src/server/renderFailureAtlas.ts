/**
 * 渲染失败归因层（plan-video.md Task 5）。
 *
 * 分类映射表（有序，首命中即归因）：把 hyperframes CLI 的原始报错翻译成
 * 用户可读的错因类别 + 建议动作。设计纪律：
 * - **未命中 → null**（调用方回落原文透传，绝不吞错/编造归因）
 * - **信号终止先于一切**：「被信号/SIGKILL/SIGTERM」= 超时杀/会话释放/用户
 *   取消——不是真实失败，不进归因（AbortError 透传纪律的同源哲学）
 * - 引擎类优先于素材类（"ENOENT: hyperframes not found" 是引擎缺失而非素材缺失）
 */

export interface RenderFailureAttribution {
  /** 稳定类别键（客户端展示用） */
  category: string;
  /** 用户可读类别名 */
  label: string;
  /** 建议动作（用户可直接执行） */
  advice: string;
  /** 错误上下文里提取到的文件线索（best-effort，≤5 条） */
  affectedFiles: string[];
}

interface FailureCategory {
  key: string;
  label: string;
  match: RegExp;
  advice: string;
}

/** 有序分类表：靠前的类别优先命中（引擎 > 脚本 > 字体 > 素材 > 外网 > 超时 > 内存） */
const CATEGORIES: FailureCategory[] = [
  {
    key: "engine",
    label: "渲染引擎不可用",
    match: /hyperframes\s*(not found|无法找到|不可用)|渲染进程启动失败|CLI 不可用/i,
    advice: "检查 hyperframes 依赖安装与版本（应用健康检查含修复指引；重装依赖后重试）",
  },
  {
    key: "script",
    label: "场景脚本执行错误",
    match: /SyntaxError|ReferenceError|TypeError|is not defined|is not a function/i,
    advice:
      "场景脚本在浏览器执行时抛错——常见原因：GSAP 调用先于 template 实例化、变量名未定义、" +
      "元素选择器落空。对照报错行修复后先 video_check 再渲染",
  },
  {
    key: "font",
    label: "字体缺失或不可用",
    match: /font|字体|glyph|字型/i,
    advice:
      "渲染环境找不到所需字体——换用系统已装字体（本地优先部署，桌面端均具备 CJK），或确认字体已随工程 assets/ 落盘",
  },
  {
    key: "asset-missing",
    label: "素材路径失效",
    match: /ENOENT|no such file|404|不存在|找不到|无法加载/i,
    advice:
      "工程引用的素材文件不存在——确认素材已上传且路径相对 assets/（路径不带前导 /），媒体文件先落沙箱再引用",
  },
  {
    key: "network",
    label: "外网引用（渲染无网）",
    match: /net::ERR|fetch failed|ECONN|network|CDN/i,
    advice:
      "渲染环境无外网——把 CDN/远程引用改为本地 assets/（GSAP 已有 assets/gsap.min.js；图片/视频先落 assets/ 再引用）",
  },
  {
    key: "timeout",
    label: "渲染超时",
    match: /timeout|timed out|ETIMEDOUT|超时/i,
    advice: "渲染时长超出上限——缩短单工程时长、降低分辨率，或拆分为多个工程分批渲染",
  },
  {
    key: "memory",
    label: "内存不足",
    match: /out of memory|OOM|heap|内存不足/i,
    advice: "渲染内存超限——降低分辨率、缩短时长，或把高分辨率素材压缩后再引用",
  },
];

/** 信号终止/取消语义：透传不归因（AbortError 透传纪律的同源哲学） */
const SIGNAL_RE = /被信号|SIGKILL|SIGTERM|AbortError|会话结束，渲染已终止/i;

/** 素材/工程文件线索提取（best-effort：报错上下文里的路径形 token，≤5 条去重） */
export function extractAffectedFiles(message: string): string[] {
  const found: string[] = [];
  const re = /[\w\-./]+\.(?:html?|css|m?js|png|jpe?g|webp|gif|svg|mp3|wav|m4a|mp4|mov|json)/gi;
  for (const m of message.matchAll(re)) {
    const f = m[0].replace(/^[/\s]+/, "");
    if (f && !found.includes(f)) found.push(f);
    if (found.length >= 5) break;
  }
  return found;
}

/**
 * 归因分类：信号终止/未命中 → null（调用方原文透传，不吞不编）。
 * @param message 渲染作业的 error / 输出尾带文本
 */
export function classifyRenderFailure(message: string): RenderFailureAttribution | null {
  if (!message || SIGNAL_RE.test(message)) return null;
  for (const cat of CATEGORIES) {
    if (cat.match.test(message)) {
      return {
        category: cat.key,
        label: cat.label,
        advice: cat.advice,
        affectedFiles: extractAffectedFiles(message),
      };
    }
  }
  return null;
}
