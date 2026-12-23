# design：截图逆向提取预研（plan-design.md Task 7）

> 结论先行：**可行**，且无需新增平台能力——图像进入对话的通道（消息附件）
> 已在 llm 平台层具备；design 侧的接入是 prompt + 校验链组织问题，不阻塞。

## 1. 平台多模态能力现状（2026-12-23 代码核查）

- 消息层：`@ginkgolab/llm` 的消息 sanitize 逻辑显式处理
  `UIMessage.experimental_attachments`（宿主内部引用 URL），并带
  `maxPerMessage` / `maxBytesPerFile` 超限剥图与注记逻辑——即宿主对话
  通道支持用户贴图进入模型上下文，且有容量治理。
- 模型层：handler 基于 `ai` SDK `ModelMessage`，image part 为标准能力，
  支持视觉的模型（多模态档）可直接消费图像分块。
- 工具层：当前设计工具面（design_canvas_* / design_system_*）均为
  文本/JSON 输入输出，**无图像输入参数**——逆向提取走「模型看图 → 写
  tokens.json → check 校验」链路即可，不需要给工具加图像参数。

## 2. 接入方案草案（平台能力就绪后可直接实施）

1. **入口**：用户在对话中附截图（现有附件通道），prompt 增补「参考图逆向」
   分支：声明模型应从图像提取语义色板 / 字阶 / 间距 / 圆角并落到
   `project/tokens.json`（复用现有 v3 列表格式契约与 design_system_init）。
2. **校验链（确定性兜底）**：提取结果必须过 `design_system_check`
   （token 名唯一性 / 颜色值形态 / 列表格式），红则自愈闭环
   （`selfHeal.ts` 上限 3 次已有）。
3. **机器可读沉淀**：提取出的 tokens 与工作区既有 tokens 的 diff 可直接
   走 `token_diff` 动作产出 changelog（Task 6 已交付）。
4. **Tier-B eval 增补**（可选后续）：固定截图夹具 → 断言 check 全绿 +
   主色提取误差阈值（颜色感知距离 ΔE < 阈值）。

## 3. 触发条件记录（当前不实施的理由）

- 依赖**宿主对话通道**把附件真实送达模型（宿主 UI 侧的附件上传与
  `experimental_attachments` 组装属基座范围，本应用不可自证）——需基座
  侧确认附件链路在安装形态可用后重启本任务。
- 逆向提取质量强依赖所选模型的多模态档位；无 Key 环境无法先行标定
  ΔE 阈值基线。

**重启条件**：① 宿主确认安装形态附件链路可用；② 有 Key 环境可跑一轮
真模型标定。满足其一即可把 §2 方案转入实施（预计 S-M 工作量，改动面：
prompt 分支 + README 契约段，无新工具）。
