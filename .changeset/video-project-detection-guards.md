---
"@ginkgolab/app-video": patch
---

fix(video): 工程定位双层防御——safeProjectDir 存在性守卫 + 扫描特征校验

- `safeProjectDir`：显式 project 路径必须已存在，缺失时报「工程目录不存在」结构化错误——此前 cwd 缺失被 libuv 误标为 `spawnSync node ENOENT`，曾被误读成 Node 运行时缺失；
- `listProjectDirs`：工程判定从「含 index.html」升级为「含 index.html + HyperFrames 特征」（composition 声明 / clip 时序属性 / 运行时脚本 / compositions/ 目录 / package.json 依赖）——普通 Web 静态目录不再被误识别为视频工程（video_stage 误报 built 回归）；
- 显式 project 路径不做特征校验：作者中途写出的裸工程仍可显式定位。
- 兼容性：扫描判据收紧后，极早期无任何 HyperFrames 特征的存量工程目录不再被自动识别（显式 project= 定位不受影响）。
