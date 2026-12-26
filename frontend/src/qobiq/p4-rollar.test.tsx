/** Tomonlar ish joyi: profillar, «Mavqe», ulashilgan + o'z obyektlari, raqam bo'yicha qidiruv. Ma'lumot sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const ST = vi.hoisted(() => ({ ozObyektlar: [] as { id: number; nom: string }[] }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: true, foydalanuvchi: { id: 1 }, joriy: { id: 77, nom: 'Sinov', rol: 'boss', is_director: true } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: true, rol: 'superadmin' }) }));
vi.mock('../api/t2-obyektlar-kesh', async (asl) => ({ ...(await asl<object>()), useT2ObyektlarRoyxati: () => ({ obyektlar: ST.ozObyektlar, xato: '', yuklanmoqda: false }) }));

import { AsboblarBolim } from './AsboblarBolim';
import { ASBOB_KATALOG } from './asbobKatalog';
import { korinadiganlar, useKorinadiganObyektlar } from './korinadiganObyektlar';
import { mavqeYonalishi, profillar, SUB_OBYEKTSIZ_ASBOBLARI, TOMON_PROFILLARI_KORINISH } from './tomon/asbobProfil';
import { egaYorligi, rolNomi } from './tomon/ulashilgan';
import { UlashilganOyna } from './tomon/UlashilganOyna';
import { TomonUy } from './tomon/TomonUy';
import { TilTugmalari } from './TilTugmalari';
import { tilSoroviMi } from './tilTanlov';
import { YolIzi } from './YolIzi';
import { ProfilForma } from '../components/akkaunt/ProfilForma';
import { ProfilBolimi } from '../components/akkaunt/Bolimlar';
import { PROFIL } from '../components/akkaunt/test-yordam';
import { TilChegarasi } from '../i18n/TilTanlagich';
import { lugatniYukla, tilOl, _tilniTestdaQoy } from '../i18n/til';
import { QidiruvProvider, useQobiqQidiruv } from './QobiqUstBar';
import { aktYozuvlari, chizmaYozuvlari, rfqYozuvlari, shartnomaYozuvlari } from '../umumiy/ui/yozuvQidiruv';
import { yozuvQidir } from '../lib/reestr/qidiruv';

let mavqe: string | null = null;
let javob: (url: string) => unknown;
beforeEach(() => {
  mavqe = null; ST.ozObyektlar = []; localStorage.clear();
  javob = (u) => {
    if (u.includes('/api/company?profile=')) return { ok: true, profil: { mavqe } };
    if (u.includes('bolim=faoliyat')) return { ok: true, turi: 'tashkilot', yonalishlar: [], faoliyat: [] };
    return { ok: true };
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { const j = javob(String(url)); return { status: 200, ok: true, json: async () => j, text: async () => JSON.stringify(j) }; }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const mijoz = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const oram = ({ children }: { children: ReactNode }) => <QueryClientProvider client={mijoz()}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider>;

describe('tomon profillari', () => {
  const kodlar = new Set(ASBOB_KATALOG.asboblar.map((a) => a.kod));
  const OZ_SAHIFA: Record<string, string> = { buyurtmachi: 'zakazchik', loyihachi: 'loyihachi', laboratoriya: 'laboratoriya', yetkazuvchi: 'yetkazuvchi', subpudratchi: 'subpudrat' };

  it('har tomonda 6–10 ta mavjud karta, o‘z sahifasi birinchi', () => {
    for (const p of TOMON_PROFILLARI_KORINISH.filter((x) => x.kod !== 'bosh-pudratchi')) {
      expect(p.asboblar.length, p.kod).toBeGreaterThanOrEqual(6);
      expect(p.asboblar.length, p.kod).toBeLessThanOrEqual(10);
      expect(p.asboblar.filter((k) => !kodlar.has(k)), p.kod).toEqual([]);
      if (OZ_SAHIFA[p.kod]) expect(p.asboblar[0]).toBe(OZ_SAHIFA[p.kod]);
    }
    expect(SUB_OBYEKTSIZ_ASBOBLARI.filter((k) => !kodlar.has(k))).toEqual([]);
    expect(profillar(['texnadzor'])[0].asboblar).toContain('nazorat');
  });

  it('loyihachi, laboratoriya, nazorat, yetkazuvchi, subpudratchi birinchi ro‘yxatda pudratchi moliya/kadr asbobi yo‘q', () => {
    for (const y of ['loyihachi', 'laboratoriya', 'texnadzor', 'yetkazuvchi', 'subpudratchi']) {
      const a = profillar([y])[0].asboblar;
      for (const k of ['pul', 'svod', 'rahbar', 'buxg', 'xodim', 'tabel', 'ishhaqi', 'f3', 'qarzdor']) expect(a, `${y}: ${k}`).not.toContain(k);
    }
  });

  it('mavqe: tomon yo‘nalishi; pudratchi va noma’lum — yo‘q', () => {
    expect(mavqeYonalishi('zakazchik')).toBe('buyurtmachi');
    expect(mavqeYonalishi('laboratoriya')).toBe('laboratoriya');
    expect(mavqeYonalishi('texnadzor')).toBe('texnadzor');
    expect(mavqeYonalishi('pudratchi')).toBeNull();
    expect(mavqeYonalishi('boshqa')).toBeNull();
    expect(mavqeYonalishi(null)).toBeNull();
  });

  it.each([['laboratoriya', 'laboratoriya'], ['texnadzor', 'aosr'], ['loyihachi', 'loyihachi'], ['yetkazuvchi', 'yetkazuvchi']])('«Mavqe» %s: ro‘yxat o‘z asbobidan boshlanadi', async (m, birinchi) => {
    mavqe = m; ST.ozObyektlar = [{ id: 1, nom: 'Namuna' }];
    render(<AsboblarBolim />, { wrapper: oram });
    const bolim = await screen.findByTestId('asbob-bolim-sizning');
    expect(bolim.querySelector('[data-testid^="asbob-"]')?.getAttribute('data-testid')).toBe(`asbob-${birinchi}`);
    expect(screen.queryByTestId('tomon-turi-sorov')).toBeNull();
    /* Qolganlari yashirilmagan — «Boshqa asboblar»da. */
    if (screen.getByTestId('asbob-boshqalar').getAttribute('aria-expanded') !== 'true') fireEvent.click(screen.getByTestId('asbob-boshqalar'));
    expect(screen.getByTestId('asbob-buxg')).toBeTruthy();
  });

  it('o‘z obyekti yo‘q nazorat: «Texnik nazorat» kartasi bor', async () => {
    mavqe = 'texnadzor';
    render(<AsboblarBolim />, { wrapper: oram });
    expect(await screen.findByTestId('asbob-nazorat')).toBeTruthy();
  });

  it('rol nomlari xom kalit ko‘rsatmaydi', () => {
    expect(rolNomi('bosh_pudratchi')).toBe('Bosh pudratchi');
    expect(egaYorligi('bosh_pudratchi')).toBe('Bosh pudratchi');
    expect(rolNomi('tashuvchi')).toBe('Tashuvchi');
  });
});

