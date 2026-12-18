import type { AppPackageDefinition } from "@ginkgolab/app-sdk";
import { designManifest, designClient } from "./manifest";
import { buildDesignPrompt } from "./prompt";

export const designAppPackage: AppPackageDefinition = {
  manifest: designManifest,
  client: designClient,
  server: {
    buildSystemPrompt: buildDesignPrompt,
    needsWorkspace: true,
    requiresDataTools: false,
    // bash：cliBridge 经 execFile 调度设计 CLI（真实消费点，四应用基础能力面对齐）
    requiredCapabilities: [
      "workspace_sandbox",
      "filesystem",
      "bash",
      "claude_design",
      "claude_design_system",
    ],
  },
};

export default designAppPackage;
export * from "./manifest";
export * from "./prompt";
export * from "./client/DesignStudioViewer";
