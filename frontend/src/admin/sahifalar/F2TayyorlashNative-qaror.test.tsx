import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { T2Qator } from '../../api/supabase';

const m = vi.hoisted(() => ({ yarat: vi.fn(), toast: vi.fn(), yangila: vi.fn(), oqi: vi.fn(), belgila: vi.fn(), baj: [] as unknown[], reestr: vi.fn(), tasdiq: vi.fn(async () => true), komp: { joriy: { id: 1 } as Record<string, unknown>, superadmin: false } }));
const q = (o: Partial<T2Qator> & { id: number; tur: string; norma?: number | null }): T2Qator => ({
  obyekt_id: 8, obyekt: null, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: o.id, kod: null, nom: `q${o.id}`, birlik: 'м3',
  hajm: null, narx: null, summa: null, kat: null, narx_usul: null, qoshimcha: false, zamena: false,
  d1: null, d2: null, d3: null, xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, ...o,
} as T2Qator);
const rows = [
  q({ id: 1, tur: 'rz', nom: 'Poydevor' }),
  q({ id: 2, tur: 'bl', ota_id: 1, kod: 'Е6-1', nom: 'Beton quyish', hajm: 10 }),
  q({ id: 3, tur: 'rs', ota_id: 2, kat: 'ЧЕЛ', nom: 'Ishchi', norma: 2, narx: 25000 }),
  q({ id: 4, tur: 'rs', ota_id: 2, kat: 'МАШ', nom: 'Kran', norma: 0.5, narx: null }),
  q({ id: 5, tur: 'rz', nom: 'Devor' }),
  q({ id: 6, tur: 'bl', ota_id: 5, nom: 'G‘isht terish', hajm: 4 }),
];
const holat = [
  { qator_id: 2, tur: 'bl', nom: 'Beton quyish', f2_mumkin_hajm: 6, f2_hajm: 0, smeta_hajm: 10 },
  { qator_id: 3, tur: 'rs', nom: 'Ishchi', kat: 'ЧЕЛ', f2_mumkin_hajm: 12 },
  { qator_id: 4, tur: 'rs', nom: 'Kran', kat: 'МАШ', f2_mumkin_hajm: 3 },
  { qator_id: 6, tur: 'bl', nom: 'G‘isht terish', f2_mumkin_hajm: 4 },
];

/* Yuk ostida (CI) waitFor ning standart 1 s chegarasi mantiq xatosi bo'lmagan testlarni yiqitardi: kutish chegarasi 5 s (testlar tezligiga ta'sir qilmaydi). */
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../api/supabase', () => ({
  sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 8, nom: 'Ko‘l' }, { id: 9, nom: 'Ikkinchi' }] })),
  sbT2DaraxtOl: vi.fn(async () => ({ ok: true, qatorlar: rows })),
  sbT2AktYaratV2: m.yarat,
  sbT2F2QoralamaYangila: m.yangila,
  sbOqi: m.oqi,
  sbT2AktReestrOl: m.reestr,
  yangiOperationId: () => '00000000-0000-4000-8000-000000000001',
}));
// Token daftari: sarf muvaffaqiyatli — amal bajariladi (token mantig'i t2-token/f2-yacheyka testlarida).
vi.mock('../../api/t2-token', () => ({ tokenBilan: vi.fn(async (_p: unknown, ish: () => Promise<unknown>) => { try { return { ok: true, natija: await ish(), sarflandi: 1 }; } catch (e) { return { ok: false, xabar: (e as Error).message }; } }) }));
vi.mock('../../api/t2-fakt', () => ({ sbQatorHolatOl: vi.fn(async () => ({ ok: true, qatorlar: holat })), sbF2QoralamaHajmlar: vi.fn(async () => ({ ok: true, hajm: new Map(), aktSoni: 0 })) }));
vi.mock('../../api/t2-narx-protokol', async (asl) => ({ ...(await asl<typeof import('../../api/t2-narx-protokol')>()), narxProtokolQatorlariOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-aosr', () => ({ sbAosrCoverageOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
// «Bajarilmaydi» qatlami (ishdan chiqarilgan resurslar): ro'yxat m.baj dan; belgilash — m.belgila.
vi.mock('../../api/t2-bajarilmadi', async (asl) => ({ ...(await asl<typeof import('../../api/t2-bajarilmadi')>()),
  bajarilmadiRoyxatOl: vi.fn(async () => ({ ok: true, qatorlar: m.baj })), bajarilmadiBelgila: m.belgila, bajarilmadiBekor: vi.fn() }));
vi.mock('../../api/t2-shartnoma-liniya', () => ({ shartnomaLiniyaOl: vi.fn(async () => ({ ok: true, natija: {
  loyihalar: [], rollar: [], turlar: [],
  obyektlar: [{ id: 8, nom: 'Ko‘l', loyiha_id: 1, asosiy_shartnoma_id: 45 }],
  shartnomalar: [
    { id: 45, loyiha_id: 1, raqam: '45', nom: 'Bosh pudrat', turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1,
      tomonlar: [{ rol: 'Buyurtmachi', nom: 'Дирекция', inn: null }, { rol: 'Pudratchi', nom: 'ООО «NTB»', inn: null }], obyektlar: [8] },
    { id: 46, loyiha_id: 1, raqam: '46', nom: 'Subpudrat', turi: 'Subpudrat', asosiy: false, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1,
      tomonlar: [{ rol: 'Subpudratchi', nom: 'ООО «Суб»', inn: null }], obyektlar: [8] },
  ],
} })) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => m.komp }));
vi.mock('./F2StornoOyna', () => ({ F2StornoOyna: (p: { akt: { id: number }; onYaratildi?: (id: number) => void }) => <button type="button" onClick={() => p.onYaratildi?.(555)}>storno-oyna-{p.akt.id}</button> }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: null }, setObjectId: vi.fn() }) }));
vi.mock('../../umumiy/hujjat/HujjatTomonlari', () => ({ useHujjatTomonlari: () => [{}, vi.fn()], HujjatTomonlariPanel: () => null }));
vi.mock('../../umumiy/hujjat/HujjatKorinish', () => ({ useHujjatKorinish: () => ({ oyna: null, ochish: vi.fn() }) }));

