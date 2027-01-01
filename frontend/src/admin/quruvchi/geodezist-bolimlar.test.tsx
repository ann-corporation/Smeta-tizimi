// @vitest-environment jsdom
/** Syomkadan hajm va cho'kish kuzatuvi: telefonda (navbat bilan) va «Qurilish maydoni» da. Haqiqiy hook + navbat, soxta server; sintetik otmetkalar. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 5100 }, joriy: { id: 1, rol: 'geodezist', permissions: ['company.read', 'self.work.read', 'survey.write'] } }, oqish: false }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
vi.mock('../../umumiy/kontekst/FaqatOqish', () => ({ useFaqatOqish: () => kont.oqish }));
vi.mock('../../umumiy/ui/IyerarxiyaTanlagich', () => ({ IyerarxiyaTanlagich: () => <div /> }));
const toast = vi.hoisted(() => vi.fn()); vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
import { bugunToshkent } from '../../lib/aosr-sana';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import GeodezistUyi from './GeodezistUyi';
import { GeodezistOlchovlari } from './geodezist-ofis';

const bugun = bugunToshkent(); const kecha = kunQosh(bugun, -1);
const UY = { ok: true, obyektlar: [{ id: 7, nom: 'Sinov bino' }], obyekt_id: 7, men: 'Sinov Geodezist', ijro: { ok: true, sxemalar: [], geodez: [] }, ishlar: [], aosrlar: [], bog: [], bekorlar: [], imzochilar: [],
  asboblar: [{ nom: 'Taxeometr', raqam: '77', tekshiruv_sana: '2026-01-01', amal_gacha: kunQosh(bugun, 90) }] };
const ASBOB = { asbob_nom: 'Taxeometr', asbob_raqam: '77', asbob_tekshiruv_sana: '2026-01-01', asbob_amal_gacha: kunQosh(bugun, 90), bajardi_fio: 'Sinov Geodezist', izoh: null, holat: 'faol', bekor_sabab: null, meniki: true, fayl: null };
const HAJM = { id: 4, raqam: 'H-4', sana: kecha, oldingi_sana: null, joy: 'Kotlovan A', usul: 'setka', sirt_1: 'haqiqiy', sirt_2: 'haqiqiy', kesish: 400, tokish: 0, maydon: 400, hisob: {}, document_id: null, boglar: [], ...ASBOB };
const ISHLAR = [{ qator_id: 9, kod: 'E1-1', nom: 'Grunt qazish', birlik: '1000 м3', asos: 'm3', koef: 1000, bolim: 'Yer', smeta_hajm: 2, fakt_hajm: 0.1 }, { qator_id: 10, kod: 'E27', nom: 'Shag‘al to‘shama', birlik: 'т', asos: 't', koef: 1, bolim: null, smeta_hajm: null, fakt_hajm: null },
  { qator_id: 11, kod: 'E8', nom: 'Asfalt', birlik: 'м2', asos: 'm2', koef: 1, bolim: null, smeta_hajm: 5, fakt_hajm: 0 }];
const KIR = { a: '20', b: '20', ustun: 2, qator: 2, tugunlar: [1, 2, 3, 4].map(() => ({ z1: '100', z2: '99' })) };
const nuqta = (sana: string, h: number, mm: number) => ({ sana, h, mm });
const MARKALAR = [{ id: 1, nom: 'M1', joy: 'A/1', chegara_mm: 10, chegara_manba: 'KJ-3', holat: 'faol', soni: 2, birinchi_sana: '2026-10-01', birinchi_h: 100, oldingi_sana: '2026-10-01', oxirgi_sana: kecha, oxirgi_h: 99.988, chokish_mm: 12, oxirgi_farq_mm: 12, eng_kop_mm: 12, chegara_oshdi: true, qatorlar: [nuqta('2026-10-01', 100, 0), nuqta(kecha, 99.988, 12)] },
  { id: 2, nom: 'M2', joy: null, chegara_mm: null, chegara_manba: null, holat: 'faol', soni: 0, chegara_oshdi: null, qatorlar: [] }];
const SIKL = { id: 3, sana: kecha, reper: 'Rp-1', yuklama: '3-qavat', olchovlar: [{ marka_id: 1, h: 99.988 }, { marka_id: 2, h: null }], ...ASBOB };
type Soro = { url: string; b: Record<string, any> }; let sorovlar: Soro[]; let hajm: unknown; let chokish: unknown; let javob: (b: Record<string, any>) => Response | Promise<Response>; let aloqa = true;
const yozuvlar = () => sorovlar.filter((s) => s.url.endsWith('/sb-yoz')).map((s) => s.b);
beforeEach(() => {
  kont.k.foydalanuvchi.id += 1; kont.oqish = false; aloqa = true; localStorage.clear(); sorovlar = []; toast.mockClear(); hajm = { ok: true, yozuvlar: [HAJM], ishlar: ISHLAR }; chokish = { ok: true, markalar: MARKALAR, sikllar: [{ ...SIKL, id: 2, sana: '2026-10-01' }, SIKL] }; javob = () => Response.json({ ok: true, natija: { ok: true, id: 1 } });
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => aloqa);
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit) => {
    const b = o?.body instanceof FormData ? Object.fromEntries(o.body.entries()) : JSON.parse(String(o?.body ?? '{}')) as Record<string, any>; if (!aloqa) throw new TypeError('Failed to fetch'); sorovlar.push({ url, b });
    if (url.endsWith('/tomon')) return Response.json({ ok: true, id: 70 }); if (url.endsWith('/hujjat-yukla')) return Response.json({ ok: true, document_id: 501 }); if (url.endsWith('/sb-yoz')) return javob(b);
    if (b.soro === 'aosr_ijro_geodezist_v1') return Response.json({ ok: true, natija: UY }); if (b.soro === 'aosr_ijro_geodezist_chokish_v1') return Response.json({ ok: true, natija: chokish });
    if (b.soro === 'aosr_ijro_geodezist_hajm_v1') return Response.json({ ok: true, natija: b.yozuv_id ? { ...(hajm as object), kiritma: KIR } : hajm });
    return Response.json({ ok: false, error: 'x' });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const yoz = (nom: string | RegExp, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });
const bos = (nom: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nom }));
async function telefon(bolim: string) { render(<MemoryRouter><GeodezistUyi /></MemoryRouter>); fireEvent.click(await screen.findByRole('button', { name: bolim })); }
const ofis = () => render(<MemoryRouter><GeodezistOlchovlari kompaniyaId={1} obyektId={7} obyektNom="Sinov bino" /></MemoryRouter>);
const jadval = async (matn: string) => { yoz('Jadvalni shu yerga qo‘ying', matn); bos('O‘qish'); };

describe('telefonda: syomkadan hajm', () => {
  it('jadvaldan o‘qiladi, hajm darhol ko‘rinadi, saqlangach serverga faqat otmetkalar ketadi', async () => {
    await telefon('Syomkadan hajm'); fireEvent.click(await screen.findByRole('button', { name: /Kvadratlar/ })); const saqla = () => screen.getByTestId('hajm-saqla') as HTMLButtonElement;
    expect(saqla().disabled).toBe(true); expect(screen.getByTestId('hajm-korinish').textContent).toMatch(/Setka qadamini|Otmetka yozilmagan/);
    await jadval('X;Y;H1;H2\n0;0;100;99\n10;0;100;99\n0;10;100;99\n10;10;100;99'); expect(screen.getByTestId('hajm-korinish').textContent).toMatch(/Qazish100 m³/);
    yoz('Joyi', 'Kotlovan B'); expect(saqla().disabled).toBe(false); fireEvent.click(saqla());
    await waitFor(() => expect(yozuvlar()).toHaveLength(1)); const y = yozuvlar()[0]; expect(y).toMatchObject({ amal: 'aosr_ijro_hajm_yoz_v1', kompaniya_id: 1, obyekt_id: 7, malumot: { raqam: 'H-5', joy: 'Kotlovan B', usul: 'setka', asbob_nom: 'Taxeometr', bajardi_fio: 'Sinov Geodezist' } });
    expect(y.malumot.kiritma.tugunlar).toHaveLength(4); expect(JSON.stringify(y)).not.toMatch(/kesish_m3|narx|summa/); expect(y.operation_id).toMatch(/^[0-9a-f-]{36}$/); await screen.findByTestId('hajm-bolimi');
  });
  it('aloqa yo‘q: telefonda turadi; server rad etsa shakl yo‘qolmaydi va navbatda osilib qolmaydi', async () => {
    await telefon('Syomkadan hajm'); fireEvent.click(await screen.findByRole('button', { name: /Qatlam qalinligi/ }));
    yoz('yoki maydoni, m²', '100'); yoz('1-nuqta qalinlik, mm', '200'); for (const x of screen.queryAllByRole('button', { name: /-nuqtani olib tashlash/ }).slice(1).reverse()) fireEvent.click(x); yoz('Joyi', 'PK 0'); expect(screen.getByTestId('hajm-korinish').textContent).toContain('20 m³');
    javob = () => Response.json({ ok: false, code: 'HISOB_QALINLIK', error: 'HISOB_QALINLIK' }, { status: 400 }); fireEvent.click(screen.getByTestId('hajm-saqla'));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Qatlam usti'), 'danger')); expect((screen.getByLabelText('Joyi') as HTMLInputElement).value).toBe('PK 0'); expect(screen.queryByTestId('geodezist-rad')).toBeNull();
    aloqa = false; fireEvent.click(screen.getByTestId('hajm-saqla')); await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Telefonga yozildi'), 'warn'));
  });
  it('fayldan o‘qilgan jadvalning asli yozuvga biriktiriladi', async () => {
    await telefon('Syomkadan hajm'); fireEvent.click(await screen.findByRole('button', { name: /Kvadratlar/ })); const f = new File(['0;0;100;99\n10;0;100;99\n0;10;100;99\n10;10;100;99'], 'syomka.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Fayl tanlash'), { target: { files: [f] } }); await screen.findByText('syomka.csv asl holida yozuv bilan saqlanadi.'); yoz('Joyi', 'Kotlovan'); fireEvent.click(screen.getByTestId('hajm-saqla'));
    await waitFor(() => expect(yozuvlar()[0]).toMatchObject({ document_id: 501 })); const y = sorovlar.filter((s) => s.url.endsWith('/hujjat-yukla')); expect(y).toHaveLength(1); expect(y[0].b).toMatchObject({ turi: 'geodezik_akt', obyekt_id: '7' });
  });
  it('smeta ishiga bog‘lash: mos birliklar, tonna zichliksiz yuborilmaydi, faktda ko‘p bo‘lsa ochiq aytiladi', async () => {
    await telefon('Syomkadan hajm'); const k = await screen.findByTestId('hajm-karta'); fireEvent.click(within(k).getByRole('button', { name: 'Smeta ishiga bog‘lash' })); const b = await screen.findByTestId('ishga-boglash');
    expect(within(b).queryByText(/Asfalt/)).toBeNull(); fireEvent.click(within(b).getByRole('button', { name: /Shag‘al/ })); const taklif = () => within(screen.getByTestId('ishga-boglash')).getByRole('button', { name: 'Prorabga fakt deb taklif qilish' }) as HTMLButtonElement;
    expect(taklif().disabled).toBe(true); fireEvent.change(within(b).getByLabelText('Zichlik, t/m³'), { target: { value: '1,6' } }); expect(taklif().disabled).toBe(true); fireEvent.change(within(b).getByLabelText('Zichlik manbasi'), { target: { value: 'bayonnoma № 3' } }); expect(taklif().disabled).toBe(false);
    fireEvent.click(within(b).getByRole('button', { name: 'O‘zgartirish' })); fireEvent.click(within(b).getByRole('button', { name: /Grunt/ })); expect(screen.getByTestId('solishtirish').textContent).toMatch(/Syomkada0,4Smetada2Faktda \(jami\)0,1/);
    javob = () => Response.json({ ok: true, natija: { ok: true, code: 'FAKT_KOP' } }); fireEvent.click(taklif()); await waitFor(() => expect(yozuvlar()[0]).toMatchObject({ amal: 'aosr_ijro_hajm_holat_v1', hajm_id: 4, hajm_amal: 'taklif', malumot: { qator_id: 9, olchov: 'kesish' } }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('taklif yuborilmadi'), 'warn'));
  });
  it('loyiha sirtigacha hisob - reja: fakt taklifi yo‘q; keyingi syomkada H2 oldingi bo‘ladi', async () => {
    hajm = { ok: true, yozuvlar: [HAJM, { ...HAJM, id: 5, raqam: 'H-3', sirt_2: 'loyiha' }], ishlar: ISHLAR }; await telefon('Syomkadan hajm'); const [a, r] = await screen.findAllByTestId('hajm-karta');
    fireEvent.click(within(r).getByRole('button', { name: 'Smeta bilan solishtirish' })); fireEvent.click(within(r).getByRole('button', { name: /Grunt/ })); expect(within(r).queryByRole('button', { name: /taklif/ })).toBeNull();
    fireEvent.click(within(a).getByRole('button', { name: 'Keyingi syomka' })); await screen.findByTestId('hajm-forma'); expect((screen.getByLabelText('1-1 H1') as HTMLInputElement).value).toBe('99'); expect((screen.getByLabelText('1-1 H2') as HTMLInputElement).value).toBe(''); expect((screen.getByLabelText(/Oldingi syomka sanasi/) as HTMLInputElement).value).toBe(kecha);
  });
});

describe('telefonda: cho‘kish', () => {
  it('chegaradan oshgani tepada, belgi va so‘z bilan; o‘lchanmagan marka 0 emas', async () => {
    await telefon('Cho‘kish kuzatuvi'); expect((await screen.findByTestId('chokish-oshgan')).textContent).toContain('M1'); const [m1, m2] = screen.getAllByTestId('marka'); expect(m1.textContent).toMatch(/12 mm cho‘kdi/); expect(m1.textContent).toContain('KJ-3'); expect(m2.textContent).toMatch(/Chegara yozilmagan.*Hali o‘lchanmagan/); expect(m2.textContent).not.toMatch(/0 mm/);
  });
  it('yangi o‘lchov: farq darhol, o‘lchanmagani bo‘sh ketadi, oshgani haqida ogohlantiradi', async () => {
    await telefon('Cho‘kish kuzatuvi'); fireEvent.click(await screen.findByRole('button', { name: 'Yangi o‘lchov' })); expect((screen.getByLabelText('Qaysi reperdan') as HTMLInputElement).value).toBe('Rp-1');
    yoz('M1 otmetkasi, m', '99,985'); expect(screen.getAllByTestId('marka-olchov')[0].textContent).toMatch(/15 mm cho‘kdi.*3 mm cho‘kdi.*chegaradan oshdi/);
    javob = () => Response.json({ ok: true, natija: { ok: true, id: 8, oshgan: 1 } }); fireEvent.click(screen.getByTestId('sikl-saqla'));
    await waitFor(() => expect(yozuvlar()[0]).toMatchObject({ amal: 'aosr_ijro_chokish_yoz_v1', chokish_amal: 'olchov', obyekt_id: 7, malumot: { reper: 'Rp-1', olchovlar: [{ marka_id: 1, h: '99,985' }, { marka_id: 2 }] } })); await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('chegaradan oshgan'), 'warn'));
  });
  it('marka: chegara manbasiz saqlanmaydi, tizim o‘zidan qo‘ymaydi', async () => {
    chokish = { ok: true, markalar: [], sikllar: [] }; await telefon('Cho‘kish kuzatuvi'); fireEvent.click(await screen.findByRole('button', { name: 'Marka qo‘shish' })); yoz('Marka nomlari (vergul bilan)', 'M1, M2,M1'); const saqla = () => screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement; expect(saqla().disabled).toBe(false);
    yoz('Loyihadagi chegara, mm', '8'); expect(saqla().disabled).toBe(true); yoz('Qaysi varaqdan', 'KJ-3'); fireEvent.click(saqla());
    await waitFor(() => expect(yozuvlar()[0].malumot.markalar).toEqual(['M1', 'M2'].map((nom) => ({ nom, chegara_mm: '8', chegara_manba: 'KJ-3' }))));
  });
});

describe('«Qurilish maydoni» dagi bo‘lim', () => {
  it('to‘g‘ridan-to‘g‘ri yozadi; oxirgi hisobdagi asbob taklif qilinadi; fayl avval yuklanadi', async () => {
    ofis(); bos('Syomkadan hajm'); await screen.findByTestId('hajm-karta'); fireEvent.click(screen.getByRole('button', { name: /Boshqa dastur/ })); yoz('Joyi', 'Uchastka'); yoz('Dastur nomi', 'Boshqa dastur'); yoz('Qazish, m³', '12,5'); expect((screen.getByTestId('hajm-saqla') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Sxema fayli yoki surati/), { target: { files: [new File(['%PDF-1.7 x'], 'hisob.pdf', { type: 'application/pdf' })] } }); fireEvent.click(screen.getByTestId('hajm-saqla'));
    await waitFor(() => expect(yozuvlar()[0]).toMatchObject({ amal: 'aosr_ijro_hajm_yoz_v1', document_id: 501, malumot: { usul: 'dastur', asbob_nom: 'Taxeometr', kiritma: { dastur: 'Boshqa dastur', kesish: '12,5' } } }));
  });
  it('asbob bir marta yoziladi: hajmda yozilgani cho‘kish shaklida tayyor turadi', async () => {
    hajm = { ok: true, yozuvlar: [], ishlar: ISHLAR }; chokish = { ok: true, markalar: [{ ...MARKALAR[1] }], sikllar: [] }; ofis(); bos('Syomkadan hajm'); fireEvent.click(await screen.findByRole('button', { name: /Qatlam qalinligi/ })); yoz('Joyi', 'PK 0'); yoz('yoki maydoni, m²', '100'); yoz('1-nuqta qalinlik, mm', '200');
    for (const x of screen.queryAllByRole('button', { name: /-nuqtani olib tashlash/ }).slice(1).reverse()) fireEvent.click(x);
    yoz('Nomi (taxeometr, nivelir)', 'Nivelir'); yoz('Zavod raqami', '9'); yoz('Qiyoslangan sana', '2026-01-01'); yoz('Amal qilish muddati', kunQosh(bugun, 90)); yoz('Bajardi (geodezist)', 'Sinov Geodezist'); fireEvent.click(screen.getByTestId('hajm-saqla'));
    await waitFor(() => expect(yozuvlar()).toHaveLength(1)); bos('Cho‘kish kuzatuvi'); fireEvent.click(await screen.findByRole('button', { name: 'Yangi o‘lchov' }));
    expect((screen.getByLabelText('Nomi (taxeometr, nivelir)') as HTMLInputElement).value).toBe('Nivelir'); expect((screen.getByLabelText('Zavod raqami') as HTMLInputElement).value).toBe('9');
  });
  it('faqat o‘qish: yozish tugmalari yo‘q, rasmiy ko‘rinish bor', async () => {
    kont.oqish = true; ofis(); bos('Syomkadan hajm'); const k = await screen.findByTestId('hajm-karta'); expect(screen.queryByRole('button', { name: /Kvadratlar/ })).toBeNull(); expect(within(k).queryByRole('button', { name: /Bekor|bog‘lash|Keyingi/ })).toBeNull();
    fireEvent.click(within(k).getByRole('button', { name: 'Rasmiy ko‘rinish' })); expect(await within(k).findByText(/ВЕДОМОСТЬ ПОДСЧЁТА/)).toBeTruthy();
    bos('Cho‘kish kuzatuvi'); await screen.findByTestId('chokish-bolimi'); expect(screen.queryByRole('button', { name: /Marka qo‘shish|Yangi o‘lchov|O‘zgartirish|Bekor/ })).toBeNull();
  });
  it('server yozishga ruxsat bermasa (laborant, yurist) yozish tugmalari chiqmaydi', async () => {
    hajm = { ...(hajm as object), yozadi: false }; chokish = { ...(chokish as object), yozadi: false }; ofis(); bos('Syomkadan hajm'); await screen.findByTestId('hajm-karta'); expect(screen.queryByRole('button', { name: /Kvadratlar|bog‘lash|Keyingi/ })).toBeNull();
    bos('Cho‘kish kuzatuvi'); await screen.findAllByTestId('marka'); expect(screen.queryByRole('button', { name: /Marka qo‘shish|Yangi o‘lchov|O‘zgartirish|Bekor/ })).toBeNull();
  });
  it('kutilmagan javob - xato matni, bo‘sh ro‘yxat emas', async () => { hajm = { ok: true, yozuvlar: [{}], ishlar: [] }; ofis(); bos('Syomkadan hajm'); expect(await screen.findByRole('button', { name: 'Qayta urinish' })).toBeTruthy(); expect(screen.queryByText(/Hali hajm hisobi yo‘q/)).toBeNull(); });
});
