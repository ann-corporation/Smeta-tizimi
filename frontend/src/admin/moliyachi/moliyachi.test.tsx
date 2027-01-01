/** Bank/investor sahifasi: ochilgan, ochilmagan, noma'lum va pul ko'rmaydigan a'zo; yozuv chaqiruvi yo'q. Ma'lumot sintetik. */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ joriy: { id: 32, nom: 'Bank N' } as { id: number; nom: string } | null }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: st.joriy }) }));
vi.mock('../../umumiy/kontekst/KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kompaniya kerak</div> }));
vi.mock('../zakazchik/NazoratTayinlash', () => ({ default: () => null }));
vi.mock('../zakazchik/BugunBolimi', () => ({ default: () => <div data-testid="buyurtmachi-kabineti" /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/kontekst/useTomonBoshqaradi', () => ({ useTomonBoshqaradi: () => true }));
vi.mock('../zakazchik/IchkiNazorat', () => ({ default: () => null }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<typeof import('../../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 101, nom: 'Maktab' }] })) }));

import MoliyachiKorinish from './MoliyachiKorinish';
import ZakazchikKabinet from '../zakazchik/ZakazchikKabinet';
import TomonlarAloqa from '../zakazchik/TomonlarAloqa';
import { moliyachiRolimi } from '../../api/t2-moliyachi';
import { profillar, tezAmallar } from '../../qobiq/tomon/asbobProfil';
import { partiyaKodi } from '../../qobiq/tomon/tomonPartiya';
import { TAKLIF_ROLLARI } from '../components/taklif-rollari';

const HAMMASI = { obyekt_holat: true, shartnoma_xulosa: true, fakt: true, f2: true, tolov_holati: true, foto: true, grafik: false };
const HECH = { obyekt_holat: true, shartnoma_xulosa: false, fakt: false, f2: false, tolov_holati: false, foto: false, grafik: false };
const obyekt = (o: Record<string, unknown> = {}) => ({ aloqa_id: 5, qarshi_nom: 'Qurilish A', obyekt_id: 101, obyekt_nom: 'Maktab', ruxsat: HAMMASI, shartnoma_raqam: 'K-7', shartnoma_summa: 1000, smeta: { qqs_bilan: 1100, narxsiz_soni: 0 },
  fakt: { qqs_bilan: 400, narxsiz_soni: 3 }, f2: { soni: 2, oxirgi_oy: '2027-01-01', qqs_bilan: 350 }, f3: { soni: 1, oxirgi_sana: '2027-01-31', summa: 300 }, tolangan: { soni: 4, oxirgi_sana: '2027-02-05', summa: 250 },
  muddat: { boshlanish: '2026-05-01', tugash: '2027-06-30', qolgan_kun: 117 }, foto: { soni: 9, oxirgi_sana: '2027-02-28', hujjatlar: [81, 80] }, ...o });
const yopiq = { ruxsat: HECH, shartnoma_raqam: null, shartnoma_summa: null, smeta: null, fakt: null, f2: null, f3: null, tolangan: null, muddat: null, foto: null };
const korinish = (obyektlar: unknown[], o: Record<string, unknown> = {}) => ({ ok: true, sana: '2027-03-03', pul_korinadi: true, aloqalar: [{ aloqa_id: 5, rol: 'bank', qarshi_kompaniya_id: 1, qarshi_nom: 'Qurilish A', obyekt_soni: obyektlar.length }], obyektlar, ...o });

let javob: (url: string) => unknown;
const chaqiruvlar: Array<{ url: string; usul: string }> = [];
beforeEach(() => {
  st.joriy = { id: 32, nom: 'Bank N' };
  chaqiruvlar.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { chaqiruvlar.push({ url: String(url), usul: init?.method ?? 'GET' }); return new Response(JSON.stringify(javob(String(url)))); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (d: unknown) => { javob = () => d; render(<MemoryRouter><MoliyachiKorinish /></MemoryRouter>); };

describe('ochilgan obyekt', () => {
  it('shartnoma, foiz, aktlar, to‘lov, muddat va fotolar; foiz — fakt / shartnoma', async () => {
    och(korinish([obyekt()]));
    const k = await screen.findByTestId('moliyachi-obyekt-101');
    expect(within(k).getByTestId('bajarilish').textContent).toBe('40%');
    for (const x of ['№ K-7', '2 ta akt', '1 ta hujjat', '4 ta to‘lov', 'shartnomaning 25%', '30.06.2027', '117 kun qoldi', '9 ta foto', 'narxsiz qator: 3 ta']) expect(k.textContent, x).toContain(x);
    expect(Array.from(k.querySelectorAll('img')).map((x) => x.getAttribute('src'))).toEqual(['/api/hujjat-ol?id=81', '/api/hujjat-ol?id=80']);
    expect(within(k).queryByTestId('ochilmagan')).toBeNull();
  });
  it('faqat bitta GET; yozuvchi chaqiruv ham, tugma ham yo‘q', async () => {
    och(korinish([obyekt()]));
    await screen.findByTestId('moliyachi-obyekt-101');
    expect(chaqiruvlar).toEqual([{ url: '/api/tomon?bolim=moliyachi&kompaniya_id=32', usul: 'GET' }]);
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
});

describe('bosh ekranda bitta obyekt', () => {
  it('faqat bosilgan obyekt kartasi: boshqasi ham, kompaniyalar ro‘yxati ham chiqmaydi', async () => {
    javob = () => korinish([obyekt(), obyekt({ obyekt_id: 102, obyekt_nom: 'Bog‘cha' })]); render(<MemoryRouter><MoliyachiKorinish faqat={{ aloqaId: 5, obyektId: 102 }} /></MemoryRouter>);
    expect((await screen.findByTestId('moliyachi-obyekt-102')).textContent).toContain('Bog‘cha');
    expect([screen.queryByTestId('moliyachi-obyekt-101'), screen.queryByTestId('moliyachi-aloqa-5')]).toEqual([null, null]);
  });
});

describe('ochilmagan, noma’lum, yo‘q — uchalasi boshqa-boshqa', () => {
  it('ochilmagan ko‘rsatkichlar ochiq aytiladi; 0 ham, «—» ham emas', async () => {
    och(korinish([obyekt(yopiq)]));
    const k = await screen.findByTestId('moliyachi-obyekt-101');
    const r = within(k).getAllByTestId('ochilmagan');
    expect(r).toHaveLength(7);
    r.forEach((x) => expect(x.textContent).toBe('Rahbar ochmagan'));
    expect(k.textContent).not.toMatch(/0%|—/);
  });
  it('ochilgan, lekin noma’lum: «—», 0 emas; sana va foto yo‘qligi so‘z bilan', async () => {
    och(korinish([obyekt({ shartnoma_summa: null, shartnoma_raqam: null, fakt: { qqs_bilan: null, narxsiz_soni: 0 }, f2: { soni: 0, oxirgi_oy: null, qqs_bilan: null }, f3: { soni: 0, oxirgi_sana: null, summa: null }, tolangan: { soni: 0, oxirgi_sana: null, summa: null }, muddat: { boshlanish: null, tugash: null, qolgan_kun: null }, foto: { soni: 0, oxirgi_sana: null, hujjatlar: [] } })]));
    const k = await screen.findByTestId('moliyachi-obyekt-101');
    expect(within(k).getByTestId('bajarilish').textContent).toBe('—');
    expect(k.textContent).toContain('Tugash sanasi kiritilmagan');
    expect(k.textContent).toContain('Hali foto yo‘q');
    expect(within(k).queryByTestId('ochilmagan')).toBeNull();
    expect(k.textContent).not.toMatch(/0%/);
  });
  it('fakt ochiq, shartnoma yopiq: foiz «—» va nima kerakligi aytiladi', async () => {
    och(korinish([obyekt({ ruxsat: { ...HAMMASI, shartnoma_xulosa: false }, shartnoma_summa: null, shartnoma_raqam: null, muddat: null })]));
    const k = await screen.findByTestId('moliyachi-obyekt-101');
    expect(within(k).getByTestId('bajarilish').textContent).toBe('—');
    expect(k.textContent).toContain('foiz uchun shartnoma ham ochilishi kerak');
    expect(within(k).getAllByTestId('ochilmagan')).toHaveLength(2);
  });
  it('pul ko‘rish huquqi yo‘q a’zo: bir qatorda sababi; sanoqlar qoladi, «rahbar ochmagan» deyilmaydi', async () => {
    och(korinish([obyekt({ shartnoma_summa: null, smeta: null, fakt: null, f2: { soni: 2, oxirgi_oy: '2027-01-01', qqs_bilan: null }, f3: { soni: 1, oxirgi_sana: null, summa: null }, tolangan: { soni: 4, oxirgi_sana: null, summa: null } })], { pul_korinadi: false }));
    expect((await screen.findByTestId('moliyachi-pulsiz')).textContent).toContain('pul ko‘rish huquqi yo‘q');
    const k = screen.getByTestId('moliyachi-obyekt-101');
    expect(k.textContent).toContain('2 ta akt');
    expect(within(k).getByTestId('bajarilish').textContent).toBe('—');
    expect(within(k).queryByTestId('ochilmagan')).toBeNull();
  });
});

describe('bo‘sh va xato holatlar', () => {
  it('hech kim ochmagan: tushuntirish; pul ogohlantirishi chiqmaydi', async () => {
    och({ ok: true, sana: '2027-03-03', pul_korinadi: false, aloqalar: [], obyektlar: [] });
    await screen.findByTestId('moliyachi-bosh');
    expect(screen.queryByTestId('moliyachi-pulsiz')).toBeNull();
  });
  it('aloqa bor, obyekt hali ochilmagan', async () => {
    och(korinish([]));
    expect((await screen.findByTestId('moliyachi-aloqa-5')).textContent).toContain('Rahbar hali obyekt ochmagan');
  });
  it('funksiya hali yo‘q — «yoqilmagan», xato emas', async () => {
    och({ ok: false, code: 'FUNKSIYA_YOQ' });
    await screen.findByTestId('moliyachi-yoqilmagan');
    expect(screen.queryByTestId('yuklash-xatosi')).toBeNull();
  });
  it('chala javob ({ok:true}) sahifani yiqitmaydi — xato va qayta urinish', async () => {
    och({ ok: true });
    expect((await screen.findByTestId('yuklash-xatosi')).textContent).toContain('Server javobi noto‘g‘ri');
  });
});

describe('kirish yo‘llari', () => {
  const kabinet = (rollar: string[]) => {
    javob = (u) => (u.includes('bolim=aloqalar') ? { ok: true, natija: rollar.map((men_rol, i) => ({ id: i + 1, holat: 'faol', men_rol })) } : { ok: true, natija: [] });
    render(<MemoryRouter initialEntries={['/admin/zakazchik']}><Routes><Route path="/admin/zakazchik" element={<ZakazchikKabinet />} /></Routes></MemoryRouter>);
  };
  it('hamma aloqam bank/investor/sug‘urta — kabinet o‘rnida faqat ko‘riladigan ko‘rinish', async () => { kabinet(['bank', 'sugurta']); expect(await screen.findByText('Bank va investor ko‘rinishi')).toBeTruthy(); expect(chaqiruvlar.some((x) => x.url.includes('bolim=moliyachi'))).toBe(true); });
  it('bitta buyurtmachi aloqasi bo‘lsa ham kabinet qoladi', async () => {
    kabinet(['bank', 'zakazchik']);
    await waitFor(() => expect(chaqiruvlar.length).toBeGreaterThanOrEqual(3));
    await new Promise((r) => setTimeout(r, 0));
    expect(chaqiruvlar.some((x) => x.url.includes('bolim=moliyachi'))).toBe(false);
    expect(screen.getByTestId('buyurtmachi-kabineti')).toBeTruthy();
  });
  it('profil: birinchi amal — shu sahifa; investor buyurtmachi profilida emas; pudratchi yo‘li ko‘rsatilmaydi', () => {
    for (const y of ['bank', 'investor', 'sugurta']) {
      expect(profillar([y]).map((p) => p.kod), y).toEqual(['moliyachi']);
      expect(tezAmallar(profillar([y]))?.[0].sahifa).toBe('zakazchik');
      expect(partiyaKodi([y])).not.toBeNull();
      expect(moliyachiRolimi(y)).toBe(true);
    }
    expect(partiyaKodi(['bank', 'bosh_pudratchi'])).toBeNull();
    expect(TAKLIF_ROLLARI.map((r) => r.kalit)).toEqual(expect.arrayContaining(['bank', 'investor']));
  });
});

describe('«Tomonlar aloqasi»: bankka ruxsat berish', () => {
  const aloqalar = (qarshi_rol: string) => {
    const a = { id: 5, holat: 'faol', turi: 'moliya', nom: null, men_taklif_qildim: true, men_rol: 'pudratchi', qarshi_rol, qarshi_kompaniya_id: 32, qarshi_nom: 'Bank N', qarshi_inn: null, kod_kutilmoqda: false, berilgan_grant_soni: 0, olingan_grant_soni: 0, kelgan_ochiq_taqdim: 0, yuborilgan_ochiq_taqdim: 0 };
    javob = (u) => (u.includes('bolim=aloqalar') ? { ok: true, natija: [a] }
      : u.includes('bolim=resurslar') ? { ok: true, natija: [{ kalit: 'f2', nom: 'F2', nom_ru: null, guruh: 'hujjat', amallar: ['korish', 'tafsilot'] }, { kalit: 'aosr', nom: 'АОСР', nom_ru: null, guruh: 'hujjat', amallar: ['korish', 'izoh', 'qaror'] }, { kalit: 'x', nom: 'Faqat qaror', nom_ru: null, guruh: 'hujjat', amallar: ['qaror'] }] }
      : u.includes('bolim=aloqa&') ? { ok: true, aloqa: a, berilgan: [], olingan: [], hodisalar: [] } : { ok: true, natija: [] });
    render(<MemoryRouter><TomonlarAloqa /></MemoryRouter>);
  };
  it('faqat ko‘rish amallari taklif qilinadi va hech narsa o‘zi ochilmasligi aytiladi', async () => {
    aloqalar('bank');
    (await screen.findByText('Bank N')).click();
    expect((await screen.findByTestId('moliyachi-ruxsat-izoh')).textContent).toContain('Hech narsa o‘zi ochilmaydi');
    expect(screen.queryByLabelText('qaror')).toBeNull();
    expect(screen.queryByLabelText('izoh')).toBeNull();
    expect(screen.getAllByLabelText('korish')).toHaveLength(2);
    expect(screen.queryByText('Faqat qaror')).toBeNull();
  });
  it('buyurtmachida hamma amal qoladi', async () => {
    aloqalar('zakazchik');
    (await screen.findByText('Bank N')).click();
    expect((await screen.findAllByLabelText('qaror')).length).toBe(2);
    expect(screen.queryByTestId('moliyachi-ruxsat-izoh')).toBeNull();
  });
});