import { F2TayyorlashNative } from './F2TayyorlashNative';

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); m.komp.joriy = { id: 1 }; m.komp.superadmin = false; });
// sbOqi sukut: bo'sh, lekin MUVAFFAQIYATLI javob (o'qilmagan ro'yxat endi jim bo'sh emas — sabab bo'lib saqlashni to'xtatadi).
beforeEach(() => { m.oqi.mockReset(); m.oqi.mockImplementation(async () => ({ ok: true, qatorlar: [] })); });
const Joy = () => <output data-testid="joy">{useLocation().search}</output>;
const ochish = () => render(<MemoryRouter initialEntries={['/admin/f2-tayyorlash?obyekt=8']}><F2TayyorlashNative /><Joy /></MemoryRouter>);

/* 20270212014400 radlari: shu oyda F-2 bor (mavjudini ochish) va ortiqcha minus. Mock'lar F2TayyorlashNative.test.tsx dagidek. */
const saqla = async () => {
  ochish();
  await screen.findByLabelText('F2 hajmi: Beton quyish');
  fireEvent.click(screen.getAllByRole('button', { name: '100%' })[0]);
  fireEvent.change(screen.getByLabelText('F2 raqami'), { target: { value: '7' } });
  const tugma = screen.getByRole('button', { name: /F2 qoralama yaratish/ }) as HTMLButtonElement;
  await waitFor(() => expect(tugma.disabled).toBe(false));
  fireEvent.click(tugma);
  await waitFor(() => expect(m.yarat).toHaveBeenCalledTimes(1));
};
const xabar = async (matn: string) => {
  await waitFor(() => expect(m.toast.mock.calls.some((c) => String(c[0]).includes(matn))).toBe(true));
  return m.toast.mock.calls.find((c) => String(c[0]).includes(matn))!;
};

describe('F2 tayyorlash — server radlari (Q-F2, Q-F4)', () => {
  it('shu oyda F-2 bor: raqami aytiladi va «ochish» shu aktni ochadi', async () => {
    m.yarat.mockResolvedValue({ ok: false, code: 'F2_OY_HUJJAT_BOR', xabar: 's', mavjud_akt_id: 4, mavjud: { akt_id: 4, raqam: 'R-10', oy: '2026-12' } });
    await saqla();
    const c = await xabar('№R-10, akt #4');
    expect(c[1]).toBe('danger'); expect(c[4].label).toBe('Mavjud F-2 ni ochish');
    act(() => c[4].onClick());
    const p = new URLSearchParams(screen.getByTestId('joy').textContent ?? '');
    expect([p.get('obyekt'), p.get('akt')]).toEqual(['8', '4']);
  });
  it('id kelmasa — tugmasiz xabar', async () => {
    m.yarat.mockResolvedValue({ ok: false, code: 'F2_OY_HUJJAT_BOR' });
    await saqla();
    expect((await xabar('F-2 allaqachon bor'))[4]).toBeUndefined();
  });
  it('ortiqcha minus: ish nomi, so‘ralgan va tasdiqlangan hajm', async () => {
    m.yarat.mockResolvedValue({ ok: false, code: 'F2_MANFIY_ORTIQ', qatorlar: [{ qator_id: 2, tartib: 1, soralgan: -3, mavjud: 2 }] });
    await saqla();
    await xabar('«Beton quyish» — so‘ralgan -3, ilgari tasdiqlangan F-2 hajmi 2');
  });
  it('faqat {ok:true} — avvalgidek yaratildi', async () => {
    m.yarat.mockResolvedValue({ ok: true });
    await saqla();
    await xabar('F2 qoralama yaratildi');
  });
});
