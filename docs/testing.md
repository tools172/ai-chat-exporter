# 测试体系文档

## 测试环境原理

```
┌────────────────────────────────────────────────┐
│                  Node.js 进程                    │
│  ┌──────────────────────────────────────────┐  │
│  │         jsdom (模拟浏览器)                │  │
│  │  window / document / getComputedStyle    │  │
│  │  MutationObserver / Node / Element       │  │
│  ├──────────────────────────────────────────┤  │
│  │      Chrome API Mock                     │  │
│  │  chrome.storage.sync (内存KV存储)         │  │
│  │  chrome.runtime.sendMessage (事件总线)    │  │
│  │  chrome.tabs.query / sendMessage         │  │
│  ├──────────────────────────────────────────┤  │
│  │      扩展源码 (eval 加载)                 │  │
│  │  Message → Conversation → Exporter       │  │
│  │  BaseExtractor → L1/L2/L3 → Pipeline     │  │
│  │  DomUtils → ScrollManager               │  │
│  ├──────────────────────────────────────────┤  │
│  │       测试 Fixtures                      │  │
│  │  dom.fixtures.js (手工构造的模拟DOM)       │  │
│  │  deepseek_chat_page/HTTPS证书验证详解 - DeepSeek.html (真实页面快照)  │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘
```

## 为什么能测试 Chrome 扩展而不需要 Chrome

Chrome 扩展的核心逻辑是 JavaScript 操作 DOM。只要提供一个能解析 HTML、执行 JS 的环境，就能测试：

| 浏览器中的能力 | Node.js 测试中的替代 |
|---------------|-------------------|
| `document.querySelectorAll()` | jsdom 完整实现 |
| `window.location.href` | `Object.defineProperty` 覆盖 |
| `chrome.storage.sync` | 内存 Map + get/set 方法 |
| `chrome.runtime.sendMessage` | 事件监听器数组 |
| `getComputedStyle()` | jsdom 实现（有局限，见下） |

## jsdom 的局限性

| 能模拟 | 不能模拟 |
|--------|---------|
| DOM 树结构和属性 | CSS 布局计算（flex/grid） |
| `textContent` / `innerHTML` | 复杂的 `getComputedStyle` |
| `classList` / `className` | 视口尺寸和滚动位置 |
| `querySelector` / `closest` | `IntersectionObserver` |
| `MutationObserver` | 真实的渲染管线 |
| 事件触发 (`click`) | 样式继承和层叠 |

**因此在测试中：**
- DOM 结构提取（选择器匹配、文本提取）→ 完全可靠
- 视觉推断角色（背景色、对齐方式）→ 使用独立单元测试，通过直接设置 `element.style` 来绕过 jsdom 限制
- 真实页面测试 → 使用保存的 HTML fixture，但去掉 `<style>` 标签（jsdom 无法解析现代 CSS）

## 两类测试 Fixture

### 1. 手工构造的 DOM (`tests/fixtures/dom.fixtures.js`)

```javascript
function createDeepSeekFixture() { ... }  // 模拟 DeepSeek 聊天页面
function createQwenFixture() { ... }       // 模拟千问页面
function createGenericFixture() { ... }    // 完全无语义的 DOM
```

**用途**：测试提取器的选择器匹配、角色推断等基础逻辑。  
**优势**：可控、稳定、不依赖外部文件。  
**劣势**：可能与真实 DOM 有差异。

### 2. 真实页面快照 (`tests/fixtures/deepseek_chat_page/HTTPS证书验证详解 - DeepSeek.html`)

从 `https://chat.deepseek.com/a/chat/s/8ea12c60-...` 用 Chrome "另存为" 保存的完整 HTML（466KB），包含真实 DOM 结构和全部 6 条消息。

**用途**：验证提取器在真实 DOM 上的表现，发现 fixture 无法覆盖的边界情况（如 SVG 元素的 className 类型差异）。  
**优势**：真实数据，能暴露 fixture 发现不了的问题。  
**劣势**：外部依赖，站点改版后需更新。

## 测试分类

| 目录 | 内容 | 说明 |
|------|------|------|
| `tests/unit/` | Message, Conversation, Exporter, DomUtils, 各提取器 | 独立单元测试，使用手工 fixture |
| `tests/integration/` | 完整管道 + 真实页面 | 端到端验证，使用真实 HTML fixture |

## TS 版本的特殊处理

TS 测试使用 `ts-jest` 直接运行 `.ts` 文件，无需预编译：

```json
// package.json (jest 配置)
"transform": { "^.+\\.ts$": "ts-jest" }
```

构建用于 Chrome 加载时使用 esbuild：
```bash
npm run build     # tsc 类型检查 + esbuild 打包 → dist/
npm run typecheck # 仅类型检查，不打包
npm test          # ts-jest 直接运行 .ts 测试
```

## 运行

```bash
npm test                     # 全部测试
npm run test:unit            # 仅单元测试
npm run test:integration     # 集成测试
npm run test:coverage        # 含覆盖率报告
```

## 添加新站点 fixture 的方法

1. 访问目标站点的聊天页面
2. Chrome → 右键 → "另存为" → "网页，完整"
3. 保存到 `tests/fixtures/` 目录
4. 在 `tests/integration/real_page.test.js` 中添加对应的测试

**注意**：如果保存的是自己账户下的页面，确认不包含敏感信息再提交。

## 诊断 Bug 的方法

当用户报告导出不完整时，可以：

```bash
# 在 Node.js 中加载用户保存的 HTML，直接调试
node -e "
require('./tests/setup');
const fs = require('fs');
document.body.innerHTML = fs.readFileSync('用户保存的.html', 'utf-8');
const ex = new DeepSeekExtractor();
const c = ex.findContainer();
console.log('ds-message count:', c.querySelectorAll('[class*=\"ds-message\"]').length);
"
```

然后逐步追踪 `findMessageElements → extractMessages → detectRole` 的数据流，对比 HTML 中的元素数量和代码输出的消息数量，定位哪个环节丢失了数据。
