// Group size on /book: the limit is GROUP_MAX on the web service (GET /api/book/limits).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GroupPicker, nextMembers } from '../GroupPicker';

describe('nextMembers', () => {
  it('stops adding at the limit but always lets people be removed', () => {
    expect(nextMembers(['a', 'b'], 'c', 3)).toEqual(['a', 'b', 'c']);
    expect(nextMembers(['a', 'b', 'c'], 'd', 3)).toEqual(['a', 'b', 'c']);
    expect(nextMembers(['a', 'b', 'c'], 'b', 3)).toEqual(['a', 'c']);
  });
  it('caps nothing until the limit is known (the service still refuses a group that is too big)', () => {
    const many = Array.from({ length: 30 }, (_, i) => 'u' + i);
    expect(nextMembers(many, 'x', null)).toHaveLength(31);
  });
});

describe('GroupPicker before the limit arrives', () => {
  it('shows the count without a cap and leaves every box enabled', () => {
    const html = renderToStaticMarkup(
      <GroupPicker user="A" travellers={[{ id: 'A', name: 'Asha', ready: true, problems: '' }, { id: 'B', name: 'Ben', ready: true, problems: '' }]}
        members={['A']} onMembers={() => undefined} />,
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('1 selected');
    expect(html).not.toContain('of up to');
    expect(html).not.toMatch(/<input[^>]*disabled/);
  });
});

describe('getLimits', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('asks the web service once, and again after a failure', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(new Response(JSON.stringify({ group_max: 12 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    const { getLimits } = await import('../../../services/book');
    await expect(getLimits()).rejects.toBeTruthy();
    expect(await getLimits()).toEqual({ group_max: 12 });
    expect(await getLimits()).toEqual({ group_max: 12 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/book/limits');
  });
});
