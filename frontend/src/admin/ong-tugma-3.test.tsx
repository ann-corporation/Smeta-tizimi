// @vitest-environment jsdom
/** Har ulangan boʼlim: haqiqiy ekran + qobiqdagi `AvtoMenyu`; oʼng tugma oʼsha qatorning amallarini beradi. */
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NaryadQisqa } from '../lib/naryad';
import type { PtoNazorat } from '../api/t2-document-control';
import type { TenderTafsilot } from '../api/t2-tender';
import type { Birlik } from '../api/t2-sotuv';

const m = vi.hoisted(() => ({
  tasdiq: vi.fn(), matn: vi.fn(), toast: vi.fn(),
  tuzatmaQaror: vi.fn(), tuzatmaSaqla: vi.fn(),
  ijaralar: vi.fn(), ijara: vi.fn(), ijaraKun: vi.fn(),
  bugun: vi.fn(), katalog: vi.fn(), profil: vi.fn(), hamkor: vi.fn(),
  indeks: vi.fn(), indeksBekor: vi.fn(), naryadlar: vi.fn(), naryad: vi.fn(),
  topshiriqlar: vi.fn(), topshiriqOtish: vi.fn(), tolovXabarlar: vi.fn(), tolovBekor: vi.fn(),
  doska: vi.fn(), baho: vi.fn(), bahoBekor: vi.fn(), shaxmatka: vi.fn(), savol: vi.fn(), nds: vi.fn(),
}));
vi.mock('../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq, matnSora: m.matn }));
vi.mock('../umumiy/ui/tasdiq-yadro', () => ({ tasdiqSora: m.tasdiq, matnSora: m.matn }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 3, joriy: { id: 3, rol: 'rahbar' } }) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: 10 }, objects: [{ id: 10, nom: 'Sinov obyekt' }] }) }));
vi.mock('../api/t2-hr', async (o) => ({ ...(await o<typeof import('../api/t2-hr')>()), hrTuzatmaQaror: m.tuzatmaQaror, hrTuzatmaSaqla: m.tuzatmaSaqla }));
vi.mock('../api/t2-texnika-ijara', async (o) => ({ ...(await o<typeof import('../api/t2-texnika-ijara')>()), ijaralarOl: m.ijaralar, ijaraOl: m.ijara, ijaraKunYoz: m.ijaraKun }));
vi.mock('../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../api/t2-tomon')>()), aloqalarOl: vi.fn(async () => ({ ok: true, natija: [] })), tolovXabarlariOl: m.tolovXabarlar, tolovXabarBekor: m.tolovBekor }));
vi.mock('../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [] }), obyektlarKeshdan: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../api/t2-loyihachi', async (o) => ({ ...(await o<typeof import('../api/t2-loyihachi')>()), loyihachiBugunOl: m.bugun }));
vi.mock('../api/t2-katalog', async (o) => ({ ...(await o<typeof import('../api/t2-katalog')>()), katalogQidir: m.katalog, hamkorlarOl: vi.fn(async () => ({ ok: true, natija: { aloqalar: [], boshqa_kutayotgan: 0 } })), faoliyatOl: vi.fn(async () => ({ ok: false })), tomonProfilOl: m.profil, hamkorBolish: m.hamkor }));
vi.mock('../api/t2-narx-indeks', async (o) => ({ ...(await o<typeof import('../api/t2-narx-indeks')>()), narxIndekslariOl: m.indeks, narxIndeksBekor: m.indeksBekor }));
vi.mock('../api/t2-naryad', async (o) => ({ ...(await o<typeof import('../api/t2-naryad')>()), naryadlarOl: m.naryadlar, naryadOl: m.naryad, lugatKompaniyaOl: vi.fn(async () => ({ qiymat: {}, versiya: null })) }));
vi.mock('../api/t2-ish-kartasi', async (o) => ({ ...(await o<typeof import('../api/t2-ish-kartasi')>()), kartalarOl: vi.fn(async () => ({ kartalar: [], ulushlar: [] })) }));
vi.mock('../api/t2-nakrutka', () => ({ t2ObyektNakrutka: vi.fn(async () => ({ ok: false })) }));
vi.mock('../api/t2-nakrutka-podval', () => ({ sbPodvallarOl: vi.fn(async () => ({ ok: false })), podvalTanla: () => null }));
vi.mock('../api/t2-bolim', () => ({ useBolimlar: () => ({ data: { bolimlar: [] } }) }));
vi.mock('../api/t2-topshiriq', async (o) => ({ ...(await o<typeof import('../api/t2-topshiriq')>()), topshiriqlarOl: m.topshiriqlar, topshiriqOtish: m.topshiriqOtish }));
vi.mock('../api/t2-logistika', async (o) => ({ ...(await o<typeof import('../api/t2-logistika')>()), lgDoska: m.doska }));
vi.mock('../lib/obyekt-ierarxiya', async (o) => ({ ...(await o<typeof import('../lib/obyekt-ierarxiya')>()), ierarxiyaOl: vi.fn(async () => ({ loyihalar: [], shartnomalar: [], boglar: [] })) }));
vi.mock('../components/yuk/TileMap', () => ({ default: () => null }));
vi.mock('../api/t2-yuk-tashish', async (o) => ({ ...(await o<typeof import('../api/t2-yuk-tashish')>()), ytBahoNazorat: m.baho, ytBahoBekor: m.bahoBekor }));
vi.mock('./sotuv/sorovlar', () => ({ useShaxmatka: m.shaxmatka }));
vi.mock('./sotuv/ShaxmatkaDialoglar', () => ({ BronDialog: () => <div role="dialog">bron</div>, HolatDialog: () => <div role="dialog">holat</div>, NarxDialog: () => <div role="dialog">narx</div> }));
vi.mock('./sotuv/BirlikGenerator', () => ({ BirlikGenerator: () => null }));
vi.mock('../api/t2-tender', async (o) => ({ ...(await o<typeof import('../api/t2-tender')>()), tenderSavolBer: m.savol }));
vi.mock('../api/t2-bux-hisob', async (o) => ({ ...(await o<typeof import('../api/t2-bux-hisob')>()), buxNdsOl: m.nds }));
vi.mock('./buxgalteriya/EsfHolat', () => ({ EsfHolat: () => null }));

