// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const yoz = vi.hoisted(() => vi.fn());
const bz = vi.hoisted(() => ({ bzKabinet: vi.fn(), bzElonSaqla: vi.fn(), bzElonHolat: vi.fn() }));
const profil = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-bozor', async (a) => ({ ...(await a<typeof import('../../api/t2-bozor')>()), ...bz }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/supabase', async (a) => ({ ...(await a<typeof import('../../api/supabase')>()), yozAmali: yoz }));
vi.mock('../../api/kompaniya-profil-yuklovchi', () => ({ kompaniyaProfilOl: profil }));
const PROFIL = { nom: 'Beton', toliq_nom: '«Beton» MChJ', inn: '300000001', bank: 'Sinov bank', hisob_raqam: '20208000000000000001', mfo: '00000', manzil: 'Navoiy', telefon: null };

import { praysOl, praysSaqla, rekvizitOl, qabulQarziOl, YET_TAYYOR_EMAS } from '../../api/t2-yetkazuvchi';
import { praysAjrat } from '../../lib/yetkazuvchi/prays';
import { PraysList } from './PraysList';
import { buyurtmaYuk } from '../../../functions/_shared/buyurtma-yuk';
import { muhitTanla } from '../logistika/LogistikaMarkazi';
import { RasmiyHujjat } from '../../components/buyurtma/RasmiyHujjat';
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import { hisobQatorlari } from '../../lib/yetkazuvchi/hisob-qatorlari';
import { qabulJuft } from '../../lib/yetkazuvchi/solishtirma';
import { pulJuft } from '../../lib/tender/pul';
import { qatorSumma, yigindi2Qatiy } from '../../lib/hisob-yadro';

beforeEach(() => { profil.mockReset().mockResolvedValue(PROFIL); Object.values(bz).forEach((f) => f.mockReset()); });
afterEach(() => { cleanup(); yoz.mockReset(); vi.unstubAllGlobals(); });

describe('prays-list: Excel’dan qo‘yish', () => {
  it('Tab ustunlari, sarlavha tashlanadi, bo‘sh — null, manfiy — qator xatosi', () => {
    const s = praysAjrat('Nomi\tBirlik\tNarx\nSement M400\tт\t1 150 000,50\t12\t40\tfranko-obyekt\nQum\tм3\t\nArmatura\tт\t-5');
    expect(s[0].qator).toEqual({ nom: 'Sement M400', birlik: 'т', narx: 1150000.5, qqs_foiz: 12, zaxira: 40, yetkazish: 'franko-obyekt' });
    expect(s[1].qator?.narx).toBeNull();
    expect(s[2]).toMatchObject({ qator: null, xato: 'Manfiy son bo‘lmaydi' });
  });
});

describe('prays-list: qisman ustunlar', () => {
  it('faqat nom, birlik va narx qo‘yilsa boshqa ustunlar yuborilmaydi (bazada o‘chmaydi)', () => {
    const [s] = praysAjrat('Sement M400\tт\t1150000');
    expect(Object.keys(s.qator!).sort()).toEqual(['birlik', 'narx', 'nom']);
    const r = buyurtmaYuk('buyurtma_prays_saqla_v1', { kompaniya_id: 7, operation_id: '11111111-1111-4111-8111-111111111111', qatorlar: [s.qator] }, 71);
    expect(r.ok && Object.keys((r.yuk.p_qatorlar as Array<Record<string, unknown>>)[0]).sort()).toEqual(['birlik', 'narx', 'nom', 'ochir']);
  });
  it('bo‘sh katak yuboriladi: noma’lum (null)', () => {
    expect(praysAjrat('Qum\tм3\t\t\t')[0].qator).toEqual({ nom: 'Qum', birlik: 'м3', narx: null, qqs_foiz: null, zaxira: null });
  });
  it('«985,000» va «1.150» jim 985 yoki 1,15 bo‘lib saqlanmaydi', () => {
    for (const x of ['985,000', '1.150']) expect(praysAjrat(`Qum\tм3\t${x}`)[0]).toMatchObject({ qator: null, xato: expect.stringContaining('noaniq') });
  });
});

