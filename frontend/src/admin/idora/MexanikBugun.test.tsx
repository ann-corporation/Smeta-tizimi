// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 6 }, joriy: { id: 1, nom: 'Sinov A', rol: 'mexanik', permissions: ['company.read', 'object.read', 'document.read', 'machinery.read', 'machinery.write', 'machinery.log', 'warehouse.read'] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
import MexanikBugun from './MexanikBugun';
import { requestPermission } from '../../../functions/_shared/permission-policy';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import { esm7Hujjat } from '../../lib/hujjat-boshqa/esm7';
import { hujjatTekshir } from '../../lib/hujjat-yozuvchi';
import { putevoyYoz } from '../../lib/texnika-hujjat/eksport';
import { putevoyTuz, type MashinaQator, type ReysQator } from '../../lib/texnika-hujjat/hisob';

const B = '2026-12-30';
const M = (o: object) => ({ id: 1, nomi: 'Mashina', raqam: null, turi: 'yuk', holat: 'faol', versiya: 1, motosoat: null, odometr_km: null, haydovchi_id: 5, haydovchi: 'Sinov Haydovchi', tamir: null, varaq: null, bugun: { yozuv: 0, soat: null }, oxirgi: null, ijara: null, ...o });
const MASHINALAR = [
  M({ id: 1, nomi: 'Ekskavator 1', raqam: '01 A', turi: 'ekskavator', holat: 'remontda', tamir: { sabab: 'ehtiyot_qism', izoh: 'Gidronasos', sana: '2026-12-27' }, oxirgi: { sana: '2026-12-26', obyekt_id: 101, obyekt: 'Obyekt 1' } }),
  M({ id: 2, nomi: 'Yuklagich 2', holat: 'remontda' }),
  M({ id: 3, nomi: 'Kran 3', turi: 'kran', haydovchi_id: null, haydovchi: null }),
  M({ id: 4, nomi: 'Samosval 4', oxirgi: { sana: '2026-12-29', obyekt_id: 101, obyekt: 'Obyekt 1' } }),
  M({ id: 5, nomi: 'Kamaz 5' }),
  M({ id: 6, nomi: 'Buldozer 6', turi: 'buldozer', ijara: { id: 60, obyekt: 'Obyekt 2', bugun_soat: null, oxirgi_sana: '2026-12-28' } }),
  M({ id: 7, nomi: 'Mikser 7', bugun: { yozuv: 1, soat: 7.5 } }),
  M({ id: 8, nomi: 'Traktor 8', varaq: { id: 80, versiya: 2, raqam: 'R-2612-00080', sana: B, obyekt: 'Obyekt 1', moto_boshi: null, km_boshi: 500 } }),
];
const KUN = { ok: true, bugun: B, mashinalar: MASHINALAR, mashina_soni: 8, ijaralar: [], haydovchilar: [{ id: 5, ism: 'Sinov Haydovchi' }], muddat_yozilgan: [5],
  muddatlar: [{ egasi_turi: 'mashina', egasi_id: 5, nom: 'Kamaz 5', turi: 'sugurta', muddat: '2026-12-20', qolgan_kun: -10 }, { egasi_turi: 'haydovchi', egasi_id: 9, nom: 'Boshqa Haydovchi', turi: 'guvohnoma', muddat: '2027-01-05', qolgan_kun: 6 }] };
