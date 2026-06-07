/**
 * @fileoverview DOM Fixtures —— 各 AI 聊天站点的模拟页面结构
 *
 * 每个 fixture 函数创建对应站点风格的 DOM 结构，
 * 用于测试提取器的DOM解析能力。
 *
 * 设计原则：
 * - 模拟真实的 class 命名风格（DeepSeek: 语义化, Qwen: hash化, etc.）
 * - 包含至少 2 轮对话（user → assistant × 2）
 * - 包含代码块、图片、列表等富文本元素
 * - 包含边界情况（空消息、长文本、特殊字符）
 */

'use strict';

/**
 * 创建基础的可滚动对话容器结构
 * @param {string} containerClass
 * @param {Array<{role: string, class: string, content: string}>} messages
 * @returns {string} HTML string
 */
interface MockMessage { role: string; class: string; content: string; }

function buildChatHTML(containerClass: string, messages: MockMessage[]): string {
  const messageHTML = messages.map((msg: MockMessage, i: number) => {
    const roleAttr = msg.role === 'user'
      ? 'data-role="user"'
      : 'data-role="assistant"';
    return `
      <div class="${msg.class}" ${roleAttr} data-index="${i}">
        ${msg.role === 'assistant' ? '<div class="avatar"><img src="ai-avatar.png" alt="AI"></div>' : ''}
        <div class="message-content">
          <div class="text-content">${msg.content}</div>
        </div>
        ${msg.role === 'user' ? '<div class="avatar user-avatar"><img src="user-avatar.png" alt="User"></div>' : ''}
      </div>`;
  }).join('\n');

  return `
    <div id="app">
      <header><nav>导航栏</nav></header>
      <main>
        <div class="${containerClass}" role="log" style="overflow-y: auto; height: 600px;">
          ${messageHTML}
        </div>
      </main>
      <footer><div class="input-area">输入框</div></footer>
    </div>`;
}

// ══════════════════════════════════════════════════════
// DeepSeek 风格 fixture
// - 语义化的 class 名
// - "深度思考"折叠区域
// ══════════════════════════════════════════════════════

function createDeepSeekFixture() {
  return buildChatHTML('chat-message-list', [
    {
      role: 'user',
      class: 'message user-message sent',
      content: '请用 Python 写一个快速排序'
    },
    {
      role: 'assistant',
      class: 'message assistant-message received',
      content: `
        <div class="thinking-section" style="max-height: 60px; overflow: hidden;">
          <button class="expand-thinking">展开思考</button>
          <p>好的，我需要实现一个快速排序算法...</p>
          <p>选择基准值，分区，递归...</p>
        </div>
        <p>以下是快速排序的 Python 实现：</p>
        <pre><code class="language-python">def quicksort(arr):
    if len(arr) <= 1:
        return arr
    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]
    middle = [x for x in arr if x == pivot]
    right = [x for x in arr if x > pivot]
    return quicksort(left) + middle + quicksort(right)</code></pre>
        <p>时间复杂度：<strong>O(n log n)</strong> 平均情况</p>
      `
    },
    {
      role: 'user',
      class: 'message user-message sent',
      content: '能加上类型注解吗？'
    },
    {
      role: 'assistant',
      class: 'message assistant-message received',
      content: `
        <p>当然，加上类型注解的版本：</p>
        <pre><code class="language-python">from typing import List, TypeVar

T = TypeVar('T')

def quicksort(arr: List[T]) -> List[T]:
    if len(arr) <= 1:
        return arr
    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]
    middle = [x for x in arr if x == pivot]
    right = [x for x in arr if x > pivot]
    return quicksort(left) + middle + quicksort(right)</code></pre>
        <ul>
          <li>类型安全</li>
          <li>支持泛型</li>
          <li>Python 3.5+</li>
        </ul>
      `
    }
  ]);
}

// ══════════════════════════════════════════════════════
// 千问 (Qwen) 风格 fixture
// - React CSS Modules 的 hash class
// - 消息使用 role="listitem"
// - Flex 布局区分角色
// ══════════════════════════════════════════════════════

