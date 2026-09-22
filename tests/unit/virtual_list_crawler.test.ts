import '../setup';
import { snapshotItems, crawlVirtualList } from '../../src/utils/virtual_list_crawler';

describe('snapshotItems', () => {
  test('按 key 去重，保留首次出现顺序', () => {
    document.body.innerHTML = `
      <div id="list">
        <div data-virtual-list-item-key="m1"><div class="ds-message">a</div></div>
        <div data-virtual-list-item-key="m2"><div class="ds-message">b</div></div>
        <div data-virtual-list-item-key="m1"><div class="ds-message">dup</div></div>
        <div data-virtual-list-item-key="m3"><div class="ds-message">c</div></div>
      </div>`;
    const map = snapshotItems(document.getElementById('list')!, '[data-virtual-list-item-key]', 'data-virtual-list-item-key');
    expect(Array.from(map.keys())).toEqual(['m1', 'm2', 'm3']);
    expect(map.get('m1')!.textContent).toContain('a');
  });

  test('无 key 的条目跳过', () => {
    document.body.innerHTML = `<div id="list"><div data-virtual-list-item-key="m1">a</div><div>no-key</div></div>`;
    const map = snapshotItems(document.getElementById('list')!, '[data-virtual-list-item-key]', 'data-virtual-list-item-key');
    expect(map.size).toBe(1);
  });
});

describe('crawlVirtualList', () => {
  test('jsdom 无布局环境下退化为单次快照，返回顺序正确', async () => {
    document.body.innerHTML = `
      <div id="list">
        <div data-virtual-list-item-key="m1">a</div>
        <div data-virtual-list-item-key="m2">b</div>
        <div data-virtual-list-item-key="m3">c</div>
      </div>`;
    const results = await crawlVirtualList<string>({
      container: document.getElementById('list')!,
      itemSelector: '[data-virtual-list-item-key]',
      keyAttribute: 'data-virtual-list-item-key',
      extract: item => item.textContent ?? '',
      waitAfterStep: 0
    });
    expect(results).toEqual(['a', 'b', 'c']);
  });

  test('extract 返回 null 的条目跳过', async () => {
    document.body.innerHTML = `
      <div id="list">
        <div data-virtual-list-item-key="m1">keep</div>
        <div data-virtual-list-item-key="m2">skip</div>
      </div>`;
    const results = await crawlVirtualList<string>({
      container: document.getElementById('list')!,
      itemSelector: '[data-virtual-list-item-key]',
      keyAttribute: 'data-virtual-list-item-key',
      extract: item => (item.textContent === 'skip' ? null : item.textContent),
      waitAfterStep: 0
    });
    expect(results).toEqual(['keep']);
  });
});
