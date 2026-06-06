/**
 * Chrome Extension API Mock (TypeScript)
 */
export interface ChromeMock {
  storage: { sync: { get: Function; set: Function; _store: Record<string, unknown>; clear: Function } };
  runtime: {
    sendMessage: Function;
    onMessage: { addListener: Function; removeListener: Function; _clear: Function };
    _messageListeners: Function[];
    _simulateMessageFromContent: Function;
  };
  tabs: { query: Function; sendMessage: Function };
  _activeTabId: number;
  _activeTabUrl: string;
  _tabMessageHandler: Function | null;
  setActiveTabUrl: (url: string) => void;
  setTabMessageHandler: (fn: Function) => void;
  reset: () => void;
}

export function createChromeMock(): ChromeMock {
  const mock: ChromeMock = {
    storage: {
      sync: {
        _store: {},
        get(keys: string[] | Record<string, unknown>, callback?: Function) {
          const result: Record<string, unknown> = {};
          if (Array.isArray(keys)) {
            keys.forEach(k => { result[k] = this._store[k]; });
          } else {
            Object.assign(result, keys);
            Object.keys(result).forEach(k => {
              result[k] = this._store[k] !== undefined ? this._store[k] : result[k];
            });
          }
          if (callback) callback(result);
          return Promise.resolve(result);
        },
        set(items: Record<string, unknown>, callback?: Function) {
          Object.assign(this._store, items);
          if (callback) callback();
          return Promise.resolve();
        },
        clear() { this._store = {}; }
      }
    },
    runtime: {
      _messageListeners: [],
      sendMessage(message: unknown) {
        this._messageListeners.forEach((fn: Function) => {
          try { fn(message, { tab: { id: mock._activeTabId } }, () => {}); } catch { /* */ }
        });
        return Promise.resolve();
      },
      onMessage: {
        addListener(fn: Function) { mock.runtime._messageListeners.push(fn); },
        removeListener(fn: Function) {
          const idx = mock.runtime._messageListeners.indexOf(fn);
          if (idx >= 0) mock.runtime._messageListeners.splice(idx, 1);
        },
        _clear() { mock.runtime._messageListeners = []; }
      },
      _simulateMessageFromContent(message: unknown) {
        this._messageListeners.forEach((fn: Function) => {
          try { fn(message, { tab: { id: mock._activeTabId } }, () => {}); } catch { /* */ }
        });
      }
    },
    tabs: {
      query(_queryInfo: unknown, callback?: Function) {
        const tab = { id: mock._activeTabId, url: mock._activeTabUrl, active: true, currentWindow: true };
        const result = [tab];
        if (callback) callback(result);
        return Promise.resolve(result);
      },
      sendMessage(_tabId: number, message: unknown) {
        if (mock._tabMessageHandler) return mock._tabMessageHandler(_tabId, message);
        return Promise.resolve(null);
      }
    },
    _activeTabId: 1,
    _activeTabUrl: 'https://chat.deepseek.com/',
    _tabMessageHandler: null,
    setActiveTabUrl(url: string) { mock._activeTabUrl = url; },
    setTabMessageHandler(fn: Function) { mock._tabMessageHandler = fn; },
    reset() {
      mock.storage.sync.clear();
      mock.runtime.onMessage._clear();
      mock.runtime._messageListeners = [];
      mock._activeTabId = 1;
      mock._activeTabUrl = 'https://chat.deepseek.com/';
      mock._tabMessageHandler = null;
    }
  };
  return mock;
}

// 单例
const chromeMock = createChromeMock();
(global as any).chrome = chromeMock;

export { chromeMock };
