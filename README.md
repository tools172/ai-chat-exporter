# AI Chat Exporter (TypeScript)

将 DeepSeek、通义千问、Kimi、豆包、Google Gemini 的对话记录导出为 Markdown 文档。

TypeScript 重写版，与 JS 版功能一致，增加了编译期类型安全和更好的 IDE 支持。

## 与 JS 版的区别

| | JS 版 | TS 版 |
|--|-------|-------|
| 文件数 | 16 个源文件 | 12 个源文件 |
| 加载方式 | 16 个 `<script>` 标签 | 3 个入口文件（esbuild 打包） |
| 类型系统 | JSDoc 注释 | `strict: true` 编译期检查 |
| 模块化 | `window.X = X` 全局 | `import`/`export` ES 模块 |
| 构建 | 无需构建 | `npm run build` → `dist/` |
| 加载目录 | `ai_chat_exporter/` | `ai-chat-exporter/dist/` |

## 安装

```bash
cd ai-chat-exporter
npm install
npm run build        # 编译 → dist/
```

1. 打开 Chrome，访问 `chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择 `ai-chat-exporter/dist/` 目录

## 开发

```bash
npm run watch        # 监听文件变化，自动重编译
npm run typecheck    # 仅类型检查，不打包
npm test             # 运行测试
```

## 架构：三层自愈

```
L1: 站点专用 (deepseek.ts / site_extractors.ts)
  ↓ 失败
L2: 结构分析 (structural_extractor.ts)
  ↓ 失败
L3: LLM 语义理解 (llm_extractor.ts)
  └─ 一次 API 调用同时提取标题 + 消息
```

## 三层标题提取

| 层 | 策略 | 示例 |
|----|------|------|
| L1 | `DeepSeekExtractor.extractTitle()` | `document.title` → "HTTPS证书验证详解" |
| L2 | `BaseExtractor.extractTitle()` | `h1` / `og:title` 通用检测 |
| L3 | `ConversationBuilder.generateDefaultTitle()` | 首条用户消息预览 |

## 设计模式

| 模式 | 位置 | 说明 |
|------|------|------|
| **模板方法** | `BaseExtractor` (abstract class) | `extract()` 定义骨架 |
| **策略模式** | 各 L1 提取器 | 实现 `IExtractor` 接口 |
| **责任链** | `ExtractionPipeline` | L1→L2→L3 自动故障转移 |
| **建造者** | `ConversationBuilder` | 流式构建 |
| **观察者** | Pipeline 回调 | 进度通知 |
| **外观** | `quickExport()` | 简化调用 |
| **状态** | `ScrollManager` | 滚动状态机 |

## TypeScript 严格模式

```json
{
  "strict": true,
  "noImplicitAny": true,
  "strictNullChecks": true,
  "noImplicitReturns": true,
  "noFallthroughCasesInSwitch": true
}
```

## 文件结构

```
├── src/
│   ├── core/
│   │   ├── types.ts              # 全部接口/类型定义
│   │   ├── message.ts            # Message + Attachment
│   │   ├── conversation.ts       # Conversation + Builder
│   │   └── exporter.ts           # MarkdownExporter
│   ├── extractors/
│   │   ├── base_extractor.ts     # 抽象基类（模板方法）
│   │   ├── deepseek.ts           # L1: DeepSeek（含分享页 + 内容启发式）
│   │   ├── site_extractors.ts    # L1: 千问 / Kimi / 豆包 / Gemini
│   │   ├── structural_extractor.ts # L2: 通用结构分析
│   │   └── llm_extractor.ts      # L3: LLM（一次调用提取标题+消息）
│   ├── pipeline/
│   │   └── extraction_pipeline.ts # 责任链编排 + quickExport
│   ├── utils/
│   │   ├── dom_utils.ts          # 静态 DOM 工具
│   │   └── scroll_manager.ts     # 自动滚动管理器
│   ├── popup/popup.ts            # Popup 控制器
│   ├── background/service_worker.ts
│   ├── content_loader.ts         # 入口 + 中介者
│   └── manifest.json
├── build.mjs                     # esbuild 构建脚本
├── tsconfig.json                 # TypeScript 严格模式配置
├── dist/                         # 编译产物（Chrome 加载此目录）
├── tests/
│   └── fixtures/
│       ├── dom.fixtures.js       # 手工构造 fixture（5站点）
│       └── deepseek_share_page.html # 真实页面 HTML 快照
└── docs/testing.md               # 测试体系文档
```

## 测试

```bash
npm install
npm test              # 263 个测试 (11 suites)
npm run test:coverage # 含覆盖率
```

测试体系详见 [`docs/testing.md`](docs/testing.md)。

## 构建产物

esbuild 将 12 个 TS 源文件打包为 3 个入口 JS 文件：

```bash
dist/
├── content_loader.js          # 内容脚本（IIFE，含全部 extractors）
├── background/service_worker.js # 后台服务（ESM）
├── popup/popup.js             # 弹窗脚本（IIFE）
├── popup/popup.html / .css    # 静态资源
├── icons/                     # 图标
└── manifest.json              # Chrome V3 配置
```

## CI / CD

- **CI**（`.github/workflows/ci.yml`）：推送到 `main`、向 `main` 提 PR 或手动触发时，依次执行依赖安装、类型检查、测试、构建，并把 `dist/` 上传为构建产物。
- **Release**（`.github/workflows/release.yml`）：推送 `v*` tag 或手动输入版本号时，重新执行全套验证，将 `dist/` 打包为 `ai-chat-exporter-<版本>.zip`，创建 GitHub Release 并附加安装包。
- 环境约定：Node.js 22、pnpm 12（由 `packageManager` 固定），依赖安装使用 `--frozen-lockfile`。
- 发布时请确保 tag 与 `package.json` 中的 `version` 一致；生成的 zip 可直接用于 `chrome://extensions` 加载或上传 Chrome Web Store。
- Release Notes 由 GitHub 自动生成，并按 PR 标签分类，规则见 `.github/release.yml`：`enhancement`/`feature` → 新功能，`bug`/`fix` → 问题修复，`documentation` → 文档，`dependencies` → 依赖更新，`chore`/`ci` → 维护与工程，`breaking-change` → 破坏性变更；无匹配标签的 PR 进入「其他变更」。`ignore-for-release` 标签可用于排除。