describe('server chaqiruvlari migratsiya imzosiga mos', () => {
  const sql = readFileSync(resolve(__dirname, '../../../../supabase/migrations/20270302230000_t2_yet_ish_joyi_v1.sql'), 'utf8');
  const argumentlar = (fn: string) => (sql.match(new RegExp(`function public\\.${fn}\\(([^)]*)\\)`))?.[1] ?? '').split(',').map((x) => x.trim().split(' ')[0]).sort();
  const op = '11111111-1111-4111-8111-111111111111';
  it('o‘qishlar /api/sb ga migratsiya argumentlariga mos nom bilan boradi', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify({ ok: true, natija: { ok: true, qatorlar: [] } })));
    vi.stubGlobal('fetch', f);
    await praysOl(7); await qabulQarziOl(7); await rekvizitOl(7, 4);
    const tanalar = f.mock.calls.map((c) => JSON.parse(String(c[1].body)) as Record<string, unknown>);
    vi.unstubAllGlobals();
    for (const b of tanalar) expect(argumentlar(`t2_${String(b.soro)}`)).toEqual(Object.keys(b).filter((k) => k !== 'soro').map((k) => `p_${k}`).concat('p_actor_id').sort());
  });
  it.each([
    ['buyurtma_prays_saqla_v1', 't2_yet_prays_saqla_v1', { operation_id: op, qatorlar: [{ nom: 'Qum', birlik: 'м3' }] }],
  ])('%s', (amal, fn, tana) => {
    const r = buyurtmaYuk(amal, { kompaniya_id: 7, ...tana }, 71);
    expect(r.ok && Object.keys(r.yuk).sort()).toEqual(argumentlar(fn));
  });
  it('ekran o‘qiydigan har maydon migratsiya javobida bor', () => {
    const tana = (fn: string) => sql.slice(sql.indexOf(`function public.${fn}(`)).split('$fn$;')[0];
    const MAYDON: Array<[string, string[]]> = [
      ['t2_yet_prays_v1', ['qatorlar', 'id', 'nom', 'birlik', 'narx', 'qqs_foiz', 'zaxira', 'yetkazish']], ['t2_yet_prays_saqla_v1', ['soni', 'ozgardi']],
      ['t2_yet_rekvizit_v1', ['xaridor', 'toliq_nom', 'inn', 'manzil', 'tolov_sharti', 'valyuta']],
      ['t2_yet_qarz_v1', ['toliq', 'buyurtma_id', 'xaridor_kompaniya_id', 'xaridor_nom', 'holat', 'yaratildi', 'qqs_foiz', 'yetkazish_narx', 'valyuta', 'tolov_sharti', 'qabul_yozilgan', 'qabul', 'miqdor']],
    ];
    for (const [fn, xs] of MAYDON) for (const x of xs) expect(tana(fn), `${fn}.${x}`).toContain(`'${x}'`);
  });
  it('manfiy narx shlyuzdan o‘tmaydi', () => {
    expect(buyurtmaYuk('buyurtma_prays_saqla_v1', { kompaniya_id: 7, operation_id: op, qatorlar: [{ nom: 'Qum', birlik: 'м3', narx: -1 }] }, 71).ok).toBe(false);
  });
  it('faqat {ok:true} javobi — xato, yiqilish emas; funksiya yo‘q — sababli xabar', async () => {
    yoz.mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true } }))));
    for (const r of [await praysOl(7), await praysSaqla(7, []), await rekvizitOl(7, 4), await qabulQarziOl(7)]) expect(r.ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, code: 'PGRST202' }))));
    expect(await praysOl(7)).toEqual({ ok: false, error: YET_TAYYOR_EMAS });
    /* Shlyuzning haqiqiy javobi (functions/api/sb.ts): kodsiz, holat raqami matnda. */
    expect(readFileSync(resolve(__dirname, '../../../functions/api/sb.ts'), 'utf8')).toContain("'So\\'rov bajarilmadi (' + rr.status + ')'");
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "So'rov bajarilmadi (404)" }))));
    for (const r of [await praysOl(7), await rekvizitOl(7, 4), await qabulQarziOl(7)]) expect(r).toEqual({ ok: false, error: YET_TAYYOR_EMAS });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "So'rov bajarilmadi (500)" }))));
    expect(await praysOl(7)).toEqual({ ok: false, error: "So'rov bajarilmadi (500)" });
    vi.unstubAllGlobals();
  });
});

