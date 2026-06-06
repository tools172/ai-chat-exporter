import '../setup';
import { DomUtils } from '../../src/utils/dom_utils';

describe('getStructuralSignature', () => {
  test('简单嵌套结构', () => {
    const d = document.createElement('div'); d.innerHTML = '<div><span>x</span><p>y</p></div>';
    const s = DomUtils.getStructuralSignature(d.firstElementChild!);
    expect(s).toMatch(/^DIV>/); expect(s).toContain('SPAN'); expect(s).toContain('P');
  });
  test('相同结构相同签名', () => {
    const a = document.createElement('div'); a.innerHTML = '<span>x</span>';
    const b = document.createElement('div'); b.innerHTML = '<span>y</span>';
    expect(DomUtils.getStructuralSignature(a)).toBe(DomUtils.getStructuralSignature(b));
  });
  test('空元素返回标签名', () => {
    expect(DomUtils.getStructuralSignature(document.createElement('span'))).toBe('SPAN');
  });
  test('非元素节点返回空', () => {
    expect(DomUtils.getStructuralSignature(document.createTextNode('hi'))).toBe('');
  });
  test('深度限制生效', () => {
    let c = document.createElement('div'); const r = c;
    for (let i = 0; i < 10; i++) { const ch = document.createElement('div'); c.appendChild(ch); c = ch; }
    expect(typeof DomUtils.getStructuralSignature(r, 3)).toBe('string');
  });
  test('不同结构不同签名', () => {
    const a = document.createElement('div'); a.innerHTML = '<span>x</span>';
    const b = document.createElement('div'); b.innerHTML = '<p>x</p>';
    expect(DomUtils.getStructuralSignature(a)).not.toBe(DomUtils.getStructuralSignature(b));
  });
});

describe('findChatContainer', () => {
  test('优先 role="log"', () => {
    document.body.innerHTML = `<div role="log" style="overflow-y:auto;height:500px"><p>${'x'.repeat(200)}</p></div>`;
    expect(DomUtils.findChatContainer()!.getAttribute('role')).toBe('log');
  });
  test('无语义元素找最大可滚动区', () => {
    document.body.innerHTML = `<div style="overflow-y:auto;width:400px;height:600px"><p>${'A'.repeat(200)}</p></div>`;
    expect(DomUtils.findChatContainer()).not.toBeNull();
  });
  test('回退到 body', () => {
    document.body.innerHTML = '<p>tiny</p>';
    expect(DomUtils.findChatContainer()).not.toBeNull();
  });
});

describe('discoverMessageElements', () => {
  test('发现重复模式', () => {
    document.body.innerHTML = `<div id="c"><div class="msg"><span>user</span><p>m1</p></div><div class="msg"><span>asst</span><p>m2</p></div><div class="msg"><span>user</span><p>m3</p></div></div>`;
    const r = DomUtils.discoverMessageElements(document.getElementById('c')!);
    expect(r.elements.length).toBeGreaterThan(0); expect(r.confidence).toBeGreaterThan(0);
  });
  test('空容器返回空', () => {
    const r = DomUtils.discoverMessageElements(document.createElement('div'));
    expect(r.elements).toEqual([]);
  });
});

