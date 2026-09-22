import '../setup';
import {
  roleFromRaw,
  extractFragmentContent,
  extractThinkingContent,
  parseDeepSeekMessages,
  getDeepSeekApiExtraction
} from '../../src/extractors/deepseek_api';

describe('parseDeepSeekMessages', () => {
  test('用户消息取 REQUEST 片段，时间戳按秒换算', () => {
    const msgs = parseDeepSeekMessages([
      { role: 'user', message_id: 1, inserted_at: 1700000000, fragments: [{ type: 'REQUEST', content: '你好' }] }
    ]);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].role).toBe('user');
    expect(msgs[0].content).toBe('你好');
    expect(msgs[0].markdownContent).toBe('你好');
    expect(msgs[0].timestamp!.getTime()).toBe(1700000000 * 1000);
  });

  test('助手消息取 RESPONSE 片段（role 大小写不敏感）', () => {
    const msgs = parseDeepSeekMessages([
      { role: 'ASSISTANT', fragments: [{ type: 'RESPONSE', content: '# 答案\n```py\nprint(1)\n```' }] }
    ]);
    expect(msgs[0].role).toBe('assistant');
    expect(msgs[0].content).toContain('# 答案');
    expect(msgs[0].content).toContain('```py');
  });

  test('TEMPLATE_RESPONSE 片段也能取到', () => {
    const msgs = parseDeepSeekMessages([
      { role: 'assistant', fragments: [{ type: 'TEMPLATE_RESPONSE', content: 'T' }] }
    ]);
    expect(msgs[0].content).toBe('T');
  });

  test('思考过程以引用块前置', () => {
    const msgs = parseDeepSeekMessages([
      {
        role: 'assistant',
        fragments: [
          { type: 'THINK', content: '先分析' },
          { type: 'THINK', content: '再回答' },
          { type: 'RESPONSE', content: '答案是 X' }
        ]
      }
    ]);
    expect(msgs[0].content).toContain('> 💭 思考过程');
    expect(msgs[0].content).toContain('> 先分析');
    expect(msgs[0].content).toContain('> 再回答');
    expect(msgs[0].content).toContain('答案是 X');
  });

  test('空内容消息跳过', () => {
    const msgs = parseDeepSeekMessages([
      { role: 'assistant', fragments: [{ type: 'TOOL_SEARCH', content: '' }] }
    ]);
    expect(msgs).toHaveLength(0);
  });

  test('工具/文件片段忽略', () => {
    expect(extractFragmentContent({ fragments: [{ type: 'FILE', content: '' }] }, ['REQUEST'])).toBe('');
    expect(extractThinkingContent({ fragments: [{ type: 'SEARCH', content: 'x' }] })).toBe('');
    expect(roleFromRaw({ role: 'user' })).toBe('user');
    expect(roleFromRaw({ role: 'Assistant' })).toBe('assistant');
  });
});

describe('getDeepSeekApiExtraction', () => {
  afterEach(() => { delete (global as any).fetch; });

  test('会话页走 history_messages 并解析 title/messages', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/a/chat/s/sess-123');
    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        code: 0,
        data: {
          biz_code: 0,
          biz_data: {
            chat_session: { title: '标题' },
            chat_messages: [
              { role: 'user', fragments: [{ type: 'REQUEST', content: 'Q' }] },
              { role: 'assistant', fragments: [{ type: 'RESPONSE', content: 'A' }] }
            ]
          }
        }
      })
    }));

    const r = await getDeepSeekApiExtraction();
    expect(r).not.toBeNull();
    expect(r!.title).toBe('标题');
    expect(r!.messages).toHaveLength(2);
    expect((global as any).fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v0/chat/history_messages?chat_session_id=sess-123'),
      expect.anything()
    );
  });

  test('分享页走 share/content', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/share/sh-1');
    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        code: 0,
        data: { biz_code: 0, biz_data: { title: 'S', messages: [{ role: 'user', fragments: [{ type: 'REQUEST', content: 'Q' }] }] } }
      })
    }));

    const r = await getDeepSeekApiExtraction();
    expect(r!.messages).toHaveLength(1);
    expect((global as any).fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v0/share/content?share_id=sh-1'),
      expect.anything()
    );
  });

  test('无 id URL 或 fetch 不存在返回 null', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/');
    delete (global as any).fetch;
    expect(await getDeepSeekApiExtraction()).toBeNull();
  });

  test('接口异常时返回 null', async () => {
    (global as any).setPageURL('https://chat.deepseek.com/a/chat/s/sess-1');
    (global as any).fetch = jest.fn(async () => { throw new Error('network'); });
    expect(await getDeepSeekApiExtraction()).toBeNull();
  });
});
