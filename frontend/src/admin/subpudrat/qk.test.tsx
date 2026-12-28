/**
 * Qo'shimcha kelishuv va hisob-kitob: raqamlar (qo'lda hisoblangan), bazadan takliflar, {ok:true} shakli va
 * subpudratchi ko'rinishida bosh pudratchi siri yo'qligi.
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Quruvchi SP' } }) }));
const daraxtOl = vi.hoisted(() => vi.fn(async () => ({ ok: true, qatorlar: [] })));
vi.mock('../../api/supabase', () => ({ sbT2DaraxtOl: daraxtOl, sbT2AktReestrOl: async () => ({ ok: true, qatorlar: [] }), yangiOperationId: () => 'op-1' }));
vi.mock('../../api/t2-sub', () => ({ subAktlarOl: async () => ({ ok: true, natija: { aktlar: [] } }) }));
vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'tayyor', hisobla: () => null, koef: null, retry: () => {} }) }));

import Kelishuv from './Kelishuv';
import { hisobKitobOl, muddatSaqla, qkJavob, qkYubor, rekvizitOl, shartnomaBogla, xarajatSaqla } from './api';
import { jarayonHisobi, jarayonlarJami } from './jarayonHisob';
import { muddatTaklifi, smetaFarqi } from './tavsiya';
import { daraxtQur } from './daraxt';

const akt = (id: number, holat: string, summa: number | null, qoshimcha: Record<string, unknown> = {}) => ({
  id, oy: '2026-12-01', raqam: null, holat, taqdim_id: null, jami_qqs_siz: null, jami_qqs_bilan: summa, qaror_izoh: null, muddat: null, ...qoshimcha,
});

describe('hisob-kitob raqamlari', () => {
  it('yuborilgan = ko‘rilayotgan + qabul; qarz = qabul − to‘langan; qaytarilgan sanalmaydi', () => {
    const j = jarayonHisobi(1000, [akt(1, 'qabul', 300.1), akt(2, 'yuborilgan', 200.2), akt(3, 'tuzatish', 999)], 100);
    expect(j).toEqual({ ajratilgan: 1000, yuborilgan: 500.3, qabul: 300.1, tolangan: 100, qarz: 200.1 });
    expect(jarayonlarJami([j, j]).qarz).toBe(400.2);
  });
  it('noma’lum summa yoki to‘lov 0 ga aylanmaydi', () => {
    expect(jarayonHisobi(1000, [akt(1, 'qabul', null)], 5).qarz).toBeNull();
    expect(jarayonHisobi(1000, [akt(1, 'qabul', 10)], null)).toMatchObject({ tolangan: null, qarz: null });
  });
  it('muddat faqat tarixdan taklif qilinadi', () => {
    const oldingi = akt(1, 'qabul', 1, { oy: '2026-11-01', muddat: '2026-11-16' });
    expect(muddatTaklifi([oldingi, akt(2, 'qabul', 1)], { id: 2, oy: '2026-12-01' })).toBe('2026-12-16');
    expect(muddatTaklifi([akt(2, 'qabul', 1)], { id: 2, oy: '2026-12-01' })).toBeNull();
  });
  it('smeta o‘zgargani: kamaygan hajm va yo‘qolgan qator', () => {
    const d = daraxtQur([{ id: 1, ota_id: null, tur: 'mat', kod: null, nom: 'A', birlik: 'm', hajm: 5, narx: 1, summa: 5, norma: null, kat: null, tartib: 1 }] as never);
    expect(smetaFarqi(d, [{ qator_id: 1, nom: 'A', hajm: 8 }, { qator_id: 2, nom: 'B', hajm: 1 }])).toEqual([
      { qator_id: 1, nom: 'A', kelishilgan: 8, smeta: 5 }, { qator_id: 2, nom: 'B', kelishilgan: 1, smeta: null },
    ]);
    expect(smetaFarqi(d, [{ qator_id: 1, nom: 'A', hajm: 5 }])).toEqual([]);
  });
});

/* BP siri sifatida tanib olinadigan sonlar. */
const SIR = { bp_xarajat: 7_777_771, marja: 7_777_772, bp_narx: 7_777_773 };
const qator = (narx: number) => ({ qator_id: 11, hajm: 2, bolim: null, tur: 'mat', kod: 'M1', nom: 'Armatura', birlik: 't', kat: 'МАТ', transport_usul: null, narx, birlik_narx: narx, ish_narx: narx, summa: narx * 2, bolalar: [] });
const javoblar: Record<string, unknown> = {
  sub_qamrov: {
    ok: true,
    qamrov: { id: 5, tomon: 'sp', usul: 'birlik', qqs_foiz: 12, holat: 'imzolangan', versiya: 1, obyekt_id: 100, obyekt_nom: 'Maktab', oyna_obyekt_id: null },
    versiyalar: [
      { raqam: 1, kim_tomon: 'bp', holat: 'qabul', param: {}, qatorlar: [qator(900)], izoh: null, vaqt: null },
      { raqam: 2, kim_tomon: 'bp', holat: 'yuborilgan', param: {}, qatorlar: [qator(1000)], izoh: 'narx oshdi', vaqt: null },
    ],
  },
  sub_qamrovlar: { ok: true, qamrovlar: [] },
  sub_qamrov_jarayon: { ok: true, tomon: 'sp', aktlar: [akt(7, 'qabul', 1008)], tolangan: 500, tolov_sabab: null, qk: { raqam: 2, kim_tomon: 'bp' }, ...SIR },
};
const soxtaFetch = (tanla: (bolim: string) => unknown) => {
  const f = vi.fn(async (url: string) => ({ json: async () => tanla(new URL(url, 'http://x').searchParams.get('bolim') ?? '') }));
  vi.stubGlobal('fetch', f);
  return f;
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); daraxtOl.mockClear(); });
const chiz = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Kelishuv /></MemoryRouter>);
const raqamlar = () => document.body.innerHTML.replace(/&nbsp;|[\s,.]/g, '');