import { AvtoMenyu } from '../umumiy/ui/AvtoMenyu';
import { HrTuzatmalar } from './hr/HrPul';
import TexnikaIjara from './texnika/TexnikaIjara';
import LoyihachiBugun from './loyihachi/LoyihachiBugun';
import { PtoNazoratKartaKorinish } from './nazorat/PtoNazoratKarta';
import TomonlarKatalog from './tomonlar/TomonlarKatalog';
import NarxIndekslari from './sahifalar/NarxIndekslari';
import { NakopitelniyJadval } from '../components/nakopitelniy/NakopitelniyJadval';
import Naryad from './sahifalar/Naryad';
import Topshiriqlar from './sahifalar/Topshiriqlar';
import { TolovXabariYozish } from './zakazchik/TolovXabarlari';
import LogistDoska from './logistika/LogistDoska';
import { BahoNazorat } from './sahifalar/pult/BahoNazorat';
import { Shaxmatka } from './sotuv/Shaxmatka';
import { TenderTaqqos } from './tender/TenderTaqqos';
import { TenderSavollar } from './tender/TenderSavollar';
import { Nds } from './buxgalteriya/Nds';

const nusxa = vi.fn(async (_matn: string) => {});
const chiz = (el: ReactNode) => render(<MemoryRouter><AvtoMenyu>{el}</AvtoMenyu></MemoryRouter>);
const menyu = () => screen.getByRole('menu');
const bandlar = () => within(menyu()).getAllByRole('menuitem').map((b) => b.textContent);
const bos = (nom: string | RegExp) => fireEvent.click(within(menyu()).getByRole('menuitem', { name: nom }));
const ong = (el: Element) => fireEvent.contextMenu(el);

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  nusxa.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: nusxa } });
});
afterEach(cleanup);

