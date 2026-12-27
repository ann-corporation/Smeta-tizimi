import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ ol: vi.fn() }));
vi.mock('../../api/supabase', () => ({ sbT2ObyektlarOlKomp: api.ol }));

import { tezSavolJavob, tezSavolTani, type TezKontekst } from './tez-savol';

const K: TezKontekst = { kompaniyaId: 3, ruxsatlar: ['project.read'], obyektSoni: null };

describe('obyekt soni va ro‘yxati (bepul)', () => {
  it.each(['Nechta obyektim bor?', 'obyektlarim soni qancha', 'nechta ob’yekt bor?', 'Нечта объектим бор?', 'Сколько у меня объектов?', 'qancha obyekt bormi?'])('soni: %s', (s) => {
    expect(tezSavolTani(s)).toEqual({ tur: 'obyekt' });
  });
  it.each(['Qaysi obyektlarim bor?', 'obyektlar ro‘yxati', 'obyektlarimni ko‘rsat', 'объектлар рўйхати', 'список объектов', 'Мои объекты покажи'])('ro‘yxat: %s', (s) => {
    expect(tezSavolTani(s)).toEqual({ tur: 'obyekt', royxat: true });
  });
  it.each(['obyekt qo‘sh', 'Yunusobod obyekti qancha?', 'obyektim haqida xat yozib ber'])('tanilmaydi: %s', (s) => {
    expect(tezSavolTani(s)).toBeNull();
  });
  it('chat ro‘yxatni hali yuklamagan bo‘lsa ham server manbasidan sanaydi', async () => {
    api.ol.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, nom: 'Sinov A' }, { id: 2, nom: 'Sinov B' }] });
    expect((await tezSavolJavob({ tur: 'obyekt' }, K)).matn).toContain('**2**');
    expect((await tezSavolJavob({ tur: 'obyekt', royxat: true }, K)).matn).toContain('- Sinov B');
  });
});
