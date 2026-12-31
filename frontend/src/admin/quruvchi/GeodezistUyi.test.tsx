// @vitest-environment jsdom
/** Geodezist ekrani (390 px telefon): navbat, tez o'lchov, darhol baho, telefonda saqlash, rad va qoralama. Haqiqiy hook + navbat, soxta server. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 100 }, joriy: { id: 1, rol: 'geodezist', permissions: ['company.read', 'self.work.read', 'survey.write'] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('../../umumiy/ui/IyerarxiyaTanlagich', () => ({ IyerarxiyaTanlagich: (p: { obyektlar: { id: number; nom: string }[]; onTanla: (id: number) => void }) => <div>{p.obyektlar.map((o) => <button key={o.id} onClick={() => p.onTanla(o.id)}>{o.nom}</button>)}</div> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { bugunToshkent } from '../../lib/aosr-sana';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import GeodezistUyi from './GeodezistUyi';

const bugun = bugunToshkent();
const SXEMA = { id: 31, meniki: true, aosr_id: null, aosr_raqam: null, qator_id: 9, nom: 'Ijro sxemasi: devor', raqam: null, varaq: '1', sana: bugun, chizdi_fio: 'Sinov Geodezist', tekshirdi_fio: null, document_id: null, fayl: null, chetlanishlar: [], olchov_soni: 2, chetda_soni: 1 };
const javobAsl = (q: Record<string, unknown> = {}) => ({ ok: true, obyektlar: [{ id: 7, nom: 'Sinov bino' }], obyekt_id: 7, men: 'Sinov Geodezist',
  ijro: { ok: true, sxemalar: [SXEMA, { ...SXEMA, id: 32, meniki: false, nom: 'Boshqa odam sxemasi' }], geodez: [] },
  ishlar: [{ qator_id: 5, kod: 'E6-1', nom: 'Poydevor betoni', birlik: 'm3', kat: null, tur: 'bl', fakt_hajm: 5, yashirin: true, akt_bor: false }, { qator_id: 6, kod: 'C1', nom: 'Beton B25', birlik: 'm3', kat: null, tur: 'mat', fakt_hajm: 5, yashirin: true, akt_bor: false },
    { qator_id: 9, kod: 'E8', nom: 'Devor', birlik: 'm3', kat: null, tur: 'bl', fakt_hajm: 1, yashirin: false, akt_bor: false }],
  aosrlar: [{ id: 3, raqam: 'Я-3', holat: 'yangi', sana: bugun, ish_nomi: 'Gidroizolyatsiya', izoh: null, qoralama_sabab: null, qoralama_belgi: false }], bog: [], bekorlar: [{ tur: 'sxema', id: 20, nom: 'Eski sxema', sana: bugun, sabab: 'Varaq xato' }],
  imzochilar: [{ rol: 'texnadzor', fio: 'Nazoratchi Sinov' }, { rol: 'pudratchi', topilmadi: true }], asboblar: [{ nom: 'Taxeometr', raqam: '77', tekshiruv_sana: '2026-01-01', amal_gacha: kunQosh(bugun, 5) }], ...q });
type Soro = { url: string; b: Record<string, any> };
let sorovlar: Soro[]; let asosiy: () => unknown; let yozJavob: () => Response | Promise<Response>;
const yozuvlar = () => sorovlar.filter((s) => s.url.endsWith('/sb-yoz'));

beforeEach(() => {
  kont.k.foydalanuvchi.id += 1; localStorage.clear(); sorovlar = []; asosiy = () => ({ ok: true, natija: javobAsl() }); yozJavob = () => Response.json({ ok: true, natija: { ok: true, id: 1, chetda_soni: 0 } });
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true }); vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit) => {
    const b = o?.body instanceof FormData ? Object.fromEntries(o.body.entries()) : JSON.parse(String(o?.body ?? '{}')) as Record<string, unknown>; sorovlar.push({ url, b });
    if (url.endsWith('/hujjat-yukla')) return Response.json({ ok: true, document_id: 501 });
    if (url.endsWith('/sb-yoz')) return yozJavob();
    if (b.soro === 'aosr_ijro_geodezist_v1') { const j = asosiy(); if (j instanceof Error) throw j; return Response.json(j); }
    return Response.json({ ok: false, error: 'x' });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const och = () => render(<MemoryRouter><GeodezistUyi /></MemoryRouter>);
const vazifalar = () => screen.getAllByTestId('geodezist-vazifa');
const yoz = (nom: string | RegExp, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });
const olchov = (h = '106') => { fireEvent.change(screen.getByLabelText(/1-o‘lchov/), { target: { value: 'A-1 o‘qi' } }); yoz('Loyiha, mm', '100'); yoz('Haqiqiy, mm', h); };

describe('Geodezist ish joyi', () => {
  it('tepada asbob muddati, АОСР va sxemasiz ish; material qatori va sxemasi bor ish chiqmaydi; pul so‘ralmaydi', async () => {
    och(); await screen.findByText('Sinov bino');
    expect(screen.getByTestId('asbob-ogoh').textContent).toMatch(/Taxeometr № 77.*5 kundan keyin/);
    expect(vazifalar().map((x) => x.querySelector('span')!.firstChild!.textContent)).toEqual(['Gidroizolyatsiya', 'Poydevor betoni']);
    expect(screen.queryByText('Beton B25')).toBeNull();
    expect(screen.getByTestId('geodezist-bekor').textContent).toContain('Varaq xato');
    expect(sorovlar.map((s) => s.url).some((u) => u.includes('/grafik') || u.includes('hujjat-royxat'))).toBe(false);
  });
  it('4 maydon va bitta bosish: ish, sana, ism tayyor; baho darhol; dopusksiz — baho yo‘q (o‘ylab topilmaydi)', async () => {
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[1]).getByRole('button', { name: 'Ijro sxemasi' }));
    olchov();
    expect(screen.getByTestId('baho').dataset.ichida).toBe('null');
    yoz('Dopusk ±, mm', '5'); expect(screen.getByTestId('baho').dataset.ichida).toBe('false'); expect(screen.getByTestId('baho').textContent).toContain('Dopuskdan chiqdi');
    yoz('Haqiqiy, mm', '105'); expect(screen.getByTestId('baho').dataset.ichida).toBe('true');
    expect((screen.getByLabelText('Haqiqiy, mm') as HTMLInputElement).inputMode).toBe('decimal');
    fireEvent.click(screen.getByTestId('sxema-saqla'));
    await waitFor(() => expect(yozuvlar()).toHaveLength(1));
    expect(yozuvlar()[0].b).toMatchObject({ amal: 'aosr_ijro_sxema_yoz_v1', kompaniya_id: 1, obyekt_id: 7, qator_id: 5, aosr_id: null, document_id: null,
      malumot: { nom: 'Ijro sxemasi: Poydevor betoni', chizdi_fio: 'Sinov Geodezist', sana: bugun, chetlanishlar: [{ nom: 'A-1 o‘qi', loyiha: '100', haqiqiy: '105', birlik: 'mm', dopusk_minus: '5', dopusk_plus: '5' }] } });
    await screen.findByText('Sizdan kutilmoqda'); expect(screen.queryByTestId('geodezist-navbat')).toBeNull();
  });
  it('ishora tugmasi va keyingi o‘lchov: birlik va dopusk odamning o‘zi yozganidan', async () => {
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[1]).getByRole('button', { name: 'Ijro sxemasi' }));
    olchov(); yoz('Dopusk ±, mm', '4'); fireEvent.click(screen.getByRole('button', { name: 'Loyiha, mm: ishorani almashtirish' }));
    expect((screen.getByLabelText('Loyiha, mm') as HTMLInputElement).value).toBe('-100');
    fireEvent.click(screen.getByRole('button', { name: '+ Yana o‘lchov' }));
    expect((screen.getAllByLabelText('Dopusk ±, mm') as HTMLInputElement[]).map((x) => x.value)).toEqual(['4', '4']);
    expect((screen.getAllByLabelText('Loyiha, mm') as HTMLInputElement[])[1].value).toBe('');
  });
  it('geodezik akt: asbob, raqam, imzochi tayyor; asbob muddati o‘tgan bo‘lsa saqlab bo‘lmaydi', async () => {
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[0]).getByRole('button', { name: 'Ijro s‘yomkasi' }));
    expect((screen.getByLabelText('Zavod raqami') as HTMLInputElement).value).toBe('77'); expect(screen.getByText('Nazoratchi Sinov')).toBeTruthy(); expect(screen.getAllByText('ma’lumotnomada yo‘q').length).toBeGreaterThan(0);
    yoz('Dopusk plan bo‘yicha, mm', '5'); yoz('1-nuqta nomi', 'T1'); yoz('X loyiha, m', '10'); yoz('Y loyiha, m', '20'); yoz('X haqiqiy, m', '10.003'); yoz('Y haqiqiy, m', '20.0041');
    expect(screen.getByTestId('baho').dataset.ichida).toBe('false'); yoz('Y haqiqiy, m', '20.004'); expect(screen.getByTestId('baho').dataset.ichida).toBe('true');
    yoz('Amal qilish muddati', '2026-01-02'); expect((screen.getByTestId('geodez-saqla') as HTMLButtonElement).disabled).toBe(true);
    yoz('Amal qilish muddati', kunQosh(bugun, 5)); fireEvent.click(screen.getByTestId('geodez-saqla'));
    await waitFor(() => expect(yozuvlar()).toHaveLength(1));
    expect(yozuvlar()[0].b).toMatchObject({ amal: 'aosr_ijro_geodez_yoz_v1', aosr_id: 3, malumot: { tur: 'syomka', raqam: 'IS-1', asbob_nom: 'Taxeometr', bajardi_fio: 'Sinov Geodezist', imzochi_rollar: ['texnadzor', 'pudratchi'] } });
  });
  it('internet yo‘q: yozuv (fayli bilan) telefonda, navbatdagi ish qayta so‘ralmaydi; internet kelganda o‘sha operation_id bilan bir marta ketadi', async () => {
    const on = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[1]).getByRole('button', { name: 'Ijro sxemasi' }));
    olchov(); on.mockReturnValue(false);
    const f = new File([new TextEncoder().encode('%PDF-1.7')], 'sxema.pdf', { type: 'application/pdf' }); Object.defineProperty(f, 'arrayBuffer', { value: async () => new TextEncoder().encode('%PDF-1.7').buffer });
    fireEvent.change(screen.getByLabelText(/Sxema fayli/), { target: { files: [f] } }); expect(screen.getByText('sxema.pdf')).toBeTruthy();
    fireEvent.click(screen.getByTestId('sxema-saqla'));
    expect((await screen.findByTestId('geodezist-navbat')).textContent).toContain('1 ta'); expect(yozuvlar()).toHaveLength(0);
    expect(vazifalar()).toHaveLength(1);
    on.mockReturnValue(true); yozJavob = () => Response.json({ ok: false, error: 'server' }, { status: 503 }); fireEvent(window, new Event('online'));
    await waitFor(() => expect(yozuvlar()).toHaveLength(1)); await waitFor(() => expect(screen.getByTestId('geodezist-navbat')).toBeTruthy());
    yozJavob = () => Response.json({ ok: true, natija: { ok: true, id: 2 } }); fireEvent.click(screen.getByRole('button', { name: 'Hozir yuborish' }));
    await waitFor(() => expect(screen.queryByTestId('geodezist-navbat')).toBeNull());
    expect(new Set(yozuvlar().map((y) => y.b.operation_id)).size).toBe(1); expect(yozuvlar().at(-1)!.b.document_id).toBe(501);
    const yuk = sorovlar.filter((s) => s.url.endsWith('/hujjat-yukla')); expect(yuk).toHaveLength(1); expect(yuk[0].b).toMatchObject({ turi: 'ijro_sxema', obyekt_id: '7' }); expect(yuk[0].b).not.toHaveProperty('loyiha_id');
  });
  it('server rad etdi: sababi ko‘rinadi, «Tuzatish» hamma yozilganini qaytaradi', async () => {
    yozJavob = () => Response.json({ ok: true, natija: { ok: false, code: 'OBYEKT_DOIRA' } });
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[1]).getByRole('button', { name: 'Ijro sxemasi' })); olchov(); fireEvent.click(screen.getByTestId('sxema-saqla'));
    const rad = await screen.findByTestId('geodezist-rad'); expect(rad.textContent).toContain('biriktirilmagansiz');
    fireEvent.click(within(rad).getByRole('button', { name: 'Tuzatish' })); expect((screen.getByLabelText('Haqiqiy, mm') as HTMLInputElement).value).toBe('106');
    yozJavob = () => Response.json({ ok: true, natija: { ok: true, id: 4 } }); fireEvent.click(screen.getByTestId('sxema-saqla'));
    await waitFor(() => expect(screen.queryByTestId('geodezist-rad')).toBeNull()); expect(yozuvlar()).toHaveLength(2);
  });
  it('qoralama yopilsa ham turadi va davom ettiriladi', async () => {
    och(); fireEvent.click(within((await screen.findAllByTestId('geodezist-vazifa'))[1]).getByRole('button', { name: 'Ijro sxemasi' })); olchov('101');
    await new Promise((r) => setTimeout(r, 450)); cleanup(); och();
    const q = await screen.findByTestId('geodezist-qoralama'); expect(q.textContent).toContain('Poydevor betoni');
    fireEvent.click(within(q).getByRole('button', { name: 'Davom ettirish' })); expect((screen.getByLabelText('Haqiqiy, mm') as HTMLInputElement).value).toBe('101');
  });
  it('faqat o‘z hujjati va bekor tugmasi faqat unda', async () => {
    och(); const r = await screen.findByTestId('geodezist-hujjatlar');
    expect(within(r).getAllByTestId('sxema-karta')).toHaveLength(1); expect(r.textContent).toContain('1 ta o‘lchov chetda'); expect(within(r).getByRole('button', { name: 'Bekor qilish' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Obyektdagi hammasi/ })); const k = screen.getAllByTestId('sxema-karta'); expect(k).toHaveLength(2);
    expect(within(k.find((x) => x.textContent!.includes('Boshqa odam'))!).queryByRole('button', { name: 'Bekor qilish' })).toBeNull();
  });
  it('holatlar: bir nechta obyekt, biriktirilmagan, server yangilanmagan, aloqasiz oxirgi ko‘rinish', async () => {
    asosiy = () => ({ ok: true, natija: { ok: true, obyekt_id: null, obyektlar: [{ id: 7, nom: 'Bir' }, { id: 8, nom: 'Ikki' }] } });
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Ikki' })); await waitFor(() => expect(sorovlar.some((s) => s.b.obyekt_id === 8)).toBe(true)); cleanup();
    kont.k.foydalanuvchi.id += 1; asosiy = () => ({ ok: true, natija: { ok: true, obyekt_id: null, obyektlar: [] } }); och(); expect(await screen.findByText(/hali obyekt biriktirilmagan/)).toBeTruthy(); cleanup();
    kont.k.foydalanuvchi.id += 1; asosiy = () => ({ ok: false, code: 'FUNKSIYA_YOQ' }); och(); expect((await screen.findByTestId('geodezist-xato')).textContent).toContain('hali yoqilmagan'); cleanup();
    kont.k.foydalanuvchi.id += 1; asosiy = () => ({ ok: true, natija: javobAsl() }); och(); await screen.findByText('Sinov bino'); cleanup();
    asosiy = () => new Error('tarmoq'); och(); expect(await screen.findByText(/Ro‘yxat .* dagi holat/)).toBeTruthy(); expect(vazifalar().length).toBeGreaterThan(0);
  });
});
