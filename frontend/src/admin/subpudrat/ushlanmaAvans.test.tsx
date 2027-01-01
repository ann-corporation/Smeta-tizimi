/** To'lov tomoni: ushlanma, qaytarish sanasi, avans va aktga to'langan summa; noma'lum 0 ga aylanmaydi, bosh pudratchi siri chizilmaydi. */
// @vitest-environment jsdom
import { AktlarKesildi } from './AktlarKesildi';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../api/supabase', () => ({ yangiOperationId: () => 'op-1' }));
import SpHisoblar from './SpHisoblar';
import HisobKitob from './HisobKitob';
import { AktUshlanma, ShartlarXulosa } from './UshlanmaAvans';
import { hisobKitobOl, type Shartlar } from './api';
import { jarayonHisobi } from './jarayonHisob';
import { sababMatni, tolovSorashYoli, xatoMatni } from './matn';

const SIR = { bp_xarajat: 7_777_771, marja: 7_777_772, k: 7_777_773 };
const shartlar: Shartlar = { retention_foiz: 5, kafolat_oy: 12, avans_zachet_foiz: null, retention_jami_qqs_siz: 45, retention_nomalum_akt: 0, qaytarish_sanasi: null, sana_sabab: 'YAKUNIY_QABUL_SANA_YOQ', avans_jami_qqs_bilan: 200, avans_soni: 1 };
const akt = { id: 7, oy: '2026-12-01', raqam: null, holat: 'qabul', taqdim_id: null, jami_qqs_siz: 900, jami_qqs_bilan: 1008, qaror_izoh: null, muddat: null,
  ushlanma: { foiz: 5, summa_qqs_siz: 45, holat: 'ushlanmoqda', qaytarish_sanasi: null, sana_sabab: 'YAKUNIY_QABUL_SANA_YOQ' }, tolangan_aktga_qqs_bilan: 300, ...SIR };
const qator = { qator_id: 11, hajm: 2, tur: 'mat', kod: 'M1', nom: 'Armatura', birlik: 't', narx: 900, birlik_narx: 900, ish_narx: 900, summa: 1800, bolalar: [] };
const javoblar: Record<string, unknown> = {
  sub_qamrovlar: { ok: true, qamrovlar: [{ id: 5, tomon: 'sp', bp_nom: 'Bosh MChJ', aloqa_id: 3, obyekt_nom: 'Maktab', usul: 'birlik', qqs_foiz: 12, holat: 'imzolangan', versiya: 1 }] },
  sub_qamrov: { ok: true, qamrov: { id: 5, tomon: 'sp', usul: 'birlik', qqs_foiz: 12, holat: 'imzolangan', versiya: 1 }, versiyalar: [{ raqam: 1, kim_tomon: 'bp', holat: 'qabul', param: { ...SIR }, qatorlar: [qator] }] },
  sub_qamrov_jarayon: { ok: true, tomon: 'sp', aktlar: [akt], tolangan: 500, tolov_sabab: null, qk: null, shartlar, ...SIR },
};
const soxta = (tanla: (b: string) => unknown) => vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ json: async () => tanla(new URL(url, 'http://x').searchParams.get('bolim') ?? '') })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const matn = () => (document.body.textContent ?? '').replace(/[\s\u00a0]/g, '');
const chiz = () => render(<MemoryRouter><SpHisoblar kid={2} /></MemoryRouter>);