type So = { soro?: string; amal?: string; bolim?: string; kompaniya_id?: number; operation_id?: string; data?: Record<string, unknown> };
let kun: unknown, yoz: (s: So) => unknown; const soro: So[] = [];
beforeEach(() => {
  soro.length = 0; kun = KUN; yoz = () => ({ ok: true, id: 1, versiya: 2, raqam: 'R-1' });
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o?: { body?: string }) => {
    const s = JSON.parse(o?.body ?? '{}') as So; soro.push(s);
    if (s.soro === 'transport_mexanik_v1') return Response.json(kun === null ? { ok: false, error: 'x' } : { ok: true, natija: kun });
    if (s.soro === 'transport_ol_v1') return Response.json({ ok: true, natija: s.bolim === 'joylar' ? { ok: true, obyektlar: [{ id: 101, nom: 'Obyekt 1' }, { id: 102, nom: 'Obyekt 2' }] } : { ok: true, mashinalar: [], haydovchilar: [], reyslar: [] } });
    return Response.json(s.amal ? yoz(s) : { ok: false });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = async () => { render(<MemoryRouter><MexanikBugun /></MemoryRouter>); await screen.findByTestId('mexanik-xulosa'); };
const yozuv = (amal: string) => soro.filter((s) => s.amal === amal);

describe('Mexanik «Bugun»', () => {
  it('birinchi qator: nechta to‘xtagan; noma’lum mashina to‘xtagan deb sanalmaydi', async () => {
    await och();
    expect(screen.getByTestId('mexanik-xulosa').textContent).toBe('5 mashina to‘xtab turibdi1 mashinaning bugun ishlagani yozilmagan');
    expect(screen.getByTestId('mexanik-rasm').getAttribute('aria-label')).toBe('To‘xtagan: 5, yozilmagan: 1, ishda: 2');
  });
  it('har sabab yozuvdan; yozilmagan sabab va sana ochiq aytiladi', async () => {
    await och(); const r = (n: RegExp) => screen.getByRole('button', { name: n }).textContent!;
    expect(r(/Ekskavator 1/)).toContain('Ehtiyot qism kutilmoqda'); expect(r(/Ekskavator 1/)).toContain('Gidronasos · 27.12.2026 dan beri · Obyekt 1');
    expect(r(/Yuklagich 2/)).toContain('Ta’mirda: sababi yozilmagan'); expect(r(/Yuklagich 2/)).toContain('qachondan beri: yozilmagan');
    expect(r(/Kamaz 5/)).toContain('Muddati o‘tgan: Sug‘urta'); expect(r(/Kamaz 5/)).toContain('20.12.2026 dan beri');
    expect(r(/Kran 3/)).toContain('Haydovchi biriktirilmagan'); expect(r(/Kran 3/)).toContain('ish yozuvi yo‘q');
    expect(r(/Samosval 4/)).toContain('Bugun yo‘l varag‘i ham, ijara ham yo‘q'); expect(r(/Samosval 4/)).toContain('oxirgi ish: 29.12.2026');
    expect(r(/Buldozer 6/)).toContain('Ijarada, bugungi soat yozilmagan'); expect(r(/Mikser 7/)).toContain('Bugun: 7,5 soat');
    const m = screen.getByTestId('mexanik-muddatlar').textContent!; expect(m).toContain('20.12.2026 da tugagan'); expect(m).toContain('6 kun qoldi'); expect(m).toContain('7 mashinada');
  });
  it('mashina soati 3 bosishda: obyekt va haydovchi oxirgisidan to‘la', async () => {
    await och(); fireEvent.click(screen.getByRole('button', { name: 'Mashina soati' }));
    const d = await screen.findByRole('dialog'); fireEvent.click(within(d).getByRole('button', { name: /Samosval 4/ }));
    fireEvent.change(await screen.findByLabelText('Necha soat ishladi'), { target: { value: '7,5' } }); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yozuv('transport_varaq_v1')).toHaveLength(1));
    expect(yozuv('transport_varaq_v1')[0]).toMatchObject({ kompaniya_id: 1, data: { harakat: 'soat', mashina_id: 4, haydovchi_id: 5, obyekt_id: 101, soat: 7.5, sana: B } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('shu kunga soat bor: so‘raydi; ikkinchi urinish o‘sha operation_id bilan', async () => {
    yoz = (s) => (s.data?.qoshimcha ? { ok: true, id: 9 } : { ok: false, code: 'SOAT_BOR', bor: 6 });
    await och(); fireEvent.click(screen.getByRole('button', { name: 'Mashina soati' })); fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Samosval 4/ }));
    fireEvent.change(await screen.findByLabelText('Necha soat ishladi'), { target: { value: '2' } }); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ha, qo‘shib yozish' })); await waitFor(() => expect(yozuv('transport_varaq_v1')).toHaveLength(2));
    const [a, b] = yozuv('transport_varaq_v1'); expect(a.operation_id).toBe(b.operation_id); expect(b.data).toMatchObject({ qoshimcha: true, soat: 2 });
  });
  it('buzildi: sababsiz saqlanmaydi; xatoda oyna ochiq qoladi va tushunarli gap chiqadi', async () => {
    await och(); fireEvent.click(screen.getByRole('button', { name: 'Buzildi / qaytdi' })); fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Samosval 4/ }));
    await screen.findByTestId('mexanik-holat'); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' })); expect((await screen.findByRole('alert')).textContent).toBe('Sababini tanlang yoki yozing.'); expect(yozuv('transport_mashina_holat_v1')).toHaveLength(0);
    yoz = () => ({ ok: true }); fireEvent.click(screen.getByRole('radio', { name: 'Avariya' })); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Saqlanmadi')); expect(yozuv('transport_mashina_holat_v1')[0].data).toEqual({ mashina_id: 4, holat: 'remontda', sabab: 'avariya', izoh: null, sana: B });
  });
  it('ta’mirdagi mashina «Ishga qaytdi»; ochiq varaq yopiladi, o‘lchovsiz yopilmaydi', async () => {
    await och(); fireEvent.click(screen.getByRole('button', { name: /Ekskavator 1/ })); fireEvent.click(await screen.findByRole('button', { name: 'Ishga qaytdi' })); fireEvent.click(await screen.findByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yozuv('transport_mashina_holat_v1')[0]?.data).toMatchObject({ mashina_id: 1, holat: 'faol' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Yo‘l varag‘i' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Traktor 8/ })); await screen.findByTestId('mexanik-varaq-yop');
    fireEvent.click(screen.getByRole('button', { name: 'Yopish va saqlash' })); expect((await screen.findByRole('alert')).textContent).toContain('bittasini yozing');
    fireEvent.change(screen.getByLabelText('Spidometr hozir, km (chiqishda 500)'), { target: { value: '620' } }); fireEvent.click(screen.getByRole('button', { name: 'Yopish va saqlash' }));
    await waitFor(() => expect(yozuv('transport_varaq_v1')[0]?.data).toMatchObject({ harakat: 'yop', id: 80, versiya: 2, km: 620, soat: null }));
  });
  it('dispetcher reysi: mexanik yopmaydi ham, bekor qilmaydi ham', async () => {
    kun = { ...KUN, mashinalar: [M({ id: 9, nomi: 'Fura 9', varaq: { id: 90, versiya: 1, raqam: 'R-2612-00090', sana: B, obyekt: 'Obyekt 1', moto_boshi: null, km_boshi: null, dispetcher: true } })], mashina_soni: 1, muddatlar: [] };
    await och(); fireEvent.click(screen.getByRole('button', { name: 'Yo‘l varag‘i' })); fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Fura 9/ }));
    expect((await screen.findByTestId('mexanik-dispetcher-reysi')).textContent).toContain('dispetcher yopadi'); expect(screen.queryByRole('button', { name: 'Yopish va saqlash' })).toBeNull(); expect(screen.queryByText('Varaq xato ochilgan')).toBeNull(); kun = KUN;
  });
  it('bo‘sh park: mashina qo‘shishga chaqiradi; o‘qilmasa xato va qayta urinish; {ok:true} ro‘yxatsiz — xato', async () => {
    kun = { ...KUN, mashinalar: [], mashina_soni: 0, muddatlar: [] }; render(<MemoryRouter><MexanikBugun /></MemoryRouter>); expect(await screen.findByText(/Ro‘yxatda mashina yo‘q/)).toBeTruthy(); expect(screen.queryByTestId('mexanik-xulosa')).toBeNull(); cleanup();
    kun = { ok: true }; render(<MemoryRouter><MexanikBugun /></MemoryRouter>); expect((await screen.findByRole('alert')).textContent).toContain('Mashinalar ro‘yxati o‘qilmadi.'); kun = KUN; fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' })); await screen.findByTestId('mexanik-xulosa');
  });
  it('hujjat: yo‘l varag‘i shu ekrandan ochiladi (Hujjat aylanishi sahifasi mexanikka yopiq)', async () => {
    await och(); fireEvent.click(screen.getByRole('button', { name: 'Ish soati raporti' }));
    expect(await screen.findByTestId('raport-korinish', {}, { timeout: 8000 })).toBeTruthy(); expect(soro.some((s) => s.soro === 'transport_ol_v1' && s.bolim === 'reyslar')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Orqaga' })); expect(await screen.findByTestId('mexanik-bugun')).toBeTruthy();
  });
});