const grant = { aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Qurilish A', qarshi_rol: 'bosh_pudratchi', obyekt_id: 100, obyekt_nom: 'Maktab', shartnoma: null, f2: null, kutayotgan_taqdim: 1 };

describe('ko‘radigan obyektlar', () => {
  it('o‘ziniki va ulashilgan; narx faqat o‘z va buyurtmachida; buzuq qator tushadi', () => {
    const u = (obyektId: number, menRol: string) => ({ obyektId, nom: 'U' + obyektId, egaNom: 'A', egaRol: null, menRol, aloqaId: 3, bitimId: null, kutayotgan: null });
    const r = korinadiganlar([{ id: 1, nom: 'O' }, { id: 0, nom: 'buzuq' }], [u(2, 'texnadzor'), u(3, 'zakazchik'), u(1, 'subpudratchi')]);
    expect(r.map((x) => [x.id, x.manba, x.narxKorinadi, x.faqatOqish])).toEqual([[1, 'oz', true, false], [2, 'ulashilgan', false, true], [3, 'ulashilgan', true, true]]);
  });

  it('hook: ulashilgan obyekt o‘z ro‘yxatiga qo‘shiladi', async () => {
    ST.ozObyektlar = [{ id: 1, nom: 'O' }];
    javob = (url) => (url.includes('bolim=obyektlar') ? { ok: true, natija: [grant] } : url.includes('bolim=aloqalar') ? { ok: true, natija: [{ id: 3, men_rol: 'laboratoriya' }] } : { ok: true, obyektlar: [] });
    const { result } = renderHook(() => useKorinadiganObyektlar(77), { wrapper: oram });
    await waitFor(() => expect(result.current.obyektlar).toHaveLength(2));
    expect(result.current.obyektlar[1]).toMatchObject({ id: 100, rol: 'laboratoriya', narxKorinadi: false });
  });

  it('hook: faqat {ok:true} javobda yiqilmaydi, o‘zinikilar qoladi', async () => {
    ST.ozObyektlar = [{ id: 1, nom: 'O' }]; javob = () => ({ ok: true });
    const { result } = renderHook(() => useKorinadiganObyektlar(77), { wrapper: oram });
    await waitFor(() => expect(result.current.yuklanmoqda).toBe(false));
    expect(result.current.obyektlar.map((x) => x.id)).toEqual([1]);
    expect(result.current.xato).toBe(true);
  });

  it('ulashilgan obyektdan qabul navbati shu obyekt bilan ochiladi (obyekt= emas)', () => {
    const o = { obyektId: 100, nom: 'Maktab 5', egaNom: 'A', egaRol: 'bosh_pudratchi', menRol: 'texnadzor', aloqaId: 3, bitimId: null, kutayotgan: 1 };
    render(<UlashilganOyna obyektId={100} u={{ royxat: [o], umumiy: [], aloqalar: [], yuklanmoqda: false, xato: false, qayta: () => undefined }} ozYuklanmoqda={false} orqaga={null} />, { wrapper: oram });
    expect(screen.getByTestId('tomon-qabul').getAttribute('href')).toBe('/q/a/taqdimlar?taqdim_obyekt=100&obyekt_nom=Maktab%205');
  });
});

describe('raqam bo‘yicha qidiruv', () => {
  const top = (y: { matn: string; nom: string }[], q: string) => yozuvQidir(y, q, (x) => x.matn, 5).map((x) => x.nom);

  it('F2-11, shartnoma raqami, RFQ #42, chizma nomi', async () => {
    javob = (u) => {
      if (u.includes('/api/loyihachi')) return { ok: true, toplamlar: [{ id: 5, marka: 'КЖ', varaq: '2', nom: 'SINOV poydevor', obyekt_nom: 'Maktab' }] };
      return { ok: true, natija: { ok: true, qatorlar: [{ id: 1, raqam: '11', obyekt: 'Maktab', obyekt_id: 100 }] } };
    };
    expect(top(await aktYozuvlari(77), 'F2-11')).toEqual(['F2 № 11']);
    expect(top(await chizmaYozuvlari(77), 'sinov poydevor')).toEqual(['КЖ 2 — SINOV poydevor']);
    javob = () => ({ ok: true, rows: [{ id: 42, nom: 'Armatura', raqam: 'BP-2026/015' }], qatorlar: [{ id: 42, nom: 'Armatura', raqam: 'BP-2026/015' }] });
    expect(top(await rfqYozuvlari(), 'RFQ #42')).toEqual(['RFQ #42 — Armatura']);
    expect(top(await shartnomaYozuvlari(77), 'bp-2026/015')).toEqual(['№ BP-2026/015 — Armatura']);
  });

  it('faqat {ok:true} javob: har manba bo‘sh ro‘yxat beradi, yiqilmaydi', async () => {
    javob = () => ({ ok: true });
    await expect(aktYozuvlari(77)).resolves.toEqual([]);
    await expect(chizmaYozuvlari(77)).resolves.toEqual([]);
    await expect(rfqYozuvlari()).resolves.toEqual([]);
    await expect(shartnomaYozuvlari(77)).resolves.toEqual([]);
  });

  it('qidiruv matni boshqa sahifaga o‘tganda tozalanadi', () => {
    let otish!: (x: string) => void;
    function Sinov() {
      otish = useNavigate();
      const { q, setQ } = useQobiqQidiruv();
      return <input aria-label="q" value={q} onChange={(e) => setQ(e.target.value)} />;
    }
    render(<MemoryRouter initialEntries={['/q/bosh']}><QidiruvProvider><Sinov /></QidiruvProvider></MemoryRouter>);
    const maydon = screen.getByLabelText('q') as HTMLInputElement;
    fireEvent.change(maydon, { target: { value: 'laboratoriya' } });
    act(() => otish('/q/bosh?o=1'));
    expect(maydon.value).toBe('laboratoriya');
    act(() => otish('/q/asboblar'));
    expect(maydon.value).toBe('');
  });
});

describe('tomon uyi (Bosh)', () => {
  const nk = { superadmin: true, rol: 'superadmin' } as never;
  const kartalar = () => [...screen.queryByTestId('uy')?.querySelectorAll('a') ?? []].map((a) => a.getAttribute('data-testid'));

  it.each(['laboratoriya', 'texnadzor', 'loyihachi', 'yetkazuvchi', 'subpudratchi'])('%s: o‘z asboblari, 6–10 karta', (y) => {
    render(<TomonUy id="uy" profil={profillar([y])} nk={nk} ozBor={false} />, { wrapper: oram });
    expect(kartalar().length).toBeGreaterThanOrEqual(6);
    expect(kartalar().length).toBeLessThanOrEqual(10);
    expect(kartalar()).not.toContain('uy-buxg');
  });

  it('bosh pudratchi va turi noma’lum: blok yo‘q', () => {
    render(<><TomonUy id="uy" profil={profillar(['bosh-pudratchi'])} nk={nk} ozBor /><TomonUy id="uy" profil={[]} nk={nk} ozBor /></>, { wrapper: oram });
    expect(screen.queryByTestId('uy')).toBeNull();
  });
});

describe('til almashtirish', () => {
  afterEach(() => _tilniTestdaQoy('uz'));

  it('tugma ko‘rinadigan matnni almashtiradi va profilga ham yozadi', async () => {
    await lugatniYukla();
    render(<TilChegarasi><TilTugmalari id="til" /></TilChegarasi>);
    expect(screen.getByRole('group', { name: 'Til' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('til-ru'));
    expect(screen.queryByRole('group', { name: 'Til' })).toBeNull();
    expect(screen.getByTestId('til-ru').getAttribute('aria-pressed')).toBe('true');
    expect(tilOl()).toBe('ru');
    const post = vi.mocked(fetch).mock.calls.find((c) => String(c[0]) === '/api/profil')!;
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({ amal: 'yangila', til: 'ru' });
  });

  it('profil: joriy til ko‘rinadi, «—» yo‘q', () => {
    render(<ProfilForma profil={{ ...PROFIL, til: null }} />, { wrapper: oram });
    const tanlagich = screen.getByLabelText('Interfeys tili') as HTMLSelectElement;
    expect(tanlagich.value).toBe('uz');
    expect([...tanlagich.options].map((o) => o.value)).toEqual(['uz', 'uz-Cyrl', 'ru', 'en']);
  });

  it('«Men → Profil»da bitta til boshqaruvi', async () => {
    javob = (u) => (u === '/api/profil' ? { ok: true, profil: PROFIL, sessiya: null } : { ok: true });
    render(<ProfilBolimi />, { wrapper: oram });
    await screen.findByLabelText('Interfeys tili');
    const tilli = [...document.querySelectorAll('select')].filter((s) => [...s.options].some((o) => o.value === 'ru'));
    expect(tilli).toHaveLength(1);
  });

  it('qidiruv «til», «язык», «language» so‘rovini taniydi', () => {
    for (const q of ['til', 'ilova tili', 'язык', 'language', 'lang']) expect(tilSoroviMi(q), q).toBe(true);
    for (const q of ['tilla', 'sotilgan', 'beton', '']) expect(tilSoroviMi(q), q).toBe(false);
  });
});
describe('qayerdaman va sevimlilar', () => {
  const sahifa = { kalit: 'fakt', nom: 'Fakt', yol: '/q/a/fakt' };

  it('bo‘lim havola, sahifa va obyekt ko‘rinadi; yulduzcha saqlaydi va olib tashlaydi', () => {
    render(<YolIzi uid={1} kid={77} sahifa={sahifa} obyekt="Maktab" />, { wrapper: oram });
    const iz = screen.getByTestId('yol-izi');
    expect(iz.querySelector('a')?.getAttribute('href')).toBe('/q/asboblar');
    expect(iz.textContent).toContain('Fakt');
    expect(iz.textContent).toContain('Maktab');
    const tugma = screen.getByTestId('sevimli-tugma');
    fireEvent.click(tugma);
    expect(tugma.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem('qurai-sevimli:1:77') as string)).toEqual([sahifa]);
    fireEvent.click(tugma);
    expect(tugma.getAttribute('aria-pressed')).toBe('false');
  });

  it('buzuq xotira yiqitmaydi', () => {
    localStorage.setItem('qurai-sevimli:1:77', '{"ok":true}');
    render(<YolIzi uid={1} kid={77} sahifa={sahifa} />, { wrapper: oram });
    expect(screen.getByTestId('sevimli-tugma').getAttribute('aria-pressed')).toBe('false');
  });
});