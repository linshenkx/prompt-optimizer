# 生成输出与预览架构

这次改造为大结果和并行输出控制渲染开销。输出数据与视图的分离使流式取消、检查点和完整源码读取共用一个结果。可交互网页在单独的浏览器 iframe 执行。浏览器隔离不提供任意脚本的 CPU 或内存硬配额。

现行依据为[输出文档测试](../../packages/ui/tests/unit/utils/output-document.spec.ts)、[输出架构回归](../../tests/e2e/regression/output-architecture.spec.ts)和[预览回归](../../tests/e2e/regression/html-preview.spec.ts)。

## 验证方法与限制

2026-10-27 基础架构整改的相关单测按用例去重：UI 561、核心 236、桌面注册表 3，共 800 项通过。
12 项常规浏览器回归与独立的原生切换验收通过；Core、UI（含类型）和 Web 生产构建通过。
以上是本次相关范围的检查，不代表运行了整个仓库的全部测试。

- 核心单测覆盖适配器、异步完成、IPC 序列化、空闲流取消和桌面窗口归属。
- UI 单测覆盖文档保真、取消/容量、旧运行隔离、编辑后不被旧文档覆盖、Worker 超时与排队预算，以及原有存储与跨窗口契约。
- `output-architecture.spec.ts` 在四个文本工作区使用真正并发的生产调度器；屏障要求所有请求同时进入才允许继续，串行实现无法通过。只替换模型传输，保留真实页面、Pinia、视图、历史与存储。
- 四个工作区检查并发输出、检查点和刷新后的全文一致性。日常门禁在四列并发的基础用户工作区验证共用的渲染逻辑，包括 4 倍 CPU 降速、页面冻结/恢复、超长单行、密集 Markdown、大 SVG 和密集代码围栏，以及多轮生成后的堆增长。单列停止、容量与失败终态另有回归覆盖。
- `html-preview.spec.ts` 覆盖交互、脚本、画布、主应用隔离、全屏、移动端、多列独立预览、后台状态保留，以及外部接口访问和正常 CORS 限制。

普通自动化上下文会强制焦点，不能据其标签切换假定产生了原生 `document.hidden`。
默认回归明确区分模拟 visibility 事件与真实 CDP 冻结。
`OUTPUT_NATIVE_TAB_TEST=1` 使用独立临时浏览器，通过公开的 `connectOverCDP({ noDefaults: true })`
连接默认上下文，保留真实可见性、后台计时器节流和严格的隐藏/恢复断言。
原生测试设置 V8 旧生代 128 MiB，实测总 JS 堆上限 224 MiB，并施加 4 倍 CPU 降速。
它不接管用户的浏览器配置，也不伪造 visibility；已实际观测原生 `hidden → visible`、
后台增量接收和返回后全文一致。强制冻结回归与原生切换回归分别验证。
4 倍 CPU 降速是低算力模拟，不等于已在低内存实体机器上验收。
单测和受控流传输不等于已对所有真实模型供应商做线上请求验收；Electron 注册表单测不等于完整桌面打包验收。

复现入口（根目录，Node 版本须满足仓库 engines）：

```powershell
pnpm exec playwright test tests/e2e/regression/html-preview.spec.ts tests/e2e/regression/output-architecture.spec.ts --workers=1
$env:OUTPUT_NATIVE_TAB_TEST = '1'
pnpm exec playwright test tests/e2e/regression/output-architecture.spec.ts --headed --grep 'basic-user: concurrent' --workers=1
Remove-Item Env:OUTPUT_NATIVE_TAB_TEST
```

2026-10-27 受限堆原生切换证据：并发峰值 4，原生事件 `hidden / visible`，
后台已接收长度 `[98304, 76817, 114688, 66000]`，最终与四份完整输入逐字一致。
该轮源码视图最多 175 个 DOM 后代、工作区状态更新 9 次；
连续五轮四路生成后的 GC 堆从约 66.6 MB 到约 68.1 MB，峰值增量约 1.5 MiB，
低于测试的 8 MiB 增长门槛。这些是有限轮次的本机测试数据，并非任意工作负载的内存证明。
这轮旧版验收曾要求后台销毁 iframe、返回后手动重启；该交互在 2026-10-28 修正，当前契约为保留预览与交互状态。
