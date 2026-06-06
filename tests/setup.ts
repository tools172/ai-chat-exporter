/**
 * TS 测试环境初始化
 *
 * ts-jest 直接编译 .ts 文件，测试用 import 导入源码模块。
 * 只需安装 Chrome Mock 和设置全局工具函数。
 */

import './mocks/chrome.mock';

/** 设置页面 URL */
(global as any).setPageURL = function(url: string) {
  Object.defineProperty(window, 'location', {
    value: new URL(url),
    writable: true,
    configurable: true,
  });
};

/** 注入 HTML */
(global as any).setDOM = function(html: string) {
  document.body.innerHTML = html;
};

/** 重置状态 */
(global as any).resetTestState = function() {
  document.body.innerHTML = '';
  if ((global as any).chrome?.reset) (global as any).chrome.reset();
  (global as any).setPageURL('https://chat.deepseek.com/');
};

beforeEach(() => {
  (global as any).resetTestState();
});

jest.setTimeout(10000);
