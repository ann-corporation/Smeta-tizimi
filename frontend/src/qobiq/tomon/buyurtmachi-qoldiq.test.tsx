/** Buyurtmachi qoldiqlari: buzuq asbob taklif qilinmaydi; summa va holat yorliqlari; avans; foiz; chizmalar; Ф-3 filtri. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const ST = vi.hoisted(() => ({ ozObyektlar: [] as { id: number; nom: string }[], yonalish: 'buyurtmachi' as string | null, menRol: 'zakazchik' }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: true, foydalanuvchi: { id: 1 }, joriy: { id: 5, nom: 'Sinov', rol: 'boss', is_director: true } }) }));
vi.mock('../useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: true, rol: 'superadmin' }) }));
vi.mock('../../api/t2-obyektlar-kesh', async (asl) => ({ ...(await asl<object>()), useT2ObyektlarRoyxati: () => ({ obyektlar: ST.ozObyektlar, xato: '', yuklanmoqda: false }) }));

import { AsboblarBolim } from '../AsboblarBolim';
import { asbobKatalogi } from '../asbobKatalog';
import { faqatBuyurtmachiYokiNazorat, ozObyektsizKatalog, profillar, tezAmallar } from './asbobProfil';
import { roldanProfil } from './ulashilgan';
import TekshiruvForma from '../../admin/nazorat/TekshiruvForma';
import { aktQabuli, bajarilishFoizi, foizMatni } from '../../admin/zakazchik/obyekt-portali-yordam';
import { yopilmaganAvans } from '../../admin/zakazchik/bugun-yordam';
import ObyektPortali from '../../admin/zakazchik/ObyektPortali';
import BugunBolimi from '../../admin/zakazchik/BugunBolimi';
import TaqdimlarInbox from '../../admin/zakazchik/TaqdimlarInbox';
import ChizmaReestri from '../../admin/loyihachi/ChizmaReestri';

const obyekt = {
  aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', qarshi_rol: 'pudratchi', obyekt_id: 100, obyekt_nom: 'Maktab',
  shartnoma: { raqam: '1', nom: null, summa_bez_nds: 8600, jami_nds_bilan: 9632 },
  f2: { soni: 2, jami: 347.27, oxirgi_oy: '2026-11-01', royxat: [{ akt_id: 11, raqam: '1', oy: '2026-10-01', jami: 100 }, { akt_id: 12, raqam: '2', oy: '2026-11-01', jami: 247.27 }], ustama_jami: { ustamali: 418.66, katsiz: 0, narxsiz_qator: 0, podval: {} } },
  kutayotgan_taqdim: 0,
};
const taqdim = { id: 7, aloqa_id: 3, resurs: 'f2', nom: 'Ф-2 № 1', oy: '2026-10-01', summa: 100, holat: 'qabul', kelgan: true, qarshi_nom: 'Qurilish A', obyekt_nom: 'Maktab', obyekt_id: 100, manba_jadval: 't2_akt', manba_id: 11, taqdim_vaqti: '2026-11-01T00:00:00Z', qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null };
const bugunObyekt = (o: Record<string, unknown> = {}) => ({
  aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', obyekt_id: 100, obyekt_nom: 'Maktab', shartnoma_id: 1, shartnoma_raqam: '1', shartnoma_summa: 9632,
  smeta: null, fakt: null, f2: { soni: 2, oxirgi_oy: '2026-11-01', qqs_bilan: 468.9, ustamali: 418.66, ustamasiz: 347.27, narxsiz_soni: 0, qator_soni: 3 },
  f3: null, tolangan: { soni: 1, summa: 1590, oxirgi_sana: '2026-11-02' }, qarz: null, xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0, ...o,
});

beforeEach(() => {
  localStorage.clear(); ST.ozObyektlar = []; ST.yonalish = 'buyurtmachi'; ST.menRol = 'zakazchik';
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url);
    let j: unknown = { ok: true };
    if (u.includes('bolim=faoliyat')) j = { ok: true, turi: 'tashkilot', yonalishlar: [], faoliyat: ST.yonalish ? [{ yonalish: ST.yonalish }] : [] };
    else if (u.includes('bolim=obyektlar')) j = { ok: true, natija: [obyekt] };
    else if (u.includes('bolim=aloqalar')) j = { ok: true, natija: [{ id: 3, holat: 'faol', men_rol: ST.menRol, qarshi_nom: 'Qurilish A', qarshi_rol: 'pudratchi' }] };
    else if (u.includes('bolim=taqdimlar')) j = { ok: true, natija: [taqdim, { ...taqdim, id: 8, resurs: 'hujjat', nom: 'forma3.pdf', summa: null }] };
    else if (u.includes('bolim=bugun')) j = { ok: true, obyektlar: [bugunObyekt()], kutayotgan: { taqdim: {}, murojaat_menga_ochiq: 0, murojaat_tekshiruv: 0, murojaat_kechikkan: 0, tolov_xabar_kutilmoqda: 0 }, sana: '2026-12-25' };
    else if (u.includes('/api/loyihachi') && u.includes('royxat')) j = { ok: true, toplamlar: [] };
    return { status: 200, ok: true, json: async () => j, text: async () => JSON.stringify(j) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const qur = (el: React.ReactNode, yol = '/q/asboblar') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[yol]}>{el}</MemoryRouter></QueryClientProvider>);

describe('asboblar: o‘z obyekti yo‘q buyurtmachi/nazorat', () => {
  const nk = { superadmin: true, rol: 'superadmin' } as never;
  it('to‘rtta buzuq asbob va nazorat ro‘yxatidagi obyektli asboblar chiqarilmaydi', () => {
    const kodlar = ozObyektsizKatalog(asbobKatalogi(nk)).flatMap((g) => g.asboblar.map((a) => a.kod));
    for (const k of ['svod', 'pul', 'smeta-fakt', 'rahbar', 'aosr', 'maydon', 'foto', 'paket', 'nakop', 'ai-aosr']) expect(kodlar).not.toContain(k);
    for (const k of ['disk', 'aylanish', 'kontragent']) expect(kodlar).toContain(k);
    expect(faqatBuyurtmachiYokiNazorat(profillar(['buyurtmachi']))).toBe(true);
    expect(faqatBuyurtmachiYokiNazorat(profillar(['texnadzor']))).toBe(true);
    expect(faqatBuyurtmachiYokiNazorat(profillar(['buyurtmachi', 'bosh_pudratchi']))).toBe(false);
    expect(faqatBuyurtmachiYokiNazorat([])).toBe(false);
  });
  it.each(['buyurtmachi', 'texnadzor'])('%s: ekranda ham yo‘q, izoh bor', async (y) => {
    ST.yonalish = y;
    qur(<AsboblarBolim />);
    await screen.findByTestId('asbob-obyektsiz');
    expect(screen.getByTestId('asbob-disk')).toBeTruthy();
    fireEvent.click(screen.getByTestId('asbob-boshqalar'));
    for (const k of ['svod', 'pul', 'smeta-fakt', 'rahbar']) expect(screen.queryByTestId(`asbob-${k}`)).toBeNull();
    /* Texnik nazoratga AOSR qaytarilgan (egasi ruxsati); buyurtmachida yo'q. */
    expect(screen.queryAllByTestId('asbob-aosr').length > 0).toBe(y === 'texnadzor');
  });
  it('o‘z obyekti bor buyurtmachida asboblar qoladi', async () => {
    ST.ozObyektlar = [{ id: 1, nom: 'O‘zimniki' }];
    qur(<AsboblarBolim />);
    expect(await screen.findByTestId('asbob-svod')).toBeTruthy();
    expect(screen.queryByTestId('asbob-obyektsiz')).toBeNull();
  });
});