describe('Shlyuz va SQL shartnomasi', () => {
  const papka = '../supabase/migrations/'; const sql = readFileSync(papka + readdirSync(papka).find((f) => f.endsWith('_t2_mexanik_bugun_v1.sql'))!, 'utf8');
  it('yuborilgan har kalit SQL funksiyasida bor', () => {
    for (const k of ['harakat', 'mashina_id', 'haydovchi_id', 'obyekt_id', 'soat', 'moto', 'km', 'yoqilgi_quyildi_l', 'yoqilgi_sarfi_l', 'kutish_daqiqa', 'ish_turi', 'qoshimcha', 'versiya', 'sabab', 'izoh', 'sana', 'holat']) expect(sql, k).toContain(`'${k}'`);
  });
  const bor = (p: string | null) => p == null || p.split('|').some((x) => (ROLE_PERMISSIONS.mexanik as readonly string[]).includes(x)); const so = (api: string, b: object) => requestPermission(api, 'POST', b as Record<string, unknown>, new URLSearchParams());
  it('mexanik o‘tadi: ekran, varaq, ta’mir, muddat, ijara soati, hujjat o‘qishi', () => {
    for (const b of [{ soro: 'transport_mexanik_v1' }, { soro: 'transport_ol_v1' }]) expect(bor(so('sb', b))).toBe(true);
    for (const amal of ['transport_varaq_v1', 'transport_mashina_holat_v1', 'transport_hujjat_saqla_v1', 'transport_mashina_saqla_v1', 'transport_haydovchi_saqla_v1']) expect(bor(so('sb-yoz', { amal })), amal).toBe(true);
    expect(bor(so('tomon', { amal: 'texnika_kun_yoz' }))).toBe(true);
  });
  it('mexanik rad: pul, oylik, kadr, narx, smeta, reys narxi, tarif', () => {
    for (const amal of ['transport_reys_saqla_v1', 'transport_reys_yop_v1', 'transport_tarif_saqla_v1', 'transport_yoqilgi_narx_saqla_v1', 'transport_xarajat_otkaz_v1', 'xarajat_kirit_v1', 'tolov_yoz', 'hr_oylik_v1', 'hr_xodim_saqla_v1']) expect(bor(so('sb-yoz', { amal })), amal).toBe(false);
    for (const jadval of ['t2_tolov', 't2_xarajat', 't2_narx', 't2_qator', 't2_nakrutka']) expect(bor(so('sb', { jadval })), jadval).toBe(false);
  });
});