function createQwenFixture() {
  return `
    <div id="root">
      <div class="a1b2c3d4" role="list" style="overflow-y: auto; height: 600px;">
        <div class="e5f6g7h8" role="listitem" style="justify-content: flex-end; display: flex;">
          <div class="i9j0_kl" style="margin-left: auto; background: #e3f2fd;">
            <div class="mn_opqr">解释一下什么是 RAG</div>
          </div>
        </div>
        <div class="e5f6g7h8" role="listitem" style="justify-content: flex-start; display: flex;">
          <img class="st_uvwx" src="qwen-avatar.png" alt="千问" style="width: 32px; height: 32px; border-radius: 50%;">
          <div class="yz_abcd" style="margin-right: auto; background: #f5f5f5;">
            <div class="content_markdown">
              <p><strong>RAG (Retrieval-Augmented Generation)</strong> 是一种结合检索和生成的 AI 架构。</p>
              <h3>核心流程</h3>
              <ol>
                <li><strong>索引</strong>：将文档分块并向量化</li>
                <li><strong>检索</strong>：根据查询找到相关文档</li>
                <li><strong>生成</strong>：将检索结果作为上下文交给 LLM</li>
              </ol>
              <blockquote>RAG 有效减少了幻觉问题</blockquote>
            </div>
          </div>
        </div>
        <div class="e5f6g7h8" role="listitem" style="justify-content: flex-end; display: flex;">
          <div class="i9j0_kl" style="margin-left: auto; background: #e3f2fd;">
            <div class="mn_opqr">如何优化检索效果？</div>
          </div>
        </div>
        <div class="e5f6g7h8" role="listitem" style="justify-content: flex-start; display: flex;">
          <img class="st_uvwx" src="qwen-avatar.png" alt="千问" style="width: 32px; height: 32px; border-radius: 50%;">
          <div class="yz_abcd" style="margin-right: auto; background: #f5f5f5;">
            <div class="content_markdown">
              <p>优化检索效果可以从以下几方面入手：</p>
              <table>
                <tr><th>方向</th><th>方法</th><th>效果</th></tr>
                <tr><td>文档处理</td><td>更好的分块策略</td><td>提高召回率</td></tr>
                <tr><td>向量模型</td><td>使用更优的 Embedding</td><td>提升语义匹配</td></tr>
                <tr><td>重排序</td><td>Cross-encoder 重排</td><td>提高精度</td></tr>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

// ══════════════════════════════════════════════════════
// Kimi 风格 fixture
// - 简洁的 class 命名
// - 引用链接（联网搜索）
// - 文件附件预览
// ══════════════════════════════════════════════════════

function createKimiFixture() {
  return buildChatHTML('chat-list', [
    {
      role: 'user',
      class: 'chat-item chat-item-user',
      content: '总结一下这份文档 <span class="file-preview" data-name="report.pdf">📎 report.pdf</span>'
    },
    {
      role: 'assistant',
      class: 'chat-item chat-item-assistant',
      content: `
        <p>根据文档内容，总结如下：</p>
        <ul>
          <li>2024年 Q4 营收增长 15%</li>
          <li>研发投入增加 20%</li>
          <li>新用户注册量同比增长 30%</li>
        </ul>
        <div class="search-reference">
          <p>参考来源：</p>
          <a href="https://example.com/1">来源1</a>
          <a href="https://example.com/2">来源2</a>
        </div>
      `
    },
    {
      role: 'user',
      class: 'chat-item chat-item-user',
      content: '具体说一下研发投入的分布'
    },
    {
      role: 'assistant',
      class: 'chat-item chat-item-assistant',
      content: `
        <p>研发投入主要分布在以下领域：</p>
        <table>
          <tr><th>领域</th><th>投入(万元)</th><th>占比</th></tr>
          <tr><td>AI 大模型</td><td>5000</td><td>50%</td></tr>
          <tr><td>云计算</td><td>3000</td><td>30%</td></tr>
          <tr><td>安全</td><td>2000</td><td>20%</td></tr>
        </table>
        <div class="search-reference">
          <a href="https://example.com/3">来源3: 公司财报</a>
        </div>
      `
    }
  ]);
}

// ══════════════════════════════════════════════════════
// 豆包 (Doubao) 风格 fixture
// - CSS Modules hash（字节跳动风格）
// - 最小语义信息
// - 依赖结构分析
// ══════════════════════════════════════════════════════

function createDoubaoFixture() {
  return `
    <div id="doubao-app">
      <div class="s7d8f9g0" style="overflow-y: auto; height: 600px;">
        <div class="h1j2k3l4">
          <div class="z9x8c7v6" style="background: #1d1d1f; color: #fff; margin-left: 60px; border-radius: 12px;">
            <span>推荐一些适合新手的机器学习项目</span>
          </div>
        </div>
        <div class="h1j2k3l4">
          <img class="avatar-img" src="doubao-logo.png" style="width: 28px; height: 28px; border-radius: 50%;">
          <div class="b6n5m4q2" style="background: #f0f0f5; margin-right: 60px; border-radius: 12px;">
            <p>以下是几个适合新手的 ML 项目：</p>
            <ol>
              <li><strong>鸢尾花分类</strong> — 经典入门，使用 sklearn</li>
              <li><strong>手写数字识别 (MNIST)</strong> — 深度学习入门</li>
              <li><strong>情感分析</strong> — NLP 基础，用 IMDB 数据集</li>
              <li><strong>房价预测</strong> — 回归任务，特征工程练习</li>
            </ol>
            <p>建议从 <code>scikit-learn</code> 开始，然后过渡到 <code>PyTorch</code>。</p>
          </div>
        </div>
        <div class="h1j2k3l4">
          <div class="z9x8c7v6" style="background: #1d1d1f; color: #fff; margin-left: 60px; border-radius: 12px;">
            <span>MNIST 项目具体怎么做？</span>
          </div>
        </div>
        <div class="h1j2k3l4">
          <img class="avatar-img" src="doubao-logo.png" style="width: 28px; height: 28px; border-radius: 50%;">
          <div class="b6n5m4q2" style="background: #f0f0f5; margin-right: 60px; border-radius: 12px;">
            <pre><code>import torch
import torch.nn as nn
import torchvision

# 加载 MNIST 数据
train_set = torchvision.datasets.MNIST(
    root='./data', train=True, download=True
)

# 简单 CNN 模型
class CNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1 = nn.Conv2d(1, 32, 3)
        self.fc = nn.Linear(32*26*26, 10)

    def forward(self, x):
        x = torch.relu(self.conv1(x))
        x = x.view(x.size(0), -1)
        return self.fc(x)</code></pre>
            <p>这是一个最简化的 CNN，准确率约 <strong>98%</strong>。</p>
          </div>
        </div>
      </div>
    </div>`;
}

// ══════════════════════════════════════════════════════
// Gemini 风格 fixture
// - Google Material Design
// - 使用 data-message-role 属性
// - 可能的 search-ref 区域
// ══════════════════════════════════════════════════════

function createGeminiFixture() {
  return `
    <div id="gemini-app">
      <header role="banner">Gemini</header>
      <main role="main">
        <div id="chat-history" class="chat-history-scroll-container lm">
          <infinite-scroller class="chat-history" data-test-id="chat-history-container">
            <div class="conversation-container message-actions-hover-boundary ng-star-inserted" id="test-conv-001" style="min-height: 400px;">
              <user-query class="ng-star-inserted">
                <span class="user-query-container">
                  <user-query-content class="user-query-container">
                    <div class="user-query-container">
                      <div class="query-text">What is the difference between <code>let</code> and <code>var</code> in JavaScript?</div>
                    </div>
                  </user-query-content>
                </span>
              </user-query>
              <model-response class="enable-lr26-response-chrome-updates ng-star-inserted">
                <div>
                  <response-container>
                    <div class="presented-response-container">
                      <div class="response-container-content">
                        <div class="response-content">
                          <structured-content-container class="model-response-text" style="height: auto;">
                            <div class="container">
                              <message-content id="message-content-id-r_test1" class="ng-star-inserted">
                                <div class="markdown markdown-main-panel stronger" id="model-response-message-contentr_test1">
                                  <p>The key differences between <code>let</code> and <code>var</code>:</p>
                                  <table>
                                    <tr><th>Feature</th><th>var</th><th>let</th></tr>
                                    <tr><td>Scope</td><td>Function</td><td>Block</td></tr>
                                    <tr><td>Hoisting</td><td>Yes (undefined)</td><td>Yes (TDZ)</td></tr>
                                    <tr><td>Redeclaration</td><td>Allowed</td><td>Not allowed</td></tr>
                                  </table>
                                  <div class="sources-container">
                                    <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let">MDN: let</a>
                                  </div>
                                </div>
                              </message-content>
                            </div>
                          </structured-content-container>
                        </div>
                      </div>
                    </div>
                  </response-container>
                </div>
              </model-response>
              <user-query class="ng-star-inserted">
                <span class="user-query-container">
                  <user-query-content class="user-query-container">
                    <div class="user-query-container">
                      <div class="query-text">Show me an example of the Temporal Dead Zone</div>
                    </div>
                  </user-query-content>
                </span>
              </user-query>
              <model-response class="enable-lr26-response-chrome-updates ng-star-inserted">
                <div>
                  <response-container>
                    <div class="presented-response-container">
                      <div class="response-container-content">
                        <div class="response-content">
                          <structured-content-container class="model-response-text" style="height: auto;">
                            <div class="container">
                              <message-content id="message-content-id-r_test2" class="ng-star-inserted">
                                <div class="markdown markdown-main-panel stronger" id="model-response-message-contentr_test2">
                                  <pre><code class="language-javascript">// Temporal Dead Zone (TDZ) example
console.log(x); // ReferenceError
let x = 10;

console.log(y); // undefined
var y = 10;</code></pre>
                                  <p>The TDZ exists from the start of the block until the <code>let</code> declaration is reached.</p>
                                </div>
                              </message-content>
                            </div>
                          </structured-content-container>
                        </div>
                      </div>
                    </div>
                  </response-container>
                </div>
              </model-response>
            </div>
          </infinite-scroller>
        </div>
      </main>
    </div>`;
}

/**
 * 为 URL 模式设置 jsdom 的 window.location
 * @param {string} url - 完整的 URL
 */
function setLocation(url: string): void {
  Object.defineProperty(window, 'location', {
    value: new URL(url),
    writable: true,
    configurable: true
  });
}

// ══════════════════════════════════════════════════════
// 通用结构分析 fixture（用于测试 L2）
// - 完全无语义 class
// - 纯 div 嵌套，仅靠布局区分
// ══════════════════════════════════════════════════════

function createGenericFixture() {
  return `
    <div>
      <div style="overflow-y: auto; height: 600px;">
        <div style="display: flex; justify-content: flex-end;">
          <div style="background: #007aff; color: white; margin-left: 60px; padding: 10px; border-radius: 10px;">
            <span>Hello!</span>
          </div>
        </div>
        <div style="display: flex; justify-content: flex-start;">
          <img src="bot.png" style="width: 30px;">
          <div style="background: #e9e9eb; margin-right: 60px; padding: 10px; border-radius: 10px;">
            <p>Hi there! How can I help you today?</p>
          </div>
        </div>
        <div style="display: flex; justify-content: flex-end;">
          <div style="background: #007aff; color: white; margin-left: 60px; padding: 10px; border-radius: 10px;">
            <span>Tell me a joke</span>
          </div>
        </div>
        <div style="display: flex; justify-content: flex-start;">
          <img src="bot.png" style="width: 30px;">
          <div style="background: #e9e9eb; margin-right: 60px; padding: 10px; border-radius: 10px;">
            <pre><code>Why do programmers prefer dark mode?
Because light attracts bugs! 🐛</code></pre>
          </div>
        </div>
      </div>
    </div>`;
}

// 导出
export {
  buildChatHTML,
  createDeepSeekFixture,
  createQwenFixture,
  createKimiFixture,
  createDoubaoFixture,
  createGeminiFixture,
  createGenericFixture,
  setLocation
};
