# 测试体系文档

## 核心原理

测试在 **Node.js 中模拟浏览器**，让 Chrome 扩展源码无需修改就能跑测试。由三层技术栈构成：

### 1. jsdom — 在 Node.js 里跑浏览器

```javascript
// Node.js 进程里没有浏览器 API
document.querySelector(...)  // ❌ ReferenceError

// jsdom 注入之后
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;

document.querySelector('[class*="ds-message"]')  // ✅ 正常工作
```

jsdom 用纯 JavaScript 实现了 W3C DOM Level 4 标准：`querySelector`、`innerHTML`、`createElement`、`getComputedStyle`、`MutationObserver` 等。Chrome 扩展的 content script 核心就是操作 DOM，jsdom 提供了相同的运行环境。

### 2. Chrome API Mock — 假的 chrome.* 对象

```javascript
// 真实 Chrome 里
chrome.storage.sync.get(['key'], result => { ... })
chrome.runtime.sendMessage({ action: 'export' })
chrome.tabs.query({ active: true }, tabs => { ... })

// 测试里 —— 内存实现，API 签名完全一致
const mock = {
  storage: {
    sync: {
      _store: {},                          // 内存 KV 代替 chrome.storage
      get(keys, callback) {
        const result = {};
        (Array.isArray(keys) ? keys : Object.keys(keys))
          .forEach(k => { result[k] = this._store[k]; });
        if (callback) callback(result);
        return Promise.resolve(result);
      }
    }
  },
  runtime: {
    _messageListeners: [],                 // 数组代替事件总线
    sendMessage(msg) {
      this._messageListeners.forEach(fn => fn(msg));
    },
    onMessage: {
      addListener(fn) { mock.runtime._messageListeners.push(fn); }
    }
  }
};
global.chrome = mock;
```

扩展源码调用 `chrome.storage.sync.get(...)` 或 `chrome.runtime.sendMessage(...)` 时，实际走的是内存实现。**源码一行不改，API 签名完全一致。**

### 3. 源码加载 — eval 复刻 `<script>` 标签

Chrome 扩展的真实加载方式：manifest.json 声明 16 个 `<script>` 标签依序加载，每个文件用 `window.X = X` 暴露类，下一个文件通过全局对象引用。

```javascript
// setup.js —— 复刻 <script> 加载过程
const CONTENT_SCRIPT_FILES = [
  'content_scripts/core/message.js',       // 1. Message/Attachment
  'content_scripts/core/conversation.js',  // 2. Conversation → 依赖 Message
  'content_scripts/core/exporter.js',      // 3. Exporter
  'content_scripts/utils/dom_utils.js',    // 4. DomUtils
  // ... 按依赖顺序排列，基类在前，派生类在后
];

CONTENT_SCRIPT_FILES.forEach(file => {
  const code = fs.readFileSync(file, 'utf-8');
  (0, eval)(code);  // 间接 eval → 全局作用域执行
});
```

`(0, eval)(code)` 是间接 eval，代码在全局作用域执行。`window.Message = Message` 挂载后，下一个文件就能通过 `window.Message` 引用——和浏览器里一模一样。

### 完整启动流程

```
Node.js 进程启动
  │
  ├─ 1. jsdom 创建 fake browser (document / window / MutationObserver)
  ├─ 2. chrome mock 注入 fake chrome.* API
  ├─ 3. eval 加载 16 个扩展源文件到全局作用域
  │
  └─ 4. 测试代码执行:
        ├─ beforeEach → 重置 DOM + Chrome Mock
        ├─ 注入 HTML fixture (手工构造 / 真实快照)
        ├─ new DeepSeekExtractor().extract()
        ├─ expect(messages.length).toBe(6)
        └─ expect(md).toContain('HTTPS证书验证')
```

---

## jsdom 的局限性