describe('foiz, avans, qabul holati', () => {
  it('bitta o‘nlik; asos boshqa bo‘lsa natija boshqa (ustamali 4,9 · ustamasiz 4)', () => {
    expect(foizMatni(bajarilishFoizi(418.66, 8600)!)).toBe('4,9');
    expect(foizMatni(bajarilishFoizi(347.27, 8600)!)).toBe('4');
  });
  it('avans = to‘langan − F2 (QQS bilan), faqat musbat va obyektga ajratilsa', () => {
    const o = bugunObyekt() as never;
    expect(yopilmaganAvans(o, [o])).toBe(1121.1);
    const kam = bugunObyekt({ tolangan: { summa: 100 } }) as never;
    expect(yopilmaganAvans(kam, [kam])).toBeNull();
    const nomalum = bugunObyekt({ tolangan: { summa: null } }) as never;
    expect(yopilmaganAvans(nomalum, [nomalum])).toBeNull();
    const ruxsatsiz = bugunObyekt({ f2: null }) as never;
    expect(yopilmaganAvans(ruxsatsiz, [ruxsatsiz])).toBeNull();
    const ikkinchi = bugunObyekt({ obyekt_id: 101 }) as never;
    expect(yopilmaganAvans(o, [o, ikkinchi])).toBeNull();
  });
  it('akt qabuli: qabul / yuborilmagan / aniqlab bo‘lmaydi', () => {
    expect(aktQabuli(11, [taqdim] as never)).toMatchObject({ holat: 'qabul' });
    expect(aktQabuli(12, [taqdim] as never)).toBe('yuborilmagan');
    expect(aktQabuli(12, [{ ...taqdim, manba_id: undefined }] as never)).toBeNull();
  });
  it('kabinet portfeli: avans hisoblangan deb yozilgan, F2 — pudratchi tasdiqlagan', async () => {
    qur(<BugunBolimi kompaniyaId={5} kompaniyaNomi="Sinov" />);
    expect((await screen.findByTestId('avans')).textContent).toMatch(/shundan avans \(hali yopilmagan\): 1\s121,1.*hisoblangan/);
    expect(screen.getByText('F2 — pudratchi tasdiqlagan (QQS bilan, ustama bilan)')).toBeTruthy();
    expect(screen.getAllByText(/QQSsiz — ustamali:/).length).toBeGreaterThan(0); expect(screen.queryByText(/ustamasiz:/)).toBeNull();
  });
  it('obyekt sahifasi: yuborilmagan akt «qabul qilinmagan» deb, foiz asosi yozilgan', async () => {
    qur(<Routes><Route path="/x/:aloqaId/:obyektId" element={<ObyektPortali qobiq />} /></Routes>, '/x/3/100');
    expect((await screen.findByTestId('qabul-12')).textContent).toBe('Sizga yuborilmagan — siz qabul qilmagansiz');
    expect(screen.getByTestId('qabul-11').textContent).toBe('Siz qabul qilgansiz');
    expect(screen.getByText('4,9 %')).toBeTruthy();
    expect(screen.getByText('F2 (ustamali, QQSsiz) / shartnoma (QQSsiz)')).toBeTruthy();
  });
});