describe('subpudratchi to‘lov holati', () => {
  it('ushlanma QQS siz, avans va aktga to‘langan QQS bilan — alohida yorliq; bp siri yo‘q; so‘rash havolasida summa yo‘q', async () => {
    soxta((b) => javoblar[b]);
    chiz();
    await waitFor(() => expect(screen.getByTestId('shartlar')).toBeTruthy());
    expect(screen.getByTestId('shartlar').textContent).toMatch(/5% · 45.*\(QQS siz\)/);
    expect(screen.getByTestId('shartlar').textContent).toContain('obyekt hali yakuniy qabul qilinmagan');
    expect(screen.getByTestId('shartlar').textContent).toMatch(/200.*\(QQS bilan\)/);
    expect(screen.getByTestId('akt-ushlanma').textContent).toMatch(/45.*\(QQS siz\).*300.*\(QQS bilan\)/);
    for (const x of Object.values(SIR)) expect(document.body.innerHTML.replace(/&nbsp;|[\s,.]/g, '')).not.toContain(String(x));
    const p = new URL(screen.getByTestId('tolov-sorash-5').getAttribute('href') ?? '', 'http://x');
    expect(p.pathname).toBe('/admin/murojaatlar');
    expect(Object.fromEntries(p.searchParams)).toEqual({ aloqa: '3', yangi: 'savol', yonalish: 'mendan', sarlavha: 'To‘lov holati: Maktab' });
  });
  it('eski server (yangi maydonsiz) — avvalgidek, qo‘shimcha qator yo‘q', async () => {
    const { ushlanma: _u, tolangan_aktga_qqs_bilan: _t, ...eski } = akt;
    soxta((b) => (b === 'sub_qamrov_jarayon' ? { ok: true, tomon: 'sp', aktlar: [eski], tolangan: 500, tolov_sabab: null, qk: null } : javoblar[b]));
    chiz();
    await waitFor(() => expect(matn()).toContain('sizgaqarz508'));
    expect(screen.queryByTestId('shartlar')).toBeNull(); expect(screen.queryByTestId('akt-ushlanma')).toBeNull();
  });
  it('to‘lov ochilmagan — sababi; narx ruxsati yo‘q xodim — tushunarli izoh, xato emas', async () => {
    soxta((b) => (b === 'sub_qamrov_jarayon' ? { ok: true, tomon: 'sp', aktlar: [], tolangan: null, tolov_sabab: 'RUXSAT_YOQ', qk: null, shartlar: null } : javoblar[b]));
    const r = chiz();
    await waitFor(() => expect(matn()).toContain('ruxsatbermagan'));
    r.unmount();
    soxta((b) => (b === 'sub_qamrovlar' ? javoblar[b] : { ok: false, code: 'PUL_YOPIQ', error: 'x' }));
    chiz();
    expect((await screen.findByRole('status')).textContent).toContain('ko‘rish sizga ochilmagan');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('sarlavha 200 belgidan oshmaydi', () => {
    expect(new URL(tolovSorashYoli({ aloqa_id: 1, obyekt_nom: 'x'.repeat(400) }), 'http://x').searchParams.get('sarlavha')).toHaveLength(200);
  });
});

describe('avans aktdan ayiriladi', () => {
  const hk = (a: object, s: object = {}) => ({ ...(javoblar.sub_qamrov_jarayon as object), aktlar: [{ ...akt, ...a }], shartlar: { ...shartlar, avans_zachet_foiz: 20, zachet_jami_qqs_bilan: 200, avans_qoldiq_qqs_bilan: 0, ...s } });
  const kor = async (x: object) => { soxta((b) => (b === 'sub_qamrov_jarayon' ? x : javoblar[b])); chiz(); await waitFor(() => expect(screen.getByTestId('akt-tolanadi')).toBeTruthy()); return screen.getByTestId('akt-ushlanma').textContent ?? ''; };
  it('ayirilgan avans, to‘lanadigan summa va qoldiq serverdan ko‘rsatiladi', async () => {
    const m = await kor(hk({ avans_zachet: { summa_qqs_bilan: 200, sabab: null }, tolanadi_qqs_bilan: 763, tolanadi_sabab: null }));
    expect(m).toMatch(/Avansdan: 200.*To‘lanadi: 763.*Shu aktga to‘langan: 300/);
    expect(screen.getByTestId('avans-qoldiq').textContent).toMatch(/ayirilgan avans: 200.*qoldig‘i: 0/);
  });
  it('foiz yozilmagan bo‘lsa «noma‘lum» va sababi, 0 emas; avans berilmagan bo‘lsa faqat to‘lanadi', async () => {
    const m = await kor(hk({ avans_zachet: { summa_qqs_bilan: null, sabab: 'ZACHET_FOIZ_NOMALUM' }, tolanadi_qqs_bilan: null, tolanadi_sabab: 'ZACHET_FOIZ_NOMALUM' }, { avans_zachet_foiz: null, zachet_jami_qqs_bilan: null, avans_qoldiq_qqs_bilan: null }));
    expect(m).toMatch(/Avansdan: noma‘lum \(shartnomada avansni ayirish foizi yozilmagan\).*To‘lanadi: noma‘lum/); expect(m).not.toMatch(/ZACHET|: 0/);
    cleanup();
    const y = await kor(hk({ avans_zachet: { summa_qqs_bilan: null, sabab: 'AVANS_YOQ' }, tolanadi_qqs_bilan: 963, tolanadi_sabab: null }, { avans_soni: 0 }));
    expect(y).not.toContain('Avansdan'); expect(y).toMatch(/To‘lanadi: 963/); expect(screen.queryByTestId('avans-qoldiq')).toBeNull();
  });
});

describe('shartlar matni', () => {
  const yoz = (s: Partial<Shartlar>) => { cleanup(); render(<ShartlarXulosa s={{ ...shartlar, ...s }} />); return screen.getByTestId('shartlar').textContent ?? ''; };
  it('noma‘lum — 0 emas, sababi bilan; ongli 0 — «yo‘q»', () => {
    expect(yoz({ retention_foiz: null, retention_jami_qqs_siz: null })).toContain('noma‘lum (shartnomada foiz yozilmagan)');
    expect(yoz({ retention_jami_qqs_siz: null, retention_nomalum_akt: 2 })).toContain('2 ta aktning summasi noma‘lum');
    const nol = yoz({ retention_foiz: 0, retention_jami_qqs_siz: 0, avans_soni: 0, avans_jami_qqs_bilan: null });
    expect(nol).toContain('Kafolat ushlanmasi: shartnomada yo‘q'); expect(nol).not.toContain('Ushlanma qaytadigan sana'); expect(nol).toContain('Avans: berilmagan');
    expect(yoz({ avans_soni: 1, avans_jami_qqs_bilan: null })).toContain('Avans: noma‘lum');
  });
  it('bosh pudratchi ko‘rinishi: qaytarish vaqti kelgan akt belgilanadi', async () => {
    soxta(() => ({ ...(javoblar.sub_qamrov_jarayon as object), tomon: 'bp', aktlar: [{ ...akt, tolangan_aktga_qqs_bilan: null, ushlanma: { ...akt.ushlanma, holat: 'qaytarish_vaqti' } }] }));
    const h = await hisobKitobOl(1, 5);
    if (!h.ok) throw new Error('hk');
    render(<MemoryRouter><HisobKitob kid={1} qamrovId={5} hk={h.natija} jarayon={jarayonHisobi(null, h.natija.aktlar, h.natija.tolangan)} yangila={() => {}} /></MemoryRouter>);
    expect(screen.getByTestId('akt-ushlanma').textContent).toMatch(/qaytarish vaqti kelgan.*bog‘langan to‘lov yo‘q/);
  });
});

describe('foiz almashgan akt', () => {
  it('eski foizda ushlangan pul yashirilmaydi, akt yonida o‘z foizi yoziladi', () => {
    render(<ShartlarXulosa s={{ ...shartlar, retention_foiz: 0, retention_jami_qqs_siz: 45 }} />);
    expect(screen.getByTestId('shartlar').textContent).toMatch(/shartnomada yo‘q · qabul qilingan aktlarda 45.*Ushlanma qaytadigan sana/);
    render(<AktUshlanma a={{ ...akt, avans_zachet: { foiz: 10, summa_qqs_bilan: 100, sabab: null } }} s={{ ...shartlar, retention_foiz: 8, avans_zachet_foiz: 10 }} />);
    const m = screen.getByTestId('akt-ushlanma').textContent ?? '';
    expect(m).toContain('Ushlanma (5%, akt qabul qilingandagi foiz): 45'); expect(m).toContain('Avansdan: 100');
  });
});

describe('avans muhri va kesilgan ro‘yxat', () => {
  it('qoldiq noma‘lum bo‘lsa sababi aytiladi; boshqa shartnomadagi akt o‘sha yerga yo‘llanadi', () => {
    render(<ShartlarXulosa s={{ ...shartlar, avans_zachet_foiz: 20, zachet_jami_qqs_bilan: 200, avans_qoldiq_qqs_bilan: null, avans_qoldiq_sabab: 'QAYTARIM_BOGSIZ' }} />);
    expect(screen.getByTestId('avans-qoldiq').textContent).toMatch(/200.*avans qoldig‘i: noma‘lum \(qaytarilgan pul aktga bog‘lanmagan\)/);
    render(<AktUshlanma a={{ holat: 'qabul', ushlanma: undefined, tolanadi_sabab: 'BOSHQA_SHARTNOMA' } as unknown as Parameters<typeof AktUshlanma>[0]['a']} />);
    expect(document.body.textContent).toContain('Bu akt boshqa shartnoma bo‘yicha qabul qilingan');
  });
  it('ro‘yxat kesilgan bo‘lsa aytiladi, to‘liq bo‘lsa jim', () => {
    const { rerender } = render(<AktlarKesildi korinadi={3} jami={3} />); expect(screen.queryByTestId('aktlar-kesildi')).toBeNull();
    rerender(<AktlarKesildi korinadi={1000} jami={1100} />); expect(screen.getByTestId('aktlar-kesildi').textContent).toContain('oxirgi 1000 ta akt ko‘rinmoqda, jami 1100 ta');
  });
});

it('yangi rad kodlari odam tilida, ichki kod chiqmaydi', () => {
  for (const code of ['ZANJIR_HALQA', 'ZANJIR_BERILMAYDI', 'ZANJIR_CHUQUR', 'QK_PASTGA_BERILGAN', 'QK_TAKLIF_ESKIRGAN', 'PUL_YOPIQ', 'FOIZ_SMETA_NARXI', 'QK_QABULDAN_KAM', 'QK_OCHIQ', 'QK_NARX_AKTLI', 'QK_SP_QOSHOLMAYDI']) {
    expect(xatoMatni({ code, error: 'XOM' })).not.toMatch(/XOM|[A-Z]{3,}_/);
  }
  expect(sababMatni('QK_PASTGA_BERILGAN', 60)).toBe('eng kami: 60');
});