describe('oʼng tugma: /admin boʼlimlari', () => {
  it('qobiq: AdminShell hamma sahifani AvtoMenyu ichida chizadi', () => {
    const s = readFileSync('src/admin/AdminShell.tsx', 'utf8');
    expect(s).toMatch(/<AvtoMenyu>\s*<div className=\{?[`"]os-app-shell/);
  });

  it('kadrlar: jarima qatori — tasdiqlash oʼsha handler; rad etish tugmaning oʼzi soʼraydi', async () => {
    m.tuzatmaQaror.mockResolvedValue({ ok: true });
    m.tasdiq.mockResolvedValue(false);
    const x = { id: 5, kadr_id: 1, tur: 'jarima', sabab: 'nuqson', izoh: 'x', summa: 100, foiz: null, holat: 'qoralama', versiya: 2, akt_id: null, sifat_id: null };
    chiz(<HrTuzatmalar kid={3} oy="2026-12-01" d={{ xodimlar: [{ kadr_id: 1, ism: 'Sinov xodim', hr_bor: true }], obyektlar: [] } as never} o={{ tuzatmalar: [x] } as never} qayta={vi.fn(async () => {}) as never} />);
    const td = () => screen.getByRole('cell', { name: 'Sinov xodim' });
    ong(td()); expect(bandlar()).toEqual(expect.arrayContaining(['Tasdiqlash', 'Rad etish', 'Bekor qilish', 'Qatorni nusxalash']));
    bos('Rad etish'); await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); expect(m.tuzatmaQaror).not.toHaveBeenCalled();
    ong(td()); bos('Tasdiqlash'); await waitFor(() => expect(m.tuzatmaQaror).toHaveBeenCalledWith(expect.objectContaining({ id: 5, qaror: 'tasdiqlangan' })));
  });

  it('texnika: soat qatorini oʼchirish avval soʼraydi', async () => {
    m.ijaralar.mockResolvedValue({ ok: true, natija: { ijaralar: [{ id: 8, mashina_nom: 'Sinov kran', obyekt_nom: 'Obyekt', tomon: 'ijarachi', egasi_nom: 'Ega', ijarachi_nom: 'Ijarachi', narx: 10, tarif_birlik: 'soat', imzosiz_soni: 1 }] } });
    m.ijara.mockResolvedValue({ ok: true, natija: { ijara: { id: 8, obyekt_id: 1, tomon: 'ijarachi' }, kunlar: [{ id: 1, sana: '2026-12-01', soat: 8, imzolandi: null }], aktlar: [] } });
    m.ijaraKun.mockResolvedValue({ ok: true });
    m.tasdiq.mockResolvedValueOnce(false).mockResolvedValue(true);
    chiz(<TexnikaIjara />);
    fireEvent.click(await screen.findByRole('button', { name: /Sinov kran/ }));
    const li = (await screen.findByText(/2026-12-01/)).closest('li')!;
    ong(li); bos('Oʼchirish'.replace('ʼ', '‘')); await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); expect(m.ijaraKun).not.toHaveBeenCalled();
    ong(li); bos('O‘chirish'); await waitFor(() => expect(m.ijaraKun).toHaveBeenCalledWith(3, { ijaraId: 8, sana: '2026-12-01', ochir: true }));
  });

  it('loyihachi: karta — ochish va yangi tabda ochish', async () => {
    m.bugun.mockResolvedValue({ ok: true, natija: {} });
    chiz(<LoyihachiBugun />);
    await waitFor(() => expect(screen.getAllByRole('link').length).toBeGreaterThan(0));
    ong(screen.getAllByRole('link')[0]);
    expect(bandlar()).toEqual(expect.arrayContaining(['Ochish', 'Yangi tabda ochish', 'Havolani nusxalash']));
  });

  it('nazorat: roʼyxat qatoridagi akt havolasi', () => {
    const bosh = { soni: 0, kesilgan: false, royxat: [] };
    const data = { ok: true, obyekt_id: 7, obyekt_nom: 'Test', limit: 50, jami: 1, generated_at: '2026-12-03T00:00:00Z', bolimlar: {
      f2_reestr_farq: bosh, f2_fakt_ortiqcha: bosh, reestr_yetim: bosh, dublikat_gumon: bosh,
      narxsiz: { soni: 1, kesilgan: false, royxat: [{ akt_qator_id: 1, akt_id: 3, akt_raqam: '7', kod: 'N', nom: 'Narxsiz ish', hajm: 4, narx: null, summa: null, tur: 'narx_yoq' }] },
    } } as unknown as PtoNazorat;
    chiz(<PtoNazoratKartaKorinish data={data} />);
    fireEvent.click(screen.getByRole('button', { name: /Narxsiz/ }));
    ong(within(screen.getByTestId('pto-royxat-narxsiz')).getAllByRole('listitem')[0]);
    expect(bandlar()).toEqual(expect.arrayContaining(['Ochish: № 7', 'Qatorni nusxalash']));
  });

  it('tomonlar katalogi: karta — Hamkor boʼlish oʼsha handler', async () => {
    m.katalog.mockResolvedValue({ ok: true, natija: { keyin: null, qatorlar: [{ kompaniya_id: 9, nom: 'Sinov MChJ', tur: 'tashkilot', yonalishlar: [], hudud: '', tavsif: '', reyting: null, baho_soni: 0, stir_holat: null, yozish_id: null }] } });
    m.hamkor.mockResolvedValue({ ok: true });
    chiz(<TomonlarKatalog />);
    ong(await screen.findByTestId('tomon-karta'));
    expect(bandlar()).not.toContain('Yozish'); // oʼchiq tugma
    bos('Hamkor bo‘lish'); await waitFor(() => expect(m.hamkor).toHaveBeenCalledWith(3, 9));
  });

  it('narx paneli: indeks qatori — bekor qilish tugmaning oʼz savoli bilan', async () => {
    m.indeks.mockResolvedValue({ ok: true, natija: { qatorlar: [{ id: 1, kat: 'МАТ', hudud: '', davr: '2026-03-01', davr_tugash: '2026-04-01', baza_davr: '2025-01-01', koef: '1.2', manba_tur: 'ichki', manba_matn: 'Hisob', hujjat_ref: null, holat: 'faol', versiya: 1, actor_id: 1, yaratildi: '2026-12-01' }] } });
    m.tasdiq.mockResolvedValue(false);
    chiz(<NarxIndekslari />);
    ong((await screen.findByRole('cell', { name: 'МАТ' })));
    bos(/bekor/i); await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); expect(m.indeksBekor).not.toHaveBeenCalled();
  });

  it('nakopitelniy: faqat oʼqiladigan qator — nusxalash', () => {
    const q = { qator_id: 1, ota_id: null, tur: 'ish', kod: 'A-1', nom: 'Sinov ish', birlik: 'm3', smeta_hajm: 10, smeta_summa: 100, fakt_hajm: null, oldingi_hajm: 0, oldingi_summa: 0, joriy_hajm: 0, joriy_summa: 0, jami_hajm: 0, jami_summa: 0 } as never;
    chiz(<NakopitelniyJadval qatorlar={[q]} korinadigan={[q]} oyKesim={null} jami={null} truncated={false} filtrBor={false} />);
    ong(screen.getByText(/Sinov ish/).closest('tr')!);
    bos('Qatorni nusxalash'); expect(nusxa.mock.calls[0][0]).toContain('Sinov ish');
  });

  it('naryad: roʼyxat qatori ochiladi', async () => {
    const qisqa: NaryadQisqa = { id: 5, obyekt_id: 10, raqam: 'N-2026-0005', usta_nom: 'Sinov usta', brigada: null, holat: 'berildi', versiya: 1, davr_dan: null, davr_gacha: null, qator_soni: 1, reja_summa: 1, narxsiz_soni: 0, fakt_holat: null, xarajat_summa: null, yaratildi: '2026-11-12' };
    m.naryadlar.mockResolvedValue([qisqa]); m.naryad.mockReturnValue(new Promise(() => {}));
    chiz(<Naryad />);
    ong(await screen.findByText('N-2026-0005'));
    bos('Ochish'); await waitFor(() => expect(m.naryad).toHaveBeenCalled());
  });

  it('topshiriqlar: holat tugmasi oʼsha handler', async () => {
    m.topshiriqlar.mockResolvedValue({ ok: true, qatorlar: [{ id: 1, sarlavha: 'Sinov topshiriq', holat: 'berildi', matn: null, bolim_nom: null, obyekt_nom: null, beruvchi_nom: null, muddat: null, oxirgi_izoh: null }] });
    m.topshiriqOtish.mockResolvedValue({ ok: true });
    chiz(<Topshiriqlar />);
    ong((await screen.findByText('Sinov topshiriq')).closest('li')!);
    bos(/Qabul/); await waitFor(() => expect(m.topshiriqOtish).toHaveBeenCalledWith(expect.objectContaining({ holat: 'qabul_qilindi' })));
  });

  it('buyurtmachi: toʼlov xabarini bekor qilish — bitta savol', async () => {
    m.tolovXabarlar.mockResolvedValue({ ok: true, natija: [{ id: 4, summa: 1000, sana: '2026-12-01', holat: 'xabar', obyekt_nom: 'Obyekt', qarshi_nom: 'Pudratchi', qaror_izoh: null }] });
    m.tasdiq.mockResolvedValue(false);
    chiz(<TolovXabariYozish kompaniyaId={3} obyektlar={[]} tanlangan={null} onOzgardi={() => {}} />);
    ong((await screen.findByText(/Pudratchi javobi/)).closest('li')!);
    bos('Bekor qilish'); await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); expect(m.tolovBekor).not.toHaveBeenCalled();
  });

  it('logist doskasi: yuk qatori', async () => {
    m.doska.mockResolvedValue({ ok: true, natija: { mashinalar: [], yuklar: [{ id: 1, nom: 'Sement', holat: 'elon', tonna: 20, hajm_m3: null, a_nom: 'Zavod', a: null, b_nom: 'Maktab', b: null, obyekt_id: null, sana_dan: null, sana_gacha: null, kerak_vaqt: null, takliflar: 0, bekat_jami: 0, bekat_tushirildi: 0, bron: null, joy: null }] } });
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const onYuk = vi.fn();
    chiz(<QueryClientProvider client={new QueryClient()}><LogistDoska kompaniyaId={3} onYuk={onYuk} onBuyurtma={vi.fn()} onRoyxat={vi.fn()} /></QueryClientProvider>);
    const li = (await screen.findByRole('button', { name: /Sement/ })).closest('li')!;
    ong(li); bos(/Sement|Ochish/); expect(onYuk).toHaveBeenCalledWith(1);
  });

  it('pult: baho kartasi — bekor qilish sababini tugmaning oʼzi soʼraydi', async () => {
    m.baho.mockResolvedValue({ ok: true, natija: [{ id: 7, bron_id: 88, tomon: 'ega', ball: 1, sabablar: ['kechikdi'], kompaniya: 'Sinov MChJ', tashuvchi: 'Vali', bekor: false, bekor_sabab: null }] });
    m.matn.mockResolvedValue('');
    chiz(<BahoNazorat />);
    const q = (await screen.findByText(/Sinov MChJ/)).closest('li, article, .dz-karta, .fz-card, div')!;
    ong(q.parentElement!.querySelector('button')!); bos('Bekor qilish');
    await waitFor(() => expect(m.matn).toHaveBeenCalledTimes(1)); expect(m.tasdiq).not.toHaveBeenCalled(); expect(m.bahoBekor).not.toHaveBeenCalled();
  });

  it('shaxmatka: katak — kartadagi amallar va ruxsat shartlari', () => {
    const b = { id: 1, raqam: '12', holat: 'bosh', narx_m2: 100, narx_jami: 5000, maydon: 50, xona_soni: 2, bitim_id: null, podyezd: 1, qavat: 1 } as unknown as Birlik;
    m.shaxmatka.mockReturnValue({ data: { birliklar: [b], yozish: true }, isLoading: false, error: null, refetch: vi.fn() });
    const ruxsat = { yozish: true, narx: false } as never;
    chiz(<Shaxmatka kid={3} ruxsat={ruxsat} binolar={[{ id: 1, nom: 'Bino' }]} obyektId={1} setObyektId={vi.fn()} bitimOch={vi.fn()} />);
    ong(screen.getByRole('gridcell'));
    expect(bandlar()).toEqual(['Ochish', 'Bron qilish', 'Nusxalash']); // narx ruxsati yoʼq — narx/holat bandi yoʼq
    bos('Bron qilish'); expect(screen.getByRole('dialog').textContent).toBe('bron');
  });

  it('tender solishtirish: faqat oʼqish — qator nusxasi', () => {
    const td = {
      egasi: true, ochilgan: true, ruxsat: { yoz: false, tasdiq: false, taklif: false },
      rfq: { id: 1, holat: 'baholash', baholash_usuli: 'narx', meyor: {}, raund: 1, versiya: 1 },
      qatorlar: [{ id: 1, qator_no: 1, lot_no: 1, nom: 'Sinov sement', birlik: 't', miqdor: 10 }],
      takliflar: [{ id: 2, yetkazuvchi_kompaniya_id: 5, yetkazuvchi_nom: 'Yetkazuvchi', holat: 'berildi', qqs_foiz: 12, yetkazish_narx: null, amal_kun: null, kafolat_oy: null, reyting: null, qatorlar: [{ rfq_qator_id: 1, taklif_qator_id: 3, narx: 100, muddat_kun: null, mavjud_miqdor: null, izoh: null }] }],
      baholar: [],
    } as unknown as TenderTafsilot;
    chiz(<TenderTaqqos kompaniyaId={3} td={td} onSaqlandi={vi.fn()} />);
    ong(screen.getByText(/Sinov sement/).closest('tr')!);
    expect(bandlar()).toContain('Qatorni nusxalash');
    bos('Qatorni nusxalash'); expect(nusxa.mock.calls[0][0]).toContain('Sinov sement');
  });

  it('tender savollari (qolgan kichik ekran): matn ustida oʼz menyumiz', () => {
    const td = { egasi: false, ruxsat: { yoz: false, tasdiq: false, taklif: false }, rfq: { id: 1, holat: 'yopiq', savol_muddat: null, muddat: null }, savollar: [{ id: 1, savol: 'Qachon yetkaziladi?', javob: null, meniki: true, savol_nom: null, ommaviy: true }] } as unknown as TenderTafsilot;
    chiz(<TenderSavollar kompaniyaId={3} td={td} onSaqlandi={vi.fn()} />);
    expect(ong(screen.getByText('Javob kutilmoqda'))).toBe(false);
    expect(bandlar()).toContain('Qiymatni nusxalash');
  });

  it('hisobot (NDS reyestri): qiymat va qatorni nusxalash, oʼzgartiruvchi band yoʼq', async () => {
    m.nds.mockResolvedValue({ ok: true, natija: { sotuv: [{ sana: '2026-12-01', hujjat: 'S-1', manba_tur: 'f3', manba_id: 1, kontragent: 'Sinov', inn: '1', shartnoma_raqam: null, asos: 100, nds: 12, jami: 112 }], xarid: [] } });
    chiz(<Nds kid={3} davr={{ dan: '2026-01-01', gacha: '2026-12-31' } as never} versiya={0} />);
    ong(await screen.findByRole('cell', { name: 'Sinov' }));
    expect(bandlar()).toEqual(['Qiymatni nusxalash', 'Qatorni nusxalash']);
    bos('Qiymatni nusxalash'); expect(nusxa).toHaveBeenCalledWith('Sinov');
  });
});