describe('hujjatlar: ikki alohida shakl', () => {
  const IZOH = 'Orqa darvozadan\nYuk xati № 15 · 28.12.2026 · 1) Beton M300: 175 м3 · Transport: 01 A 123 BC · Haydovchi: Sinov Haydovchi';
  const tafsilot = (izoh: string | null = null, holat = 'qisman') => ({ tomon: 'ijrochi', buyurtma: { id: 49, holat, izoh, qqs_foiz: 12, yetkazish_narx: null, shart: { manzil: 'Obyekt 1' } }, qatorlar: [{ id: 1, nom: 'Beton M300', birlik: 'м3', miqdor: 180, narx: 985000, qabul_miqdor: 172, qabul_holat: 'kam' }] }) as unknown as BuyurtmaTafsilot;
  const chiz = (tur: 'hisob' | 'yukxati', izoh: string | null = null, valyuta = 'UZS', holat = 'qisman') => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true, xaridor: { nom: 'Quruvchi', toliq_nom: null, inn: '300000002', manzil: null }, tolov_sharti: '50% oldindan', valyuta } }))));
    render(<RasmiyHujjat tur={tur} kompaniyaId={7} kompaniyaNom="Beton" xaridorNom="Quruvchi" tafsilot={tafsilot(izoh, holat)} sana="2026-12-30" yop={() => {}} />);
  };
  const matn = () => screen.getByTestId('rasmiy-hujjat').textContent!;
  const zich = () => matn().replace(/[\s\u00a0\u202f]/g, '');
  it('Счёт: bank rekviziti, STIR, QQS, namuna belgisi; hisob qabul qilingan miqdorda va farq aytiladi', async () => {
    chiz('hisob', IZOH);
    await waitFor(() => expect(matn()).toContain('300000002'));
    for (const x of ['Счёт на оплату № 49', 'ОБРАЗЕЦ (намуна)', '300000001', '20208000000000000001', 'МФО', 'НДС 12%', '50% oldindan', 'сум']) expect(matn()).toContain(x);
    expect(screen.getByRole('alert').textContent).toContain('qabul qilingan miqdordan chiqdi');
    /* Egasi qarori: 172 × 985 000 (qabul), 180 × 985 000 (buyurtma) emas. */
    expect(zich()).toContain('169420000'); expect(zich()).not.toContain('177300000'); expect(matn()).not.toContain('Предварительный');
    expect(matn()).not.toContain('Yuk xati №');
  });
  it('qabulgacha dastlabki hisob buyurtma miqdorida; nizoda ham dastlabki va ogohlantiriladi', async () => {
    chiz('hisob', null, 'UZS', 'topshirildi');
    await waitFor(() => expect(matn()).toContain('300000002'));
    expect(matn()).toContain('Предварительный счёт на оплату № 49'); expect(zich()).toContain('177300000'); expect(screen.queryByRole('alert')).toBeNull();
    cleanup(); chiz('hisob', null, 'UZS', 'nizo');
    await waitFor(() => expect(matn()).toContain('300000002'));
    expect(matn()).toContain('Предварительный счёт'); expect(screen.getByRole('alert').textContent).toContain('nizo');
  });
  it('narx QQS bilan kelishilgan: hisobda ustun ham, jami ham o‘sha narxdan, qarz bilan tiyinigacha teng', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true, xaridor: { nom: 'Q', toliq_nom: null, inn: '300000002', manzil: null }, tolov_sharti: null, valyuta: 'UZS' } }))));
    const d = tafsilot(null, 'qabul_qilindi_yakuniy');
    const qatorlar = [{ id: 1, nom: 'Sement', birlik: 'т', miqdor: 25, narx: 1026785.71, narx_qqs_bilan: 1150000, qabul_miqdor: 25, qabul_holat: 'butun' }] as unknown as BuyurtmaTafsilot['qatorlar'];
    render(<RasmiyHujjat tur="hisob" kompaniyaId={7} kompaniyaNom="B" xaridorNom="Q" tafsilot={{ ...d, qatorlar }} sana="2026-12-30" yop={() => {}} />);
    await waitFor(() => expect(matn()).toContain('300000002'));
    expect(matn()).toContain('Цена с НДС'); expect(matn()).not.toContain('Цена без НДС');
    const jami = screen.getByTestId('hujjat-jami').textContent!.replace(/[\s\u00a0\u202f]/g, '');
    expect(jami).toContain('28750000'); expect(jami).toMatch(/25669642[.,]86/); expect(jami).toMatch(/3080357[.,]14/); expect(jami).not.toContain('28749999');
    expect(qabulJuft({ qabul_yozilgan: true, qqs_foiz: 12, qabul: [{ miqdor: 25, narx: 1026785.71, narx_qqs_bilan: 1150000 }] } as unknown as Parameters<typeof qabulJuft>[0]).qqsBilan).toBe(28750000);
  });
  it('hisob qatorlari qarz bilan bir xil qoida: shikast va 0 kirmaydi, miqdor yozilmasa dastlabki, hech narsa olinmasa chop etilmaydi', async () => {
    const q = (id: number, miqdor: number, narx: number | null, qabul_miqdor: number | null, qabul_holat: string | null) => ({ id, nom: `M${id}`, birlik: 'т', miqdor, narx, qabul_miqdor, qabul_holat }) as unknown as BuyurtmaTafsilot['qatorlar'][number];
    const hammasi = [q(1, 10, 1000.55, 10, 'butun'), q(2, 5, 2000, 3, 'kam'), q(3, 4, 500, 4, 'shikast'), q(4, 7, null, 0, 'kam'), q(5, 2, 900, null, null)];
    const h = hisobQatorlari('qabul_qilindi_yakuniy', hammasi);
    expect([h.yakuniy, h.eslatma, h.qatorlar.map((x) => [x.id, x.hisobMiqdor])]).toEqual([true, 'farq', [[1, 10], [2, 3]]]);
    const qarz = qabulJuft({ qabul_yozilgan: true, qqs_foiz: 12, qabul: [{ miqdor: 10, narx: 1000.55 }, { miqdor: 3, narx: 2000 }] } as unknown as Parameters<typeof qabulJuft>[0]);
    expect(pulJuft(yigindi2Qatiy(h.qatorlar.map((x) => qatorSumma(x.hisobMiqdor, x.narx))), 12)).toEqual(qarz);
    expect(hisobQatorlari('qabul_qilindi_yakuniy', [q(1, 10, 1, 10, 'butun')]).eslatma).toBeNull();
    const yoq = hisobQatorlari('qabul_qilindi_yakuniy', [q(1, 10, 1, null, null)]); expect([yoq.yakuniy, yoq.eslatma, yoq.qatorlar[0].hisobMiqdor]).toEqual([false, 'miqdor_yozilmagan', 10]);
    for (const x of ['qabul_qilindi', 'bajarilmoqda', 'tayyor', 'topshirildi'] as const) expect(hisobQatorlari(x, hammasi)).toMatchObject({ yakuniy: false, eslatma: 'qabul_kutilmoqda' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true, xaridor: { nom: 'Q', toliq_nom: null, inn: '300000002', manzil: null }, tolov_sharti: null, valyuta: 'UZS' } }))));
    const d = tafsilot(); render(<RasmiyHujjat tur="hisob" kompaniyaId={7} kompaniyaNom="B" xaridorNom="Q" tafsilot={{ ...d, qatorlar: [q(3, 4, 500, 4, 'shikast')] }} sana="2026-12-30" yop={() => {}} />);
    await waitFor(() => expect(matn()).toContain('300000002'));
    expect((screen.getByRole('button', { name: 'Chop etish' }) as HTMLButtonElement).disabled).toBe(true); expect(screen.getByRole('alert').textContent).toContain('hech narsa qabul qilmagan');
  });
  it('Товарная накладная: jo‘natishda yozilgan raqam, sana, miqdor, transport, haydovchi va xaridor izohi', async () => {
    chiz('yukxati', IZOH);
    await waitFor(() => expect(matn()).toContain('300000002'));
    for (const x of ['Товарная накладная № 15 от 28.12.2026', '01 A 123 BC', 'Sinov Haydovchi', 'Orqa darvozadan', 'Obyekt 1', 'Отпустил', 'Получил']) expect(matn()).toContain(x);
    expect(zich()).toMatch(/м3175(,00)?985000/);
    expect(screen.queryByTestId('bank-rekvizit')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('jo‘natilgan miqdor');
  });
  it('jo‘natma yozilmagan: transport chizig‘i bo‘sh, miqdor buyurtmaniki va ekranda aytiladi', async () => {
    chiz('yukxati');
    await waitFor(() => expect(matn()).toContain('300000002'));
    expect(matn()).toContain('Транспорт (гос. номер): ________________');
    expect(matn()).toContain('Jo‘natilgan miqdor yozilmagan');
  });
  it('valyuta buyurtmaniki («сум» deb taxmin qilinmaydi)', async () => {
    chiz('hisob', null, 'USD');
    await waitFor(() => expect(screen.getByTestId('hujjat-jami').textContent).toContain('USD'));
    expect(screen.getByTestId('hujjat-jami').textContent).not.toContain('сум');
  });
  it('rekvizit o‘qilguncha «to‘liq emas» deyilmaydi va chop etilmaydi; o‘qilmasa sababi', async () => {
    let xato: (e: Error) => void = () => {};
    profil.mockImplementation(() => new Promise((_, rad) => { xato = rad; }));
    chiz('hisob');
    const chop = screen.getByRole('button', { name: 'Chop etish' }) as HTMLButtonElement;
    expect(chop.disabled).toBe(true);
    expect(matn()).not.toContain('Rekvizit to‘liq emas');
    xato(new Error('HTTP 500'));
    await waitFor(() => expect(chop.disabled).toBe(false));
    expect(matn()).toContain('Kompaniya profili o‘qilmadi: HTTP 500');
    expect(matn()).not.toContain('Rekvizit to‘liq emas');
  });
});

