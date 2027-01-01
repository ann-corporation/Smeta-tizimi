/** Ikkinchi tomon: ulashilgan obyektlar, aynan topshiriq, ish joyiga o'tish, tomon asboblari, modullar oynasi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const ST = vi.hoisted(() => ({ tanla: vi.fn(), direktor: true }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: false, foydalanuvchi: { id: 1 }, tanla: ST.tanla, kompaniyalar: [{ id: 5, nom: 'Nazorat' }, { id: 7, nom: 'Boshqa MCHJ' }], joriy: { id: 5, rol: 'pto', permissions: [], is_director: ST.direktor } }) }));
vi.mock('../../api/modullarim', async (asl) => ({ ...(await asl<object>()), useModulTanlov: () => ({ data: { tanlangan: [], tartib: [], versiya: 0 } }) }));
vi.mock('../../components/modullarim/ModullarimTanlagich', () => ({ ModullarimTanlagich: () => <div data-testid="tanlagich" /> }));

import { boshqaIshJoyi, ulashilganlar, useUlashilgan } from './ulashilgan';
import { UlashilganRoyxat } from './UlashilganRoyxat';
import { UlashilganOyna } from './UlashilganOyna';
import { TopshiriqOyna } from './TopshiriqOyna';
import { ishingizBirinchi, profillar, tezAmallar } from './asbobProfil';
import { TomonIshingiz, useTomonTuri } from './TomonIshingiz';
import { asbobKatalogi } from '../asbobKatalog';
import { ModullarimBirinchi } from '../../components/modullarim/ModullarimBirinchi';

const grant = { aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', qarshi_rol: 'pudratchi', obyekt_id: 100, obyekt_nom: 'Maktab', shartnoma: null, f2: null, kutayotgan_taqdim: 2 };
const aloqa = { id: 3, men_rol: 'texnadzor' };
const mun = (kompaniya_id: number, sabab: 'egasi' | 'bitim', nom: string) => ({ kompaniya_id, kompaniya_nom: nom, sabab, rol: 'nazoratchi', bitim_id: sabab === 'bitim' ? 40 : null, bitim_turi: null, bitim_nom: null });
const um = (obyekt_id: number, nom: string, m: ReturnType<typeof mun>[]) => ({ obyekt_id, nom, tur: null, hudud: null, manzil: null, holat: null, bosqich: 'qurilish', boshqaruvchi: 'Qurilish B', eng_kuchli: 'nazoratchi', munosabatlar: m });

const yuborilgan: Record<string, unknown>[] = [];
let javob: (url: string, body: Record<string, unknown> | null) => unknown;
beforeEach(() => {
  yuborilgan.length = 0; ST.tanla.mockReset(); ST.direktor = true; localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
    const body = init?.body ? JSON.parse(init.body) as Record<string, unknown> : null;
    if (body) yuborilgan.push(body);
    const j = javob(String(url), body);
    return { status: 200, json: async () => j, text: async () => JSON.stringify(j) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
const qur = (el: React.ReactNode, yol = '/q/bosh') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[yol]}>{el}<Joy /></MemoryRouter></QueryClientProvider>);

const oqish = (url: string) => {
  if (url.includes('bolim=obyektlar')) return { ok: true, natija: [grant] };
  if (url.includes('bolim=aloqalar')) return { ok: true, natija: [aloqa] };
  if (url.includes('umumiy=1')) return { ok: true, obyektlar: [um(200, 'Poliklinika', [mun(5, 'bitim', 'Nazorat')]), um(300, 'Ombor binosi', [mun(7, 'egasi', 'Boshqa MCHJ')])] };
  return { ok: true };
};

function Sinov({ obyekt }: { obyekt?: number }) {
  const u = useUlashilgan(5, new Set<number>());
  return <><UlashilganRoyxat u={u} />{obyekt != null && <UlashilganOyna obyektId={obyekt} u={u} ozYuklanmoqda={false} orqaga={null} />}</>;
}

describe('ulashilgan obyektlar', () => {
  it('grant va bitim birlashadi; o‘zimniki va boshqa ish joyiniki kirmaydi', () => {
    const r = ulashilganlar([grant as never], [aloqa as never], [um(200, 'Poliklinika', [mun(5, 'bitim', 'Nazorat')]), um(300, 'X', [mun(7, 'egasi', 'B')]), um(400, 'Y', [mun(5, 'egasi', 'Nazorat')])], 5, new Set());
    expect(r.map((x) => [x.obyektId, x.menRol, x.egaNom, x.aloqaId, x.bitimId])).toEqual([[100, 'texnadzor', 'Qurilish A', 3, null], [200, 'nazoratchi', 'Qurilish B', null, 40]]);
    expect(ulashilganlar([grant as never], [], [], 5, new Set([100]))).toEqual([]);
  });

  it('boshqa ish joyidagi obyekt topiladi; shu ish joyiniki — yo‘q', () => {
    const u = [um(300, 'Ombor binosi', [mun(7, 'egasi', 'Boshqa MCHJ')])];
    expect(boshqaIshJoyi(u, 5, 300)).toEqual({ nom: 'Ombor binosi', kompaniyaId: 7, kompaniyaNom: 'Boshqa MCHJ' });
    expect(boshqaIshJoyi(u, 7, 300)).toBeNull();
    expect(boshqaIshJoyi(u, 5, 999)).toBeNull();
  });

  it('ro‘yxatda egasi va mening rolim yozilgan', async () => {
    javob = oqish; qur(<Sinov />);
    const q = await screen.findByTestId('ulashilgan-100');
    expect(q.textContent).toContain('Bosh pudratchi: Qurilish A');
    expect(q.textContent).toContain('Siz: Texnik nazorat');
    expect(screen.getByTestId('ulashilgan-200')).toBeTruthy();
    expect(screen.queryByTestId('ulashilgan-300')).toBeNull();
  });

  it('bank ochgan obyektida qaror va predpisaniya tugmalari yo‘q: faqat ko‘riladigan karta', async () => {
    const chaqiruv: string[] = [];
    javob = (url) => { chaqiruv.push(url); return url.includes('bolim=aloqalar') ? { ok: true, natija: [{ id: 3, men_rol: 'bank' }] }
      : url.includes('bolim=moliyachi') ? { ok: true, sana: '2027-03-03', pul_korinadi: true, aloqalar: [{ aloqa_id: 3, rol: 'bank', qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', obyekt_soni: 1 }],
        obyektlar: [{ aloqa_id: 3, qarshi_nom: 'Qurilish A', obyekt_id: 100, obyekt_nom: 'Maktab', ruxsat: {}, shartnoma_summa: null }] } : oqish(url); };
    qur(<Sinov obyekt={100} />);
    expect((await screen.findByTestId('moliyachi-obyekt-100')).textContent).toContain('Maktab');
    expect(screen.queryByTestId('tomon-amallar')).toBeNull();
    expect(chaqiruv.some((u) => /bolim=(zakazchik|bugun|portal)/.test(u))).toBe(false);
  });

  it('boshqa ish joyidagi obyekt: bir bosishda o‘tib ochish', async () => {
    javob = oqish; qur(<Sinov obyekt={300} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Boshqa MCHJ ish joyiga o‘tib ochish' }));
    expect(ST.tanla).toHaveBeenCalledWith(7);
  });

  it('ochilmagan obyekt: aniq xabar (bo‘sh Bosh emas)', async () => {
    javob = oqish; qur(<Sinov obyekt={999} />);
    expect(await screen.findByTestId('obyekt-ochilmagan')).toBeTruthy();
  });

  it('faqat {ok:true} javob: yiqilmaydi, xato va qayta urinish', async () => {
    javob = () => ({ ok: true }); qur(<Sinov />);
    expect(await screen.findByTestId('ulashilgan-xato')).toBeTruthy();
  });
});

const topshiriq = { id: 11, tur: 'tekshiruv', holat: 'berildi', sarlavha: 'Plita armaturasi', matn: '3-qavat', muddat: '2026-12-20', obyekt_id: 100, obyekt_nom: 'Maktab', beruvchi_kompaniya_id: 9, beruvchi_nom: 'Qurilish A', ijrochi_kompaniya_id: 5, ijrochi_foydalanuvchi_id: null, oxirgi_izoh: null, versiya: 1, yaratildi: '', yangilandi: '' };

describe('TopshiriqOyna', () => {
  it('kimdan (kompaniya), obyekt; «olish» ishni qabul qilishdan alohida', async () => {
    javob = (url) => (url.includes('yonalish=menga') ? { ok: true, qatorlar: [topshiriq] } : { ok: true, qatorlar: [] });
    qur(<TopshiriqOyna id={11} orqaga={null} />);
    expect(await screen.findByText('Qurilish A')).toBeTruthy();
    expect(screen.getByTestId('amal-qabul_qilindi').textContent).toBe('Topshiriqni olaman');
    expect(screen.queryByTestId('ish-qarori')).toBeNull();
    fireEvent.click(screen.getByTestId('amal-rad'));
    expect((await screen.findByTestId('topshiriq-xato')).textContent).toBe('Sababini yozing.');
    expect(yuborilgan).toHaveLength(0);
  });

  it('ish qarori: rad sababsiz ketmaydi; sabab bilan bajarilmoqda -> bajarildi + matn', async () => {
    javob = (url, body) => (body ? { ok: true, versiya: Number(body.kutilgan_versiya) + 1 } : url.includes('yonalish=menga') ? { ok: true, qatorlar: [{ ...topshiriq, holat: 'qabul_qilindi', versiya: 2 }] } : { ok: true, qatorlar: [] });
    qur(<TopshiriqOyna id={11} orqaga={null} />);
    fireEvent.click(await screen.findByTestId('qaror-rad'));
    expect(yuborilgan).toHaveLength(0);
    fireEvent.change(screen.getByTestId('topshiriq-izoh'), { target: { value: 'Himoya qatlami 15 mm' } });
    fireEvent.click(screen.getByTestId('qaror-rad'));
    await waitFor(() => expect(yuborilgan).toHaveLength(2));
    expect(yuborilgan.map((b) => [b.holat, b.kutilgan_versiya, b.izoh])).toEqual([['bajarilmoqda', 2, undefined], ['bajarildi', 3, 'Ish rad etildi. Himoya qatlami 15 mm']]);
  });

  it('faqat {ok:true}: ro‘yxat o‘rniga xato, sahifa yiqilmaydi; amal javobida versiya yo‘q — ikkinchi so‘rov ketmaydi', async () => {
    javob = () => ({ ok: true });
    qur(<TopshiriqOyna id={11} orqaga={null} />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    cleanup();
    javob = (url, body) => (body ? { ok: true } : url.includes('yonalish=menga') ? { ok: true, qatorlar: [{ ...topshiriq, holat: 'qabul_qilindi' }] } : { ok: true, qatorlar: [] });
    qur(<TopshiriqOyna id={11} orqaga={null} />);
    fireEvent.click(await screen.findByTestId('qaror-qabul'));
    await screen.findByTestId('topshiriq-xato');
    expect(yuborilgan).toHaveLength(1);
  });
});

describe('tomon asboblari', () => {
  const nk = { superadmin: true, rol: 'superadmin' };
  it('tartib o‘zgaradi, birorta asbob yo‘qolmaydi', () => {
    const asl = asbobKatalogi(nk as never);
    const yangi = ishingizBirinchi(asl, profillar(['texnadzor']));
    const kodlar = (g: typeof asl) => g.flatMap((x) => x.asboblar.map((a) => a.kod)).sort();
    expect(yangi[0].kod).toBe('sizning');
    expect(yangi[0].asboblar.slice(0, 2).map((a) => a.kod)).toEqual(['aosr', 'maydon']);
    expect(kodlar(yangi)).toEqual(kodlar(asl));
    expect(ishingizBirinchi(asl, profillar([]))).toEqual(asl);
  });

  it('bank va investorda kabinet kartasi «Buyurtmachi kabineti» deb atalmaydi; bir necha turda umumiy nom', () => {
    const nom = (y: string[]) => ishingizBirinchi(asbobKatalogi({ superadmin: true, rol: 'boss', permissions: [] }), profillar(y))[0].asboblar.find((a) => a.kod === 'zakazchik')?.nom;
    expect(nom(['bank'])).toBe('Sizga ochilgan obyektlar'); expect(nom(['investor'])).toBe('Sizga ochilgan obyektlar');
    expect(nom(['buyurtmachi'])).toBe('Buyurtmachi kabineti'); expect(nom(['buyurtmachi', 'bank'])).toBe('Buyurtmachi kabineti');
  });

  it('tez amallar: pudratchi va turi yo‘q — odatdagidek; nazorat va buyurtmachi — o‘z ishlari', () => {
    expect(tezAmallar(profillar([]))).toBeNull();
    expect(tezAmallar(profillar(['bosh_pudratchi']))).toBeNull();
    expect(tezAmallar(profillar(['texnadzor']))?.map((x) => x.sahifa)).toEqual(['nazorat', 'murojaatlar', 'taqdimlar']);
    expect(tezAmallar(profillar(['buyurtmachi']))?.map((x) => x.nom)).toEqual(['Aktlar', 'To‘lovlar', 'Chizmalar']);
  });

  function Tur() { const tur = useTomonTuri(); return <TomonIshingiz tur={tur} nk={nk as never} />; }
  it('tur yo‘q: bir bosishda saqlanadi', async () => {
    javob = (_u, body) => (body ? { ok: true, soni: 1 } : { ok: true, turi: 'tashkilot', ochiq_profil: false, stir_holat: null, yonalishlar: [], faoliyat: [] });
    qur(<Tur />);
    fireEvent.click(await screen.findByTestId('tomon-turi-texnadzor'));
    expect(await screen.findByTestId('tomon-ishingiz')).toBeTruthy();
    expect(yuborilgan[0]).toMatchObject({ amal: 'faoliyat_saqla', faoliyatlar: [{ yonalish: 'texnadzor' }] });
  });
  it('direktor bo‘lmasa so‘ralmaydi; faqat {ok:true} javobda jim', async () => {
    ST.direktor = false; javob = () => ({ ok: true });
    qur(<Tur />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('tomon-turi-sorov')).toBeNull();
  });
});

describe('modullar oynasi', () => {
  it('Escape va fon bosilishi «Keyinroq» kabi yopadi', async () => {
    javob = () => ({ ok: true });
    qur(<ModullarimBirinchi kompaniyaId={5} />);
    await screen.findByTestId('modullarim-fon');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('tanlagich')).toBeNull();
    expect(localStorage.getItem('fz-modullarim-korildi:5')).toBe('1');
    cleanup(); localStorage.clear();
    qur(<ModullarimBirinchi kompaniyaId={5} />);
    fireEvent.click(await screen.findByTestId('modullarim-fon'));
    expect(screen.queryByTestId('tanlagich')).toBeNull();
  });
  it('birinchi F-2 hali yo‘q — oyna birinchi qadamlarni to‘smaydi', async () => {
    javob = (_u, body) => ((body as { soro?: string } | undefined)?.soro === 'faollik_holat_v1' ? { ok: true, natija: { f2: false, tayyor: false } } : { ok: true });
    qur(<ModullarimBirinchi kompaniyaId={5} />);
    await waitFor(() => expect(yuborilgan.some((x) => (x as { soro?: string })?.soro === 'faollik_holat_v1')).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('modullarim-fon')).toBeNull();
  });
});