describe('texnik nazorat: turi belgilanmagan ish joyi', () => {
  it('ulashilgan roldan profil: faqat hamma rol nazorat/buyurtmachi bo‘lsa', () => {
    const r = (menRol: string | null) => ({ menRol }) as never;
    expect(tezAmallar(roldanProfil([r('texnadzor')]))!.map((x) => x.nom)).toEqual(['Tekshiruvlar', 'Predpisaniyalar', 'Imzo va qabul navbati']);
    expect(roldanProfil([r('texnadzor'), r('pudratchi')])).toEqual([]);
    expect(roldanProfil([r(null)])).toEqual([]);
    expect(roldanProfil([])).toEqual([]);
  });
  it('asboblarda maydon, AOSR, foto taklif qilinadi (ulashilgan obyektda ishlaydi)', async () => {
    ST.yonalish = null; ST.menRol = 'texnadzor';
    qur(<AsboblarBolim />);
    await screen.findByTestId('asbob-obyektsiz');
    expect(screen.getByTestId('asbob-disk')).toBeTruthy();
    for (const k of ['maydon', 'aosr', 'foto']) expect(screen.queryAllByTestId(`asbob-${k}`).length).toBeGreaterThan(0);
  });
  it('muddat -5: odam tilidagi xato, so‘rov ketmaydi; yozilgan matn qayta ochilganda turadi', async () => {
    const forma = () => qur(<TekshiruvForma />, '/admin/nazorat/tekshiruv?aloqa=3&obyekt=100');
    const birinchi = forma();
    await screen.findByRole('option', { name: /Maktab/ });
    fireEvent.change(screen.getByLabelText('Joy (qavat, o‘q, uchastka)'), { target: { value: '3-qavat' } });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '-5' } });
    expect(screen.getByRole('alert').textContent).toContain('1 dan 60 kungacha');
    const oldin = (fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Qoralamani saqlash' }));
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(oldin);
    birinchi.unmount();
    forma();
    expect((await screen.findByTestId('tekshiruv-tiklandi')).textContent).toContain('tiklandi');
    expect((screen.getByLabelText('Joy (qavat, o‘q, uchastka)') as HTMLInputElement).value).toBe('3-qavat');
  });
});

describe('chizmalar va Ф-3', () => {
  it('buyurtmachi: yuklash formasi yo‘q, halol bo‘sh holat', async () => {
    qur(<ChizmaReestri />);
    expect((await screen.findByTestId('chizma-bosh')).textContent).toContain('Sizga hali chizma yuborilmagan');
    await waitFor(() => expect(screen.queryByText('Yangi chizma varag‘i')).toBeNull());
    expect(screen.queryByText('Qoralama')).toBeNull();
  });
  it('tur belgilanmagan, lekin aloqada o‘zi buyurtmachi — ham o‘qish rejimi', async () => {
    ST.yonalish = null;
    qur(<ChizmaReestri />);
    await waitFor(() => expect(screen.getByTestId('chizma-bosh').textContent).toContain('Sizga hali chizma yuborilmagan'));
    expect(screen.queryByText('Yangi chizma varag‘i')).toBeNull();
  });
  it('loyihachi: forma qoladi', async () => {
    ST.yonalish = 'loyihachi'; ST.menRol = 'loyihachi';
    qur(<ChizmaReestri />);
    expect(await screen.findByText('Yangi chizma varag‘i')).toBeTruthy();
  });
  it('hujjatlar ro‘yxatida Ф-3 va boshqa hujjat filtri', async () => {
    qur(<TaqdimlarInbox />);
    await screen.findByText('forma3.pdf');
    fireEvent.click(screen.getByRole('button', { name: /Ф-3 va boshqa hujjat/ }));
    expect(screen.queryByText('Ф-2 № 1')).toBeNull();
    expect(screen.getByText('forma3.pdf')).toBeTruthy();
  });
});
