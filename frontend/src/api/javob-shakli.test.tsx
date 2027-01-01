/**
 * Holat sahifasi qulashi (2026-12-31): server `{ok:true, qatorlar:[]}` qaytarsa `qatlam.asl.paket` render ichida
 * «Cannot read properties of undefined (reading 'paket')» bo'lib butun sahifani qulatardi. Endi o'qish chegarasida ushlanadi:
 * ekran bor «o'qilmadi» holatini ko'rsatadi. To'g'ri shakl (narxsiz, `paket: null`) avvalgidek o'tadi.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { shaklXatosi } from './javob-shakli';
import { ozgarishlarOl, smetaOzgarishQatlamOl } from './t2-ozgarish';

vi.mock('../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'yuklanmoqda', hisobla: () => null, retry: () => undefined, koef: null, podval: null }) }));
import { SmetaOzgarishQatlam } from '../components/smeta-hujjat/SmetaOzgarishQatlam';
import { SmetaAnatomiya } from '../components/smeta-hujjat/SmetaAnatomiya';

const TOGRI = {
  ok: true, obyekt_id: 1,
  asl: { paket: null, ustamasiz: 1000, narxsiz_soni: 2 }, joriy: { paket: null, ustamasiz: 1000 },
  ozgarish: {
    ustamasiz: 0, ustamali: null, qqs_bilan: null, qoshimcha: 0, zamena_summa: 0, almashtirilgan_summa: 0, zamena_farq: 0, bajarilmadi: 0,
    narx_farqi: null, narx_farqi_izoh: '', avvalgi_jami: 1000, ikki_marta_sanalgan: 0, invariant_ok: true, kesim: { qoshimcha: [], zamena: [], bajarilmadi: [] },
  },
  qoshimcha: { soni: 0, summa: 0, narxsiz_soni: 0, asossiz_soni: 0, qisqartirildi: false, qatorlar: [] },
  zamena: { soni: 0, zamena_summa: 0, almashtirilgan_summa: 0, farq: 0, narxsiz_soni: 0, noaniq_soni: 0, asossiz_soni: 0, qisqartirildi: false, qatorlar: [] },
  bajarilmadi: { soni: 0, summa: 0, narxsiz_soni: 0, qatorlar: [] },
};
const server = (natija: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija }), { status: 200, headers: { 'content-type': 'application/json' } })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('shaklXatosi', () => {
  it('to‘g‘ri shakl — null; yetishmagan yo‘l nomi qaytadi; null qiymat obyekt/ro‘yxat emas', () => {
    expect(shaklXatosi({ a: { b: [] } }, { a: 'obyekt', 'a.b': 'royxat' })).toBeNull();
    expect(shaklXatosi({ a: {} }, { a: 'obyekt', 'a.b': 'royxat' })).toBe('a.b');
    expect(shaklXatosi({ a: null }, { a: 'obyekt' })).toBe('a');
    expect(shaklXatosi({ a: [] }, { a: 'obyekt' })).toBe('a');
    for (const v of [null, undefined, [], 'x', 5]) expect(shaklXatosi(v, {})).toBe('.');
  });
});

describe('smeta o‘zgarish qatlami — javob shakli', () => {
  const NOTOGRI: [string, unknown][] = [
    ['bo‘sh ro‘yxat javobi', { ok: true, qatorlar: [] }], ['yolg‘iz ok', { ok: true }], ['asl yo‘q', { ...TOGRI, asl: undefined }],
    ['kesim yo‘q', { ...TOGRI, ozgarish: { ...TOGRI.ozgarish, kesim: undefined } }], ['ro‘yxat null', { ...TOGRI, zamena: { ...TOGRI.zamena, qatorlar: null } }],
  ];
  it.each(NOTOGRI)('%s → ok:false (nol emas, qulash emas)', async (_n, natija) => {
    server(natija);
    expect(await smetaOzgarishQatlamOl(1)).toEqual({ ok: false, error: 'SMETA_OZGARISH_JAVOB_SHAKLI' });
    expect((await ozgarishlarOl([1])).has(1)).toBe(false);
  });
  it('to‘g‘ri javob o‘zgarmaydi: paket null (noma’lum) — xato emas', async () => {
    server(TOGRI);
    expect(await smetaOzgarishQatlamOl(1)).toEqual({ ok: true, natija: TOGRI });
  });
  it('«O‘zgarishlar» paneli qulamaydi — «o‘qilmadi» deydi', async () => {
    server({ ok: true, qatorlar: [] });
    render(<SmetaOzgarishQatlam obyektId={1} />);
    expect((await screen.findByTestId('smeta-ozgarish-xato')).textContent).toContain('o‘qilmadi');
  });
  it('Holatdagi «Smeta» kartasi qulamaydi: asl smeta daraxtdan, o‘zgarishlar haqida belgi bilan', async () => {
    server({ ok: true, qatorlar: [] });
    const barg = { id: 2, name: 'TEST ISH', type: 'ish', kat: 'МАТ', smeta: 100, stFakt: 0, stF2: 0, stOst: 100, children: [] };
    const r = render(<SmetaAnatomiya obyektId={1} tree={[{ id: 1, name: 'TEST BOLIM', type: 'rz', smeta: 100, stFakt: 0, stF2: 0, stOst: 100, children: [barg] }] as never} />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((ok) => setTimeout(ok, 30));
    expect(r.container.textContent).toContain('faqat asl smeta ko‘rsatilgan');
  });
});
