import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OgirXato } from '../lib/og-ir-rpc-navbat';
import type { F2Qator } from '../lib/f2-tayyor';
import { F2NarxSignali } from '../components/taminot-nazorat/F2NarxSignali';

const kesh = vi.hoisted(() => vi.fn());
vi.mock('./t2-pul-va-zarar', async (asl) => ({ ...(await asl<object>()), keshOl: kesh }));
import { f2NarxOl, materialOl, taminotOl, xulosaXatosi, yopilganOl } from './t2-taminot-xulosa';

beforeEach(() => { kesh.mockReset(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const real = { narx: 100, sana: '2026-11-02', taminotchi: 'Alfa Snab', manba: 'kirim', nds: 'siz', ishonch: 'kuzatilgan', hujjat: null };
const SATR = { kalit: '1', ref: 7, nomi: 'Sement', birligi: 'tn', hajm: 2, narx: 80, real, foiz: -20, zarar: 40, obyektId: null, akt: '7' };
const NATIJA = { ok: true, narxBor: true, arzon: [SATR], qimmat: [], zarar: 40, foyda: null, tekshirildi: 3, nomalum: 1 };

describe('ta’minot xulosasi: server javobi tekshiriladi', () => {
  it('faqat {ok:true} (yoki chala) javob — xato, 0 yoki bo‘sh ro‘yxat emas', async () => {
    for (const j of [{ ok: true }, null, [], { ok: true, arzon: null }, { ok: true, materiallar: [], taminotchilar: [] }, { ok: true, material: {} }]) {
      kesh.mockResolvedValue(j);
      for (const f of [() => taminotOl(1, '12', null), () => materialOl(1, 'a|b', '12', null, []), () => yopilganOl(1, null), () => f2NarxOl(1, '2026-12', [])]) await expect(f()).rejects.toMatchObject({ code: 'SHAKL' });
    }
  });
  it('material topilmasa va funksiya yoqilmagan bo‘lsa sababi aytiladi', async () => {
    kesh.mockResolvedValue({ ok: false, code: 'TOPILMADI' }); await expect(materialOl(1, 'a|b', '12', null, [])).rejects.toMatchObject({ code: 'TOPILMADI' });
    expect(xulosaXatosi(new OgirXato('x', 'FUNKSIYA_YOQ'))).toContain('serverda hali yoqilmagan'); expect(xulosaXatosi(new Error('Ruxsat yo‘q'))).toBe('Ruxsat yo‘q');
  });
  it('argumentlar: obyekt va katalog faqat bo‘lsa yuboriladi', async () => {
    kesh.mockResolvedValue({}); await taminotOl(1, '3', null).catch(() => 0); await materialOl(1, 'a|b', '12', 5, [{ narx: 1, chorak: '2026-Q1' }]).catch(() => 0);
    expect(kesh.mock.calls).toEqual([['t2_kesh_pul_taminot_v1', 1, { davr: '3' }], ['t2_kesh_pul_taminot_material_v1', 1, { kalit: 'a|b', davr: '12', obyekt_id: 5, katalog: [{ narx: 1, chorak: '2026-Q1' }] }]]);
  });
});

const q = (x: Partial<F2Qator>) => ({ id: 7, nom: 'Sement', birlik: 'tn', hajm: 2, narx: 80, tur: 'rs', kat: 'МАТ', narxsiz: false, xato: null, ...x }) as F2Qator;
const kut = () => act(async () => { await vi.advanceTimersByTimeAsync(900); });
describe('F-2 narx signali serverdan', () => {
  it('tahrir tinchigach bitta so‘rov; ish haqi, narxsiz va nol hajm yuborilmaydi; server raqami ko‘rinadi', async () => {
    kesh.mockResolvedValue(NATIJA);
    const chiz = (hajm: number) => <F2NarxSignali kompaniyaId={1} oy="2026-12-01" qatorlar={[q({ hajm }), q({ id: 8, kat: 'ЧЕЛ' }), q({ id: 9, narxsiz: true }), q({ id: 10, hajm: 0 })]} onOtish={() => undefined} />;
    const { rerender } = render(chiz(1)); await act(async () => { await vi.advanceTimersByTimeAsync(300); }); rerender(chiz(2)); await kut();
    expect(kesh.mock.calls).toEqual([['t2_kesh_pul_f2_narx_v1', 1, { oy: '2026-12', qatorlar: [{ ref: 7, nomi: 'Sement', birligi: 'tn', hajm: 2, narx: 80, tur: 'rs', kat: 'МАТ' }] }]]);
    expect(screen.getByTestId('f2-narx-signali').textContent).toMatch(/1 ta material kirim narxidan arzon yopilyapti: 40/);
  });
  it('material yo‘q — so‘rov yo‘q; xato, solishtiradigan narx yo‘q yoki begona shakl — ko‘rinmaydi', async () => {
    render(<F2NarxSignali kompaniyaId={1} oy="2026-12-01" qatorlar={[q({ kat: 'ЧЕЛ' })]} onOtish={() => undefined} />); await kut(); expect(kesh).not.toHaveBeenCalled();
    for (const j of [Promise.reject(new OgirXato('x', 'FUNKSIYA_YOQ')), Promise.resolve({ ok: true }), Promise.resolve({ ...NATIJA, arzon: [], tekshirildi: 0 })]) {
      cleanup(); j.catch(() => 0); kesh.mockReturnValue(j); render(<F2NarxSignali kompaniyaId={1} oy="2026-12-01" qatorlar={[q({})]} onOtish={() => undefined} />); await kut();
      expect(screen.queryByTestId('f2-narx-signali')).toBeNull();
    }
  });
});