describe('subpudratchi: imzolangan kelishuv', () => {
  it('qo‘shimcha kelishuv farqi va qarz ko‘rinadi, bosh pudratchi siri yo‘q', async () => {
    soxtaFetch((b) => javoblar[b]);
    chiz('/admin/subpudratchi?bolim=kelishuv&id=5');
    await waitFor(() => expect(screen.getByTestId('qk-kutayotgan')).toBeTruthy());
    expect(screen.getByTestId('hisob-kitob')).toBeTruthy();
    expect(raqamlar()).toContain('2240'); // keyin, QQS bilan: 1000 x 2 x 1,12
    expect(raqamlar()).toContain('508'); // qarz: 1008 - 500
    for (const x of Object.values(SIR)) expect(raqamlar()).not.toContain(String(x));
    expect(screen.queryByTestId('bp-marja')).toBeNull();
    expect(screen.queryByTestId('smeta-farqi')).toBeNull();
    expect(daraxtOl).not.toHaveBeenCalled();
  });
  it('server yangi funksiyani bilmasa sabab ko‘rsatiladi, qolgani ishlaydi', async () => {
    soxtaFetch((b) => (b === 'sub_qamrov_jarayon' ? { ok: false, code: 'FUNKSIYA_YOQ' } : javoblar[b]));
    chiz('/admin/subpudratchi?bolim=kelishuv&id=5');
    await waitFor(() => expect(screen.getByText(/serverda hali yoqilmagan/)).toBeTruthy());
    expect(screen.queryByTestId('hisob-kitob')).toBeNull();
    expect(screen.getByTestId('versiya-1')).toBeTruthy();
  });
  it('server javobi faqat {ok:true} — SHAKL xatosi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ ok: true }) })));
    const hammasi = await Promise.all([
      hisobKitobOl(2, 5), rekvizitOl(2, 5), qkYubor(2, { id: 5, versiya: 1, qatorlar: [], operationId: 'o' }), qkJavob(2, { id: 5, raqam: 2, javob: 'rad' }),
      muddatSaqla(2, 1, null), xarajatSaqla(2, 5, 1), shartnomaBogla(2, 5, 1),
    ]);
    expect(hammasi.map((r) => (r.ok ? 'ok' : r.code))).toEqual(Array(7).fill('SHAKL'));
  });
});
