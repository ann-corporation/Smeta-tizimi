// @vitest-environment jsdom
/**
 * Tashuvchi firmaning butun yo'li bitta ekranda: bo'sh park → firma ochiladi → haydovchi (akkauntsiz) → buyurtma → tayinlash → keldi/yuklandi/yo'lda/yetkazildi → hujjatlar → kim qancha to'laydi.
 * Server o'rnida holatli soxta shlyuz (tarmoq darajasida): mijoz kodi, javob tekshiruvi va xato matnlari haqiqiy. Serverning o'zi — supabase/tests/yuk-tashuvchi-toliq-pglite.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fikstura, REK } from '../../lib/yuk-tashish/__fixtures__/reys-hujjat';

const m = vi.hoisted(() => ({ k: { v: {} as Record<string, unknown> }, toast: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ KompaniyaProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>, useKompaniya: () => m.k.v }));
vi.mock('../../qobiq/useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: false, rol: 'direktor', permissions: (m.k.v.joriy as { permissions: string[] }).permissions }) }));
vi.mock('../../components/yuk/TileMap', () => ({ default: () => null }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../logistika/LogistDoska', () => ({ default: () => <div>DOSKA</div> }));
vi.mock('./YukChaqirish', () => ({ default: () => <div>BUYURTMA</div> }));
vi.mock('./YukTopish', () => ({ YukTopish: () => null }));

import LogistikaMarkazi from '../logistika/LogistikaMarkazi';
import ReysHujjatlari from './ReysHujjatlari';
import { SanaKiritish } from './SanaKiritish';
import { TarifKirit, tarifgaQosh } from './TarifKirit';
import { TizimNarxi, useTizimNarxi } from './TizimNarxi';
import { TASHUVCHI_SAVOLLARI } from './TashuvchiSavollari';
import { tezSavolTani } from '../../lib/raqam-manba/tez-savol';
import { haqimTekshir, haqimXulosa } from '../../lib/yuk-tashish/haqim';

const TAMINOT = ['company.read', 'procurement.read', 'logistics.read', 'logistics.dispatch', 'logistics.trip'];
const kir = (permissions: string[] = TAMINOT) => {
  const joriy = { id: 5, nom: 'Sinov Trans', kod: 's', rol: 'direktor', is_director: true, mavqe: null, turi: 'tashkilot', permissions };
  m.k.v = { kompaniyalar: [joriy], joriy, joriyId: 5, superadmin: false, yuklanmoqda: false };
};

type Sorov = { amal: string; kompaniya_id?: number; data?: Record<string, unknown>; operation_id?: string };
/** Soxta shlyuz: holat o'zgaradi, tartib buzilsa xato qaytaradi. `yangi: false` — 20270303130000 qo'llanmagan server. */
function server({ yangi = true, firma = false, boshqaOchgan = false, yakka = false }: { yangi?: boolean; firma?: boolean; /** Profilni boshqa xodim ochgan: `profil` null, park bor. */ boshqaOchgan?: boolean; yakka?: boolean } = {}) {
  const h = {
    sorovlar: [] as Sorov[], pullik: [] as string[],
    firma, mashinalar: (firma ? [{ id: 3, davlat_raqami: '01A123BC', turi: 'samosval', yuk_t: 20, yuk_m3: null, holat: 'faol' }] : []) as Record<string, unknown>[], kartalar: [] as Record<string, unknown>[], biriktirilgan: new Map<number, number>(),
    ochiq: true, bron: null as null | { qadam: string; holat: string; karta: number | null; mashina: number; qabul_nom: string | null }, dalil: new Set<string>(), qadamlar: [] as { qadam: string; kim: string; vaqt: string }[], tushirishga: null as string | null,
  };
  const TARTIB = ['bron', 'keldi', 'yuklandi', 'yolda', 'yetkazdi'];
  const yoq = { __yoq: true };
  const xato = (code: string) => ({ ok: false, code });
  const reys = () => (h.bron ? [{ id: 90, yuk_id: 7, holat: h.bron.holat, qadam: h.bron.qadam, narx_qqs_siz: 1_000_000, yuk: 'Sement', a_nom: 'Zavod', b_nom: 'Obyekt', a_lat: null, a_lng: null, b_lat: null, b_lng: null,
    yetkazildi_vaqt: h.bron.qadam === 'yetkazdi' ? '2026-12-20T10:00:00Z' : null, baholangan: false, haydovchi_id: null, haydovchi: null, mening: true, buyurtma_id: null }] : []);
  const profil = { id: 1, tur: 'firma', kompaniya_id: 5, ism: 'Sinov Trans', telefon: null, daraja: 1, reyting_ortacha: null, reyting_soni: 0, onlayn: false, joy_lat: null, joy_lng: null, joy_vaqt: null };
  const amal = (s: Sorov): unknown => {
    const d = s.data ?? {};
    switch (s.amal) {
      case 'profil': return { tashuvchi: h.firma ? profil : null, mashinalar: h.mashinalar };
      case 'saqla': h.firma = d.kompaniya_id === 5; h.mashinalar.push({ id: 3, davlat_raqami: d.davlat_raqami, turi: d.turi, yuk_t: d.yuk_t, yuk_m3: null, holat: 'faol' }); return { tashuvchi_id: 1, daraja: 1 };
      case 'park': return h.firma ? { tashuvchi_id: 1, tur: 'firma', haydovchilar: [], mashinalar: h.mashinalar } : yakka ? { tashuvchi_id: 9, tur: 'yakka', haydovchilar: [], mashinalar: [] } : xato('YB_TASHUVCHI_YOQ');
      case 'reys': return { bronlar: reys() };
      case 'lenta': return { yuklar: h.ochiq ? [{ id: 7, nom: 'Sement', yuk_turi: 'sochma', a_nom: 'Zavod', b_nom: 'Obyekt', masofa_km: 40, tonna: 10, hajm_m3: null, sana_dan: null, sana_gacha: null, tolov_shakli: 'otkazma', narx_taklif_qqs_siz: 1_000_000, qqs_foiz: 12, holat: 'elon' }] : [] };
      case 'oz_park': return { tashuvchi_id: 1, haydovchilar: h.kartalar, mashinalar: h.mashinalar, yuklar: [] };
      case 'haydovchi_karta': { const id = 31 + h.kartalar.length; h.kartalar.push({ haydovchi_karta_id: id, foydalanuvchi_id: null, ism: d.ism, telefon: d.telefon, holat: 'faol' }); return { haydovchi_karta_id: id }; }
      case 'park_qayd': return { haydovchilar: h.kartalar.map((k) => ({ haydovchi_karta_id: k.haydovchi_karta_id, mashina_id: h.biriktirilgan.get(k.haydovchi_karta_id as number) ?? null, dam: false, guvohnoma_raqam: null, guvohnoma_muddat: null, reyting: null, reyting_soni: 0 })), hujjatlar: [] };
      case 'park_haydovchi': h.biriktirilgan.set(d.haydovchi_karta_id as number, d.mashina_id as number); return { haydovchi_karta_id: d.haydovchi_karta_id };
      case 'qabul': if (!h.ochiq) return xato('YUK_BAND'); h.ochiq = false; h.bron = { qadam: 'bron', holat: 'bron', karta: null, mashina: d.mashina_id as number, qabul_nom: null }; return { ok: true };
      case 'karta_reyslar': return yangi ? { reyslar: h.bron?.karta ? [{ bron_id: 90, haydovchi_karta_id: h.bron.karta, ism: h.kartalar[0].ism, telefon: h.kartalar[0].telefon }] : [] } : yoq;
      case 'karta_tayinla': if (!yangi) return yoq; h.bron!.karta = d.haydovchi_karta_id as number; return { haydovchi_karta_id: d.haydovchi_karta_id };
      case 'karta_qadam': {
        if (!yangi) return yoq;
        if (!h.bron?.karta) return xato('KARTA_BIRIKTIRILMAGAN');
        if (TARTIB.indexOf(d.qadam as string) !== TARTIB.indexOf(h.bron.qadam) + 1) return xato('QADAM_TARTIB');
        if (d.qadam === 'yetkazdi' && (!h.dalil.has('yetkazish') || !d.qabul_nom)) return xato('DALIL_KERAK');
        h.bron = { ...h.bron, qadam: d.qadam as string, holat: d.qadam === 'yetkazdi' ? 'yetkazildi' : d.qadam === 'bron' || d.qadam === 'keldi' ? 'bron' : 'yolda', qabul_nom: (d.qabul_nom as string) ?? null };
        h.qadamlar.push({ qadam: d.qadam as string, kim: 'Dispetcher A', vaqt: '2026-12-20T10:00:00Z' }); return { qadam: d.qadam };
      }
      case 'dalil': h.dalil.add(d.tur as string); return { dalil_id: h.dalil.size };
      case 'reys_qayd_ol': return { bron_id: 90, yuklangan_t: null, yuklangan_m3: null, tushirishga_keldi: h.tushirishga };
      case 'reys_qayd': if (d.tushirishga_keldi) h.tushirishga = '2026-12-20T09:00:00Z'; return { bron_id: 90 };
      case 'hujjat_ol': return fikstura({ mening_rolim: 'tashuvchi', bron: { id: 90, holat: (h.bron?.holat ?? 'bron') as 'bron', qadam: (h.bron?.qadam ?? 'bron') as 'bron', qabul_nom: h.bron?.qabul_nom ?? null, yetkazish_dalil: h.dalil.has('yetkazish') }, yuk: { id: 7, sana_dan: null, sana_gacha: null },
        tashuvchi: { id: 1, tur: 'firma', ism: 'Sinov Trans', telefon: null, kompaniya: REK(5, 'Sinov Trans') }, haydovchi: null });
      case 'karta_haydovchi': return yangi ? { bron_id: 90, haydovchi: h.bron?.karta ? { haydovchi_karta_id: h.bron.karta, ism: h.kartalar[0].ism, telefon: h.kartalar[0].telefon, guvohnoma_raqam: null } : null, qadamlar: h.qadamlar } : yoq;
      case 'haqim': return yangi ? { toliq: true, reyslar: h.bron?.holat === 'yetkazildi' ? [{ bron_id: 90, kompaniya_id: 1, mijoz: 'Qurilish', yuk: 'Sement', holat: 'yetkazildi', narx_qqs_siz: 1_000_000, qqs_foiz: 12, tolov_shakli: 'otkazma', yetkazildi_vaqt: '2026-12-20T10:00:00Z', tolov_holat: null }] : [] } : yoq;
      default: return yoq;
    }
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, i?: RequestInit) => {
    if (url === '/api/yuk-dalil') return Response.json({ ok: true, r2_kalit: 'yuk-dalil/9/x.jpg', sha256: 'a'.repeat(64) });
    if (url === '/api/profil') return Response.json({ ok: true, profil: { ism: 'Sinov', telefon: '+998901234567' } });
    if (url.startsWith('/api/company')) return Response.json({ ok: true, profil: null });
    if (url !== '/api/yuk-tashish') { h.pullik.push(url); return Response.json({ ok: false }, { status: 404 }); }
    const s = JSON.parse(String(i?.body)) as Sorov; h.sorovlar.push(s);
    const n = amal(s);
    return n === yoq ? Response.json({ ok: false, code: 'SERVER_YANGILANMAGAN' }, { status: 503 }) : Response.json({ ok: true, natija: n });
  }));
  return h;
}
const ilova = (yol = '/admin/yuk-birjasi') => render(<MemoryRouter initialEntries={[yol]}><LogistikaMarkazi /></MemoryRouter>);
const bos = (nom: string | RegExp, ichida: HTMLElement = document.body) => fireEvent.click(within(ichida).getByRole('button', { name: nom }));
const foto = (yorliq: string) => fireEvent.change(screen.getByLabelText(yorliq), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });

beforeEach(() => { localStorage.clear(); kir(); Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('tashuvchi firma: bo‘sh parkdan hujjatgacha', () => {
  it('bitta ekranda, haydovchi akkauntsiz', async () => {
    const s = server(); const r = ilova();
    /* Rol noma'lum — taxmin qilinmaydi, bir bosishda ochiladi. */
    fireEvent.click(await screen.findByRole('button', { name: 'Tashuvchi ish joyini ochish' }));
    /* Firma ochish: nom kompaniyadan, birinchi mashina. */
    const ochish = await screen.findByTestId('firma-ochish', undefined, { timeout: 5000 });
    bos(/Samosval/, ochish); bos(/^20/, ochish);
    fireEvent.change(within(ochish).getByLabelText('Davlat raqami'), { target: { value: '01 a 123 bc' } });
    await waitFor(() => expect((within(ochish).getByRole('button', { name: 'Firmani ochish' }) as HTMLButtonElement).disabled).toBe(false));
    bos('Firmani ochish', ochish);
    const bosh = await screen.findByTestId('tashuvchi-bosh');
    expect(s.sorovlar.find((x) => x.amal === 'saqla')?.data).toMatchObject({ kompaniya_id: 5, ism: 'Sinov Trans', davlat_raqami: '01A123BC', yuk_t: 20 });
    expect(bosh.textContent).toMatch(/Haydovchilar0/);
    /* Akkauntsiz haydovchi: son darhol yangilanadi, sahifa qayta yuklanmaydi. */
    const forma = await screen.findByRole('form', { name: 'Haydovchi qo‘shish' });
    fireEvent.change(within(forma).getByLabelText('Haydovchi ismi'), { target: { value: 'Haydovchi A' } });
    fireEvent.change(within(forma).getByLabelText('Telefon'), { target: { value: '901234567' } });
    bos('Haydovchi qo‘shish', forma);
    await waitFor(() => expect(screen.getByTestId('tashuvchi-bosh').textContent).toMatch(/Haydovchilar1/));
    expect(s.sorovlar.find((x) => x.amal === 'haydovchi_karta')?.data).toEqual({ ism: 'Haydovchi A', telefon: '+998901234567' });
    fireEvent.change(screen.getByLabelText('Biriktirilgan mashina'), { target: { value: '3' } });
    await waitFor(() => expect(screen.getAllByText('01A123BC').length).toBeGreaterThan(0));
    /* Buyurtma → tayinlash. */
    bos('Qabul qilish');
    fireEvent.click(await screen.findByRole('button', { name: /Haydovchi A · 01A123BC/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Qadamni belgilash' }));
    expect(s.sorovlar.find((x) => x.amal === 'karta_tayinla')?.data).toEqual({ bron_id: 90, haydovchi_karta_id: 31, mashina_id: 3 });
    expect((await screen.findByTestId('nomidan', undefined, { timeout: 5000 })).textContent).toContain('Haydovchi A');
    /* Qadamlar haydovchi nomidan. */
    bos('Haydovchi yuklash joyiga keldi');
    fireEvent.click(await screen.findByRole('button', { name: 'Yuk ortildi' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Haydovchi yo‘lga chiqdi' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Haydovchi tushirish joyiga keldi' }));
    const yetkaz = await screen.findByRole('button', { name: 'Yuk yetkazildi' }) as HTMLButtonElement;
    expect(yetkaz.disabled).toBe(true);
    foto('Yetkazish fotosi');
    fireEvent.change(screen.getByLabelText('Qabul qiluvchi ism-familiyasi'), { target: { value: 'Prorab B' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Yuk yetkazildi' }) as HTMLButtonElement).disabled).toBe(false));
    bos('Yuk yetkazildi');
    /* Kim qancha to'laydi: QQS siz va QQS alohida; to'lov tushgani bilinmasligi aytiladi. */
    await waitFor(() => expect(screen.getByTestId('haqim').textContent).toContain('Qurilish'));
    const haqim = screen.getByTestId('haqim').textContent!.replace(/\s/g, ' ');
    expect(haqim).toMatch(/1 000 000/); expect(haqim).toMatch(/120 000/); expect(haqim).toContain('To‘lov tushgani va to‘lash muddati tizimda saqlanmaydi');
    expect(s.qadamlar.map((q) => q.qadam)).toEqual(['keldi', 'yuklandi', 'yolda', 'yetkazdi']);
    /* Dispetcherning joyi haydovchi joyi deb yozilmaydi; pullik AI chaqirilmaydi. */
    expect(s.sorovlar.some((x) => x.amal === 'qadam_joy' || x.amal === 'joy' || x.amal === 'qadam')).toBe(false);
    expect(s.pullik.filter((u) => /ai|agent|yordam/i.test(u))).toEqual([]);
    r.unmount();
    /* Hujjatlar: haydovchi kartochkadan, kim belgilagani ochiq. */
    render(<MemoryRouter initialEntries={['/admin/yuk-reys?bron=90']}><ReysHujjatlari /></MemoryRouter>);
    expect((await screen.findByTestId('nomidan-qadamlar')).textContent).toMatch(/Dispetcher A/);
    expect(document.body.textContent).toContain('Haydovchi A');
    const ttn = screen.getAllByRole('listitem').find((li) => /накладная/i.test(li.querySelector('[lang="ru"]')?.textContent ?? ''))!;
    fireEvent.click(within(ttn).getByRole('button', { name: 'Ko‘rish' }));
    for (const matn of ['Haydovchi A', '01A001AA', 'Prorab B']) expect(ttn.textContent).toContain(matn);
  }, 40_000);

  it('eski server: akkauntsiz haydovchi tayinlanmaydi va hisob ochilmaydi — sababi aytiladi, qolgani ishlaydi', async () => {
    const s = server({ yangi: false, firma: true }); s.kartalar.push({ haydovchi_karta_id: 31, foydalanuvchi_id: null, ism: 'Haydovchi A', telefon: null, holat: 'faol' });
    ilova();
    fireEvent.click(await screen.findByRole('button', { name: 'Qabul qilish' }, { timeout: 5000 }));
    expect(await screen.findByText(/Akkauntsiz haydovchini tayinlash server yangilangach ochiladi/)).toBeTruthy();
    expect((screen.getByRole('option', { name: /Haydovchi A — akkauntsiz/ }) as HTMLOptionElement).disabled).toBe(true);
    expect(screen.getByTestId('haqim').textContent).toContain('server yangilangach ochiladi');
    expect(s.sorovlar.some((x) => x.amal === 'karta_tayinla')).toBe(false);
  }, 20_000);
});

describe('kirish: tashuvchi o‘z ish joyida ochiladi', () => {
  it('parki bor firma — darhol Tashuvchi; buyurtmachidan qolgan tanlov qamab qo‘ymaydi', async () => {
    localStorage.setItem('logistika:muhit', 'buyurtma'); server({ firma: true }); ilova();
    expect(await screen.findByTestId('tashuvchi-bosh', undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText('BUYURTMA')).toBeNull(); expect(screen.queryByTestId('tashuvchi-taklif')).toBeNull();
  });
  it('parki yo‘q buyurtmachi — doska; oldin tanlagan bo‘limi eslanadi va taklif chiqmaydi', async () => {
    server(); const r = ilova(); expect(await screen.findByText('DOSKA')).toBeTruthy(); r.unmount();
    localStorage.setItem('logistika:muhit', 'buyurtma'); ilova();
    expect(await screen.findByText('BUYURTMA')).toBeTruthy(); expect(screen.queryByTestId('tashuvchi-taklif')).toBeNull();
  });
  it('faqat dispetcherlik huquqi — Tashuvchi', async () => {
    kir(['company.read', 'logistics.dispatch', 'logistics.trip']); server({ firma: true }); ilova();
    expect(await screen.findByTestId('tashuvchi-bosh', undefined, { timeout: 5000 })).toBeTruthy();
  });
  it('ikkinchi dispetcher: firma profili ochilgan — takror ochish taklif qilinmaydi, mashinani o‘zi qo‘shadi', async () => {
    const s = server({ firma: true }); ilova('/admin/yuk-birjasi?m=tashuvchi');
    expect(await screen.findByTestId('tashuvchi-bosh', undefined, { timeout: 5000 })).toBeTruthy(); expect(screen.queryByTestId('firma-ochish')).toBeNull();
    const bolim = await screen.findByRole('region', { name: 'Mashinalarim' }); expect(within(bolim).getAllByRole('button').length).toBeGreaterThan(0);
    expect(s.sorovlar.some((x) => x.amal === 'saqla')).toBe(false);
  });
  it('yakka haydovchi profili so‘ralmasdan firmaga aylanmaydi', async () => {
    const s = server({ yakka: true }); let javob = false; const so = vi.spyOn(window, 'confirm').mockImplementation(() => javob);
    try {
      ilova('/admin/yuk-birjasi?m=tashuvchi');
      const ochish = await screen.findByTestId('firma-ochish', undefined, { timeout: 5000 });
      bos(/Samosval/, ochish); bos(/^20/, ochish); fireEvent.change(within(ochish).getByLabelText('Davlat raqami'), { target: { value: '01 a 123 bc' } });
      const tugma = () => within(ochish).getByRole('button', { name: 'Firmani ochish' }) as HTMLButtonElement;
      await waitFor(() => expect(tugma().disabled).toBe(false)); fireEvent.click(tugma());
      await waitFor(() => expect(so).toHaveBeenCalledTimes(1)); expect(JSON.stringify(so.mock.calls)).toContain('Sinov Trans'); expect(s.sorovlar.some((x) => x.amal === 'saqla')).toBe(false);
      javob = true; fireEvent.click(tugma()); await waitFor(() => expect(s.sorovlar.some((x) => x.amal === 'saqla')).toBe(true));
    } finally { so.mockRestore(); }
  });
  it('dispetcherlik huquqi yo‘q xodim firmani ocholmaydi — kim ochishi aytiladi', async () => {
    kir(['company.read', 'logistics.trip']); server(); ilova('/admin/yuk-birjasi?m=tashuvchi');
    expect(await screen.findByText(/direktoringizdan so‘rang/, undefined, { timeout: 5000 })).toBeTruthy(); expect(screen.queryByTestId('firma-ochish')).toBeNull();
  });
});

describe('sana maydoni', () => {
  const qur = (qiymat: string | null = null) => { const f = vi.fn(async () => true); render(<SanaKiritish nom="Muddat" qiymat={qiymat} onSaqla={f} />); return { f, el: screen.getByLabelText('Muddat') as HTMLInputElement }; };
  it('yil chala bo‘lsa saqlanmaydi, to‘liq bo‘lgach maydondan chiqishda bir marta saqlanadi', () => {
    const { f, el } = qur();
    for (const v of ['0002-05-01', '0020-05-01', '0202-05-01']) { fireEvent.change(el, { target: { value: v } }); expect(f).not.toHaveBeenCalled(); }
    fireEvent.blur(el); expect(f).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toMatch(/Saqlanmadi/);
    fireEvent.change(el, { target: { value: '2027-05-01' } }); expect(f).not.toHaveBeenCalled(); expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.keyDown(el, { key: 'Enter' }); fireEvent.blur(el);
    expect(f).toHaveBeenCalledTimes(1); expect(f).toHaveBeenCalledWith('2027-05-01');
  });
  it('tozalash — null; server rad etsa yana urinib bo‘ladi', async () => {
    const f = vi.fn(async () => false); render(<SanaKiritish nom="Muddat" qiymat="2027-05-01" onSaqla={f} />); const el = screen.getByLabelText('Muddat');
    fireEvent.change(el, { target: { value: '' } }); fireEvent.blur(el); expect(f).toHaveBeenCalledWith(null);
    await Promise.resolve(); await Promise.resolve(); fireEvent.blur(el); expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('tarif bir qadamda', () => {
  // Raqamlar o'ylab topilgan.
  const TARIF = { ok: true, yozish: true, platforma: null, asos: [], tarif: { versiya: 4, vaqt: null, kim: null, params: { min_reys: 90000 }, qatorlar: [{ sinf: 'sochma', mashina_sinf: null, km_dan: 50, stavka_tkm: 300, manba: 'qolda', manba_soni: null }, { sinf: 'boshqa', mashina_sinf: null, km_dan: 0, stavka_tkm: 700, manba: 'qolda', manba_soni: null }] } };
  const shlyuz = (ol: unknown[], saqla: unknown[]) => { const yozildi: Sorov[] = []; vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => { const s = JSON.parse(String(i?.body)) as Sorov; if (s.amal === 'tarif_saqla') yozildi.push(s); return Response.json({ ok: true, natija: s.amal === 'tarif_ol' ? (ol.length > 1 ? ol.shift() : ol[0]) : saqla.shift() }); })); return yozildi; };
  it('faqat shu tur qo‘shiladi: boshqa qatorlar, qoidalar va versiya saqlanadi; so‘ng narx qayta hisoblanadi', async () => {
    const yozildi = shlyuz([TARIF], [{ ok: true, versiya: 5 }]); const f = vi.fn();
    render(<TarifKirit kompaniyaId={8} sinf="sochma" onSaqlandi={f} />);
    const el = await screen.findByLabelText(/1 t·km narxi/) as HTMLInputElement; expect(el.value).toBe('');
    expect((screen.getByRole('button', { name: 'Saqlash va hisoblash' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(el, { target: { value: '500' } }); bos('Saqlash va hisoblash'); await waitFor(() => expect(f).toHaveBeenCalled());
    expect(yozildi).toHaveLength(1); expect(yozildi[0].data).toMatchObject({ versiya: 4, min_reys: 90000 });
    expect(yozildi[0].data!.qatorlar).toEqual([...TARIF.tarif.qatorlar, { sinf: 'sochma', mashina_sinf: null, km_dan: 0, stavka_tkm: 500, manba: 'qolda', manba_soni: null }]);
  });
  it('mavjud qator almashadi, takror qator chiqmaydi', () => { const q = tarifgaQosh(TARIF.tarif.qatorlar as never, 'boshqa' as never, 900); expect(q).toHaveLength(2); expect(q.at(-1)?.stavka_tkm).toBe(900); });
  it('boshqa odam o‘zgartirgan bo‘lsa — yangi versiya o‘qiladi, yozilgan narx qoladi', async () => {
    const yozildi = shlyuz([TARIF, { ...TARIF, tarif: { ...TARIF.tarif, versiya: 6 } }], [{ ok: false, code: 'VERSION_CONFLICT' }, { ok: true, versiya: 7 }]); const f = vi.fn();
    render(<TarifKirit kompaniyaId={8} sinf="sochma" onSaqlandi={f} />);
    const el = await screen.findByLabelText(/1 t·km narxi/) as HTMLInputElement; fireEvent.change(el, { target: { value: '500' } }); bos('Saqlash va hisoblash');
    await waitFor(() => expect(m.toast).toHaveBeenCalled()); expect(el.value).toBe('500'); expect(f).not.toHaveBeenCalled();
    await waitFor(() => expect((screen.getByRole('button', { name: 'Saqlash va hisoblash' }) as HTMLButtonElement).disabled).toBe(false)); bos('Saqlash va hisoblash'); await waitFor(() => expect(f).toHaveBeenCalled());
    expect(yozildi.map((x) => x.data!.versiya)).toEqual([4, 6]); expect(yozildi[0].operation_id).not.toBe(yozildi[1].operation_id);
  });
  it('narx «tarif yo‘q» desa shu yerning o‘zida kiritiladi va narx qayta so‘raladi', async () => {
    const HISOB = { narx: 95000, sabab: null, sinf: 'sochma', sinf_manba: 'nom', km: 19, taxminiy: false, tolanadigan_t: 10, tonna_sabab: 'ogirlik', stavka_tkm: 500, hisob: 95000, yol_narxi: 95000, qoida: 'hisob', qoshimcha: [], mumkin: [], tarif: { versiya: 5, manba: 'kompaniya' } };
    let bor = false;
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => { const s = JSON.parse(String(i?.body)) as Sorov; if (s.amal === 'tarif_saqla') bor = true;
      return Response.json({ ok: true, natija: s.amal === 'tarif_ol' ? TARIF : s.amal === 'tarif_saqla' ? { ok: true, versiya: 5 } : { ok: true, hisob: bor ? HISOB : { ...HISOB, narx: null, hisob: null, yol_narxi: null, stavka_tkm: null, sabab: 'TARIF_YOQ', tarif: null } } }); }));
    const KIRISH = { nom: 'Qum', km: 19, km_manba: 'yol' as const, tonna: 10 } as unknown as Parameters<typeof useTizimNarxi>[1];
    const Sinov = () => <TizimNarxi h={useTizimNarxi(8, KIRISH)} qolda={false} onTizimga={vi.fn()} onOzgardi={vi.fn()} />;
    render(<Sinov />);
    fireEvent.change(await screen.findByLabelText(/1 t·km narxi/), { target: { value: '500' } }); bos('Saqlash va hisoblash');
    await waitFor(() => expect(screen.getByTestId('tizim-narx-izoh').textContent?.replace(/\s/g, ' ')).toContain('95 000')); expect(screen.queryByTestId('tarif-kirit')).toBeNull();
  });
  it('yozish huquqi yo‘q — maydon yo‘q, kim kiritishi aytiladi', async () => {
    shlyuz([{ ...TARIF, yozish: false }], []); render(<TarifKirit kompaniyaId={8} sinf="sochma" onSaqlandi={vi.fn()} />);
    expect((await screen.findByText(/tasdiqlaydigan xodim kiritadi/))).toBeTruthy(); expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('bepul savollar va haq hisobi', () => {
  it('har tayyor savol modelsiz niyatga tushadi', () => expect(TASHUVCHI_SAVOLLARI.map((s) => tezSavolTani(s)?.tur)).toEqual(['reys', 'yukBosh', 'hujjatMuddat']));
  it('noma’lum narx 0 emas; nizo va to‘langani yig‘indiga kirmaydi; to‘lanmagan deyish faqat holat ma’lum bo‘lsa', () => {
    const q = (x: object) => ({ bron_id: 1, kompaniya_id: 1, mijoz: 'A', holat: 'yopildi', narx_qqs_siz: 100, qqs_foiz: 12, tolov_shakli: 'naqd', yetkazildi_vaqt: '2026-12-02T00:00:00Z', tolov_holat: null, ...x });
    const x = haqimXulosa(haqimTekshir({ toliq: true, reyslar: [q({}), q({ bron_id: 2, narx_qqs_siz: null }), q({ bron_id: 3, kompaniya_id: 2, mijoz: 'B', tolov_holat: 'kutilmoqda', yetkazildi_vaqt: '2026-12-01T00:00:00Z' }), q({ bron_id: 4, holat: 'nizo' }), q({ bron_id: 5, tolov_holat: 'chiqarildi' }), q({ bron_id: 6, tolov_holat: 'qaytarildi' }), q({ bron_id: 7, tolov_holat: 'qaytarish_sorovi' })] }));
    expect(x).toMatchObject({ tolangan: 1, nizoda: 1, qaytgan: 2 });
    expect(x.mijozlar.map((y) => [y.mijoz, y.soni, y.asos, y.qqs, y.tolovMalum])).toEqual([['B', 1, 100, 12, true], ['A', 2, null, null, false]]);
    expect(() => haqimTekshir({ reyslar: [{ bron_id: 'x' }] })).toThrow();
  });
});