describe('prays-list: Bozorga chiqarish', () => {
  const Q = { id: 1, nom: 'Beton M300', birlik: 'м3', narx: 1000, qqs_foiz: 12, zaxira: null, yetkazish: null };
  const ELON = { id: 77, tur: 'tovar', holat: 'faol', sarlavha: 'beton m300', birlik: 'м3', narx_qqs_siz: 900 };
  const chiz = async (qatorlar: unknown[], kabinet: unknown) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true, qatorlar } }))));
    bz.bzKabinet.mockResolvedValue(kabinet);
    bz.bzElonSaqla.mockResolvedValue({ ok: true, natija: { id: 77, holat: 'faol' } });
    bz.bzElonHolat.mockResolvedValue({ ok: true, natija: { id: 77, holat: 'toxtatilgan' } });
    render(<MemoryRouter><PraysList kompaniyaId={7} /></MemoryRouter>);
    await screen.findByText('Beton M300');
  };
  const kab = (elonlar: unknown[]) => ({ ok: true, natija: { elonlar, takliflar: [], buyurtmalar: [] } });
  it('bor e’lon yangilanadi (id bilan) — takror e’lon chiqmaydi; farq ko‘rsatiladi', async () => {
    await chiz([Q], kab([ELON]));
    fireEvent.click(await screen.findByRole('button', { name: 'E’lonni yangilash…' }));
    expect(screen.getByTestId('elon-tasdiq-1').textContent).toContain('Bozordagi hozirgi narx');
    fireEvent.click(screen.getByRole('button', { name: 'E’lonni yangilash' }));
    await waitFor(() => expect(bz.bzElonSaqla).toHaveBeenCalledTimes(1));
    expect(bz.bzElonSaqla.mock.calls[0][0]).toMatchObject({ id: 77, narx_qqs_siz: 1000, qqs_bor: true });
  });
  it('to‘xtatish mumkin', async () => {
    await chiz([Q], kab([ELON]));
    fireEvent.click(await screen.findByRole('button', { name: 'E’lonni to‘xtatish' }));
    await waitFor(() => expect(bz.bzElonHolat).toHaveBeenCalledWith(77, 'toxtatilgan'));
  });
  it('e’lonlar o‘qilmasa yoki narx noma’lum bo‘lsa chiqarilmaydi, sababi yoziladi', async () => {
    await chiz([Q], { ok: false, code: 'NETWORK' });
    expect(await screen.findByText('Bozordagi e’lonlaringiz o‘qilmadi')).toBeTruthy();
    cleanup();
    await chiz([{ ...Q, narx: null }], kab([]));
    expect(await screen.findByText('Bozorga chiqarish uchun narx kerak')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /e’lon/i })).toBeNull();
  });
  it('tez ikki marta bosish — bitta e’lon', async () => {
    await chiz([Q], kab([]));
    fireEvent.click(await screen.findByRole('button', { name: 'Bozorga e’lon berish' }));
    const tugma = within(screen.getByTestId('elon-tasdiq-1')).getByRole('button', { name: 'Tasdiqlash va chiqarish' });
    act(() => { tugma.click(); tugma.click(); });
    await waitFor(() => expect(screen.queryByTestId('elon-tasdiq-1')).toBeNull());
    expect(bz.bzElonSaqla).toHaveBeenCalledTimes(1);
  });
  it('sotuvchi profili yo‘q — kabinetga havola', async () => {
    await chiz([Q], kab([]));
    bz.bzElonSaqla.mockResolvedValue({ ok: false, code: 'PROFIL_KERAK' });
    fireEvent.click(await screen.findByRole('button', { name: 'Bozorga e’lon berish' }));
    fireEvent.click(within(screen.getByTestId('elon-tasdiq-1')).getByRole('button', { name: 'Tasdiqlash va chiqarish' }));
    expect((await screen.findByRole('link', { name: 'Bozor kabinetini ochish' })).getAttribute('href')).toBe('/admin/bozor-kabinet');
  });
  it('501 qator: tugma nega o‘chiqligi aytiladi; tarmoq uzilganda qayta bosish — o‘sha operatsiya', async () => {
    await chiz([Q], kab([]));
    const maydon = screen.getByLabelText('Excel’dan qo‘yish', { selector: 'textarea' });
    fireEvent.change(maydon, { target: { value: Array.from({ length: 501 }, (_, i) => `M ${i}\tшт\t1`).join('\n') } });
    expect(screen.getByRole('alert').textContent).toContain('501');
    fireEvent.change(maydon, { target: { value: 'Qum\tм3\t1' } });
    yoz.mockRejectedValueOnce(new Error('uzildi')).mockResolvedValue({ ok: true, soni: 1 });
    const saqla = () => screen.getByRole('button', { name: 'Saqlash (1 ta)' }) as HTMLButtonElement;
    fireEvent.click(saqla());
    await waitFor(() => expect(yoz).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saqla().disabled).toBe(false));
    fireEvent.click(saqla());
    await waitFor(() => expect(yoz).toHaveBeenCalledTimes(2));
    const [a, b] = yoz.mock.calls.map((c) => (c[0] as { operation_id: string }).operation_id);
    expect(a).toBe(b);
  });
});

describe('logistika: material yetkazuvchi haydovchi ekraniga tushmaydi', () => {
  const p = new URLSearchParams('');
  it('yetkazuvchi — jo‘natmalar; boshqalar avvalgidek', () => {
    expect(muhitTanla(p, false, null, true)).toBe('jonatma');
    expect(muhitTanla(p, false, 'haydovchi', true)).toBe('jonatma');
    expect(muhitTanla(p, false, null)).toBe('haydovchi');
    expect(muhitTanla(new URLSearchParams('m=jonatma'), true, null)).toBe('doska');
  });
});