| 能模拟 | 不能模拟 |
|--------|---------|
| DOM 树结构和属性 | CSS 布局计算（flex/grid） |
| `textContent` / `innerHTML` | 复杂的 `getComputedStyle` |
| `classList` / `className` | 视口尺寸和滚动位置 |
| `querySelector` / `closest` / `contains` | `IntersectionObserver` |
| `MutationObserver` | 真实的渲染管线 |
| 事件触发 (`click`) | 样式继承和层叠 |
| SVG 元素 (`<svg>`, `<path>`) | CSS 动画 |

**测试应对策略：**
- DOM 结构提取（选择器、文本）→ 完全可靠
- 视觉推断角色（背景色、对齐）→ 单独单元测试，直接设 `element.style` 绕开 jsdom
- 真实页面测试 → 去掉 `<style>` 标签（jsdom 无法解析含属性选择器嵌套的现代 CSS）

---

## 测试 Fixture

### 手工构造（`tests/fixtures/dom.fixtures.js`）

```javascript
createDeepSeekFixture()   // 模拟 DeepSeek 聊天页，含消息、深度思考区
createQwenFixture()       // 模拟千问 React hash class + flex 布局
createKimiFixture()       // 模拟 Kimi 引用链接 + 文件预览
createDoubaoFixture()     // 模拟豆包 CSS Modules hash class
createGeminiFixture()     // 模拟 Gemini data-message-role + Shadow DOM
createGenericFixture()    // 完全无语义 class，测试 L2 极限
```

**优势**：可控、稳定、几 KB。**劣势**：与真实 DOM 有差异，漏掉 SVG 这种边界情况。

### 真实页面快照（`tests/fixtures/deepseek_chat_page/`）

从已登录 DeepSeek 对话页用 Chrome "另存为 → 网页，完整" 保存。466KB HTML + 2.8MB 外部资源，6 条消息（3 轮问答），标题"HTTPS证书验证详解"。

**优势**：真实数据，暴露了 SVG className 类型差异这个 fixture 发现不了的 Bug。**劣势**：站点改版后需重新保存。

---

## 测试分类

| 目录 | 内容 | 说明 |
|------|------|------|
| `tests/unit/` | 9 个文件 | Message、Conversation、Exporter、DomUtils、各提取器单元验证 |
| `tests/integration/` | 2 个文件 | 管道三层切换 + 真实页面端到端 (263 tests, 11 suites) |

## 运行

```bash
npm test                     # 全部 263 个测试 (11 suites)
npm run test:coverage        # 含覆盖率报告
```

## TS 版本的特殊处理

TS 测试用 `ts-jest` 直接运行 `.ts` 文件，无需预编译：

```json
// package.json
"transform": { "^.+\\.ts$": "ts-jest" }
```

测试文件使用 ES 模块 `import` 语法直接引用源码，而非 JS 版的 `eval` 加载方式。构建用于 Chrome 加载时用 esbuild：

```bash
npm run build     # tsc 类型检查 + esbuild 打包 → dist/
npm run typecheck # 仅类型检查
```

## 添加新站点 fixture

1. 访问目标站点的已登录对话页
2. Chrome → 右键 → "另存为" → "网页，完整"
3. 整个文件夹保存到 `tests/fixtures/`
4. 在 `tests/integration/real_page.test.js` 添加对应测试
5. 注意确认不包含个人敏感信息

## 诊断 Bug 的方法

```bash
# 加载用户保存的 HTML，模拟扩展运行，直接调试
node -e "
require('./tests/setup');
const fs = require('fs');
document.body.innerHTML = fs.readFileSync('用户保存的.html', 'utf-8');
const ex = new DeepSeekExtractor();
const c = ex.findContainer();
console.log('ds-message count:', c.querySelectorAll('[class*=\"ds-message\"]').length);
"
```

逐步追踪 `findMessageElements → extractMessages → detectRole` 数据流，对比 DOM 元素数和消息输出数，定位丢失环节。