describe('Mexanik hujjatlari', () => {
  const mash: MashinaQator = { id: 1, nomi: 'Экскаватор', davlat_raqami: '01A', turi: 'ekskavator', yoqilgi_turi: 'dizel', norma_100km: null, norma_motosoat: 12, haydovchi_id: null };
  const r: ReysQator = { id: 7, raqam: 'R-7', holat: 'yetkazildi', sana: B, mashina_id: 1, haydovchi_id: 5, km_boshi: null, km_oxiri: null, fakt_km: null, moto_boshi: 100, moto_oxiri: 108, ish_soat: 8, boshlandi: null, tugadi: null, kutish_daqiqa: null, yoqilgi_sarfi_l: 90, yoqilgi_quyildi_l: null, norma_koef: 1, izoh: null };
  it('yo‘l varag‘i: qurilish mashinasida moto-soat talab qilinadi, spidometr emas; yengil avtomobil sarlavhasi boshqa', () => {
    const m = putevoyTuz({ sana: B, mashina: mash, haydovchilar: [{ id: 5, ism: 'Иванов', telefon: null }], reyslar: [r], bekatlar: [{ reys_id: 7, tartib: 1, turi: 'tushirish', nom: 'Объект 1', obyekt_id: 101 }], qoldiqChiqishda: null });
    expect(m.moto).toEqual({ chiqishda: 100, qaytishda: 108, soat: 8 }); const y = m.yetishmaydi.map((x) => x.nom); expect(y).not.toContain('Показания спидометра'); expect(y).not.toContain('Отработано часов');
    const matn = hujjatTekshir(putevoyYoz(m, { mashinaKod: 'ekskavator', haydovchi: 'Иванов' }).bytes).matnlar.join('|'); expect(matn).toContain('ПУТЕВОЙ ЛИСТ СТРОИТЕЛЬНОЙ МАШИНЫ'); expect(matn).toContain('100 / 108');
    expect(putevoyTuz({ sana: B, mashina: mash, haydovchilar: [], reyslar: [{ ...r, moto_boshi: null, ish_soat: null }], bekatlar: [], qoldiqChiqishda: null }).yetishmaydi.map((x) => x.nom)).toContain('Отработано часов');
    expect(hujjatTekshir(putevoyYoz(m, { mashinaKod: 'yengil' }).bytes).matnlar.join('|')).toContain('ЛЕГКОВОГО');
  });
  it('ЭСМ-7 mexanikda: soatlar to‘la, stavka va summa bo‘sh (0 emas) va kim to‘ldirishi yozilgan', () => {
    const ijara = { id: 1, obyekt_id: 101, mashina_nom: 'Экскаватор', tarif_birlik: 'soat', narx: null, smena_soat: 8, qqs_foiz: 12, boshlanish: '2026-12-01', tugash: null, holat: 'faol', tomon: 'ijarachi' } as const;
    const h = esm7Hujjat({ ijara, qisqa: null, kunlar: [{ id: 1, sana: '2026-12-29', soat: 8, izoh: null, yozgan_actor: 6, imzolandi: null, imzolagan_actor: null }], akt: { id: 3, oy: '2026-12-01', soat_jami: 8, kunlar: 1, miqdor: 8, tarif_birlik: 'soat', narx: null, summa_qqs_siz: null, qqs_foiz: 12, holat: 'qoralama', qaror_izoh: null }, oy: '2026-12' });
    expect(h.model).toMatchObject({ soatJami: 8, miqdor: 8, narx: null, summa: null, qqs: null, qqsBilan: null, nomuvofiq: [] }); expect(h.yetishmaydi.some((x) => x.kalit === 'stavka')).toBe(true);
    const t = hujjatTekshir(h.bytes); expect(t.matnlar.join('|')).toContain('заполняет бухгалтерия'); expect(t.keshsizFormulalar).toEqual([]);
  });
});
