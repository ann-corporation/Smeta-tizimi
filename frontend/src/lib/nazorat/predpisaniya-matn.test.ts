import { describe, expect, it, vi, afterEach } from 'vitest';
import { predpisaniyaMatni } from './predpisaniya-matn';
import { nazoratQabulOl } from '../../api/t2-nazorat';

afterEach(() => vi.unstubAllGlobals());

describe('predpisaniya matni', () => {
  it('asos, chora va pozitsiyalar yoziladi, bo‘shi tushib qoladi', () => {
    expect(predpisaniyaMatni({ asos: ' KMK 1 ', chora: '', pozitsiyalar: ['E1 Beton', 'E2'], tavsif: 'x' }))
      .toBe('Основание: KMK 1\nПозиции сметы: E1 Beton; E2\nx');
  });
  it('faqat {ok:true} javobi — xato, bo‘sh ro‘yxat emas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } })));
    expect((await nazoratQabulOl(1, 2, 3)).ok).toBe(false);
  });
});