describe('inferRoleByStyle', () => {
  test('data-role="user"', () => { const e = document.createElement('div'); e.setAttribute('data-role', 'user'); expect(DomUtils.inferRoleByStyle(e)).toBe('user'); });
  test('data-role="assistant"', () => { const e = document.createElement('div'); e.setAttribute('data-role', 'assistant'); expect(DomUtils.inferRoleByStyle(e)).toBe('assistant'); });
  test('data-sender="human"', () => { const e = document.createElement('div'); e.setAttribute('data-sender', 'human'); expect(DomUtils.inferRoleByStyle(e)).toBe('user'); });
  test('class 含 user', () => { const e = document.createElement('div'); e.className = 'message user sent'; expect(DomUtils.inferRoleByStyle(e)).toBe('user'); });
  test('class 含 assistant', () => { const e = document.createElement('div'); e.className = 'assistant reply'; expect(DomUtils.inferRoleByStyle(e)).toBe('assistant'); });
  test('大左边距 → 用户 2', () => { const e = document.createElement('div'); e.style.marginLeft = '120px'; e.style.marginRight = '10px'; document.body.appendChild(e); expect(DomUtils.inferRoleByStyle(e)).toBe('user'); document.body.removeChild(e); });
  test('大左边距 → 用户', () => { const e = document.createElement('div'); e.style.marginLeft = '100px'; e.style.marginRight = '10px'; document.body.appendChild(e); expect(DomUtils.inferRoleByStyle(e)).toBe('user'); document.body.removeChild(e); });
  test('大右边距 → 助手', () => { const e = document.createElement('div'); e.style.marginRight = '100px'; e.style.marginLeft = '10px'; document.body.appendChild(e); expect(DomUtils.inferRoleByStyle(e)).toBe('assistant'); document.body.removeChild(e); });
  test('暗色背景→用户', () => { const e = document.createElement('div'); e.style.backgroundColor = 'rgb(20,20,40)'; document.body.appendChild(e); expect(DomUtils.inferRoleByStyle(e)).toBe('user'); document.body.removeChild(e); });
  test('浅色背景→助手', () => { const e = document.createElement('div'); e.style.backgroundColor = 'rgb(230,230,240)'; document.body.appendChild(e); expect(DomUtils.inferRoleByStyle(e)).toBe('assistant'); document.body.removeChild(e); });
  test('头像→助手', () => { const e = document.createElement('div'); e.innerHTML = '<img class="avatar" src="x.png">'; expect(DomUtils.inferRoleByStyle(e)).toBe('assistant'); });
  test('无特征→unknown', () => { expect(DomUtils.inferRoleByStyle(document.createElement('div'))).toBe('unknown'); });
});

describe('detectSite', () => {
  test('DeepSeek', () => { (global as any).setPageURL('https://chat.deepseek.com/c/1'); expect(DomUtils.detectSite()).toBe('deepseek'); });
  test('千问', () => { (global as any).setPageURL('https://tongyi.aliyun.com/'); expect(DomUtils.detectSite()).toBe('qwen'); });
  test('Kimi', () => { (global as any).setPageURL('https://kimi.moonshot.cn/'); expect(DomUtils.detectSite()).toBe('kimi'); });
  test('豆包', () => { (global as any).setPageURL('https://www.doubao.com/chat'); expect(DomUtils.detectSite()).toBe('doubao'); });
  test('Gemini', () => { (global as any).setPageURL('https://gemini.google.com/app'); expect(DomUtils.detectSite()).toBe('gemini'); });
  test('未知', () => { (global as any).setPageURL('https://example.com'); expect(DomUtils.detectSite()).toBe('unknown'); });
});

describe('cleanText', () => {
  test('去首尾空白', () => { expect(DomUtils.cleanText('  hi  ')).toBe('hi'); });
  test('合并多个空行', () => { expect(DomUtils.cleanText('a\n\n\n\nb')).toBe('a\n\nb'); });
  test('不间断空格→普通空格', () => { expect(DomUtils.cleanText('a b')).toBe('a b'); });
  test('\\r\\n→\\n', () => { expect(DomUtils.cleanText('a\r\nb')).toBe('a\nb'); });
  test('空字符串', () => { expect(DomUtils.cleanText('')).toBe(''); });
  test('null/undefined', () => { expect(DomUtils.cleanText(null!)).toBe(''); expect(DomUtils.cleanText(undefined!)).toBe(''); });
});

describe('getSiteLabel', () => {
  test('已知站点', async () => {
    const { getSiteLabel } = await import('../../src/core/conversation');
    expect(getSiteLabel('deepseek')).toBe('DeepSeek');
    expect(getSiteLabel('qwen')).toBe('通义千问');
  });
  test('未知站点返回原始值', async () => {
    const { getSiteLabel } = await import('../../src/core/conversation');
    expect(getSiteLabel('unknown' as any)).toBe('Unknown');
  });
});
