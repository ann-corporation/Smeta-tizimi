import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const h = vi.hoisted(() => ({ ruxsat: new Set<string>(['smeta.write', 'financial.write']), ol: vi.fn(), nomzod: vi.fn(), yoz: vi.fn(), ogoh: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7, nom: 'Sinov' } }) }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: (k: string) => h.ruxsat.has(k) }));
vi.mock('../../api/t2-korrektirovka', () => ({ korrektirovkaOl: h.ol, nomzodlarOl: h.nomzod, korrektirovkaYoz: h.yoz, f2OgohOl: h.ogoh }));
import { Korrektirovka } from './Korrektirovka';
import { F2Ogohlar } from './F2Ogohlar';
import { f2OgohTez, useF2Ogoh } from '../../lib/korrektirovka/useF2Ogoh';
import namuna from '../../lib/korrektirovka/ogoh-namuna.json';

/* Hamma ma'lumot o'ylab topilgan. */
const HISOB = { qoshiladi: null, ayriladi: null, jami: null, narxsiz_soni: 0, smetasiz_soni: 0, toliq: false, qatorlar: {} };
const SH = { shartnoma_id: 3, jami_nds_bilan: 1000, boshqa_soni: 0, boshqa_nds_bilan: null, qismlar: [{ tur: 'ds', id: 5, shartnoma_id: 3, raqam: '2', sana: '2026-06-01', jami_nds_bilan: 1000, izoh: null, olindi: true, joriy: true, mos: true }] };
const paket = (x: object = {}) => ({ id: 1, raqam: 'K-1', sana: '2026-05-01', nom: 'Test', izoh: null, holat: 'qoralama', versiya: 2, kelishgan_kim: null, kelishuv_sana: null, kelishuv_hujjat_id: null, kelishuv_hujjat_nom: null, ds: null, qator_soni: 1, hisob: HISOB,
  qatorlar: [{ id: 11, tur: 'yozma', qator_id: null, asl_qator_id: null, asl_nom: null, asl_birlik: null, kod: null, nom: 'Devor', birlik: 'm2', joy: null, farq_hajm: 5, asl_farq_hajm: null, sabab_tur: 'loyihada_yoq', asos_matn: null, hujjat_id: null, hujjat_nom: null, smeta_hajm: null }], ...x });
const NOMZOD = { soni: { qoshimcha: 2 }, cheklandi: false, nomzodlar: [
  { tur: 'qoshimcha', qator_id: 21, kod: 'E1', nom: 'Qo‘shimcha ish', birlik: 'm3', bolim: 'A', smeta_hajm: null, yozilgan_hajm: 3, fakt_hajm: 3, f2_hajm: 0, paketda: 0, taklif_hajm: 3, asl_qator_id: null, asl_nom: null, asl_farq_hajm: null, sabab: null, hujjat_id: null, hujjat_nom: null, aosr_soni: 0 },
  { tur: 'qoshimcha', qator_id: 22, kod: null, nom: 'Hajmsiz ish', birlik: 'm3', bolim: 'A', smeta_hajm: null, yozilgan_hajm: null, fakt_hajm: null, f2_hajm: null, paketda: 0, taklif_hajm: null, asl_qator_id: null, asl_nom: null, asl_farq_hajm: null, sabab: null, hujjat_id: null, hujjat_nom: null, aosr_soni: 0 }] };
const chiz = (yol = '/admin/holat') => render(<MemoryRouter initialEntries={[yol]}><Korrektirovka obyektId={9} /></MemoryRouter>);

beforeEach(() => {
  h.ruxsat = new Set(['smeta.write', 'financial.write']);
  h.ol.mockReset().mockImplementation(async (_k: number, _o: number, id?: number) => ({ ok: true, natija: { paketlar: id ? [paket()] : [], shartnoma: SH } }));
  h.nomzod.mockReset().mockResolvedValue({ ok: true, natija: NOMZOD });
  h.yoz.mockReset().mockResolvedValue({ ok: true, id: 1, versiya: 1 }); h.ogoh.mockReset();
});
afterEach(cleanup);

describe('Korrektirovka', () => {
  it('yopiq holatda server so‘ralmaydi; ochilganda ikkala o‘qish ketadi', async () => {
    chiz(); expect(h.ol).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    expect(await screen.findByTestId('korr-nomzodlar')).toBeTruthy(); expect(h.nomzod).toHaveBeenCalledWith(7, 9);
  });
  it('F-2 havolasidan kelganda o‘zi ochiladi', async () => { chiz('/admin/holat?korrektirovka=1'); expect(await screen.findByTestId('korr-nomzodlar')).toBeTruthy(); });
  it('tanlangan ish yangi korrektirovkaga tushadi; hajmi yo‘q ish tanlanmaydi', async () => {
    chiz('/x?korrektirovka=1'); await screen.findByTestId('korr-nomzodlar');
    expect((screen.getByLabelText('Hajmsiz ish') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Qo‘shimcha ish')); fireEvent.click(screen.getByRole('button', { name: /Yangi korrektirovkaga qo‘shish/ }));
    await waitFor(() => expect(h.yoz).toHaveBeenCalledTimes(2));
    expect(h.yoz.mock.calls[0][0]).toMatchObject({ amal: 'yarat', id: null });
    expect(h.yoz.mock.calls[1][0]).toMatchObject({ amal: 'qator_qosh', id: 1, versiya: 1, malumot: { qatorlar: [{ qator_id: 21, farq_hajm: 3 }] } });
    expect(await screen.findByTestId('korr-paket')).toBeTruthy();
  });
  it('asossiz ish bor: kelishuvga berilmaydi, sababi aytiladi; asos saqlanadi', async () => {
    h.ol.mockImplementation(async (_k: number, _o: number, id?: number) => ({ ok: true, natija: { paketlar: [paket(id ? {} : { qatorlar: undefined })], shartnoma: SH } }));
    chiz('/x?korrektirovka=1'); fireEvent.click(await screen.findByRole('button', { name: /K-1/ }));
    const p = await screen.findByTestId('korr-paket');
    expect((within(p).getByRole('button', { name: 'Kelishuvga berish' }) as HTMLButtonElement).disabled).toBe(true); expect(p.textContent).toContain('1 ta ishda asos yo‘q');
    const asos = within(p).getByLabelText('Asos'); fireEvent.change(asos, { target: { value: '12-xat' } }); fireEvent.blur(asos);
    await waitFor(() => expect(h.yoz).toHaveBeenCalledWith(expect.objectContaining({ amal: 'qator_tahrir', versiya: 2, malumot: { satr_id: 11, asos_matn: '12-xat' } })));
  });
  it('kelishilgan: faol kelishuvga bog‘lanadi; yangi kelishuv yangi jami bilan ochiladi', async () => {
    const jami = { qqs_bilan: 200, qqs: 21, ustamali: 179, ustamasiz: 150, qqs_foiz: 12, ustamasiz_qism: 0, kesim: { chel: 0, mash: 0, mat: 150, ob: 0, subpudrat: 0, svod: 0, ustamasiz: 0, nomalum: 0 }, soat: { chel: 0, mash: 0, mashinist: 0 }, subpudratchilar: [], narxsiz_soni: 0, qator_soni: 1 };
    const k = paket({ holat: 'kelishildi', kelishgan_kim: 'Testov', kelishuv_sana: '2026-05-02', hisob: { ...HISOB, toliq: true, jami } });
    h.ol.mockResolvedValue({ ok: true, natija: { paketlar: [k], shartnoma: SH } });
    chiz('/x?korrektirovka=1'); fireEvent.click(await screen.findByRole('button', { name: /K-1/ }));
    const d = await screen.findByTestId('korr-ds'); expect(screen.getByTestId('korr-yangi-jami').textContent?.replace(/\s/g, ' ')).toContain('1 200 so‘m');
    expect(within(d).getByRole('link', { name: 'Yangi kelishuvni kiritish' }).getAttribute('href')).toContain('ds_summa=1200');
    fireEvent.change(within(d).getByLabelText('Qo‘shimcha kelishuv'), { target: { value: '5' } }); fireEvent.click(within(d).getByRole('button', { name: 'Bog‘lash' }));
    await waitFor(() => expect(h.yoz).toHaveBeenCalledWith(expect.objectContaining({ amal: 'ds_bogla', malumot: { ds_id: 5 } })));
  });
  it('kelishuv kiritilgan, lekin bog‘lanmagan: korrektirovka ikkinchi marta qo‘shilmaydi', async () => {
    h.ol.mockResolvedValue({ ok: true, natija: { paketlar: [paket({ holat: 'kelishildi', kelishgan_kim: 'Testov', kelishuv_sana: '2026-05-02', muhrlandi: true, asos_shartnoma_jami: 800, hisob: { ...HISOB, toliq: true, jami: null } })], shartnoma: SH } });
    chiz('/x?korrektirovka=1'); fireEvent.click(await screen.findByRole('button', { name: /K-1/ })); const d = await screen.findByTestId('korr-ds');
    expect(within(d).getByTestId('korr-shartnoma-ozgardi')).toBeTruthy(); expect(screen.queryByTestId('korr-yangi-jami')).toBeNull(); expect(within(d).getByRole('link', { name: 'Yangi kelishuvni kiritish' }).getAttribute('href')).not.toContain('ds_summa');
  });
  it('bog‘langan kelishuv bekor qilingan: «qoplangan» demaydi, uzish mumkin', async () => {
    h.ol.mockResolvedValue({ ok: true, natija: { paketlar: [paket({ holat: 'kelishildi', kelishgan_kim: 'Testov', kelishuv_sana: '2026-05-02', ds: { id: 5, raqam: '2', sana: '2026-06-01', jami_nds_bilan: 1000, holat: 'bekor' } })], shartnoma: SH } });
    chiz('/x?korrektirovka=1'); fireEvent.click(await screen.findByRole('button', { name: /K-1/ })); const d = await screen.findByTestId('korr-ds-holat');
    expect(d.textContent).toContain('bekor qilingan'); expect(d.textContent).not.toContain('qoplangan'); expect(within(d).getByRole('button', { name: 'Kelishuvdan uzish' })).toBeTruthy();
  });
  it('pul huquqi yo‘q: summa «yopiq», hujjat tugmalari yo‘q', async () => {
    h.ruxsat = new Set(); h.ol.mockResolvedValue({ ok: true, natija: { paketlar: [paket()], shartnoma: { ...SH, jami_nds_bilan: null }, pul_yashirin: true } });
    chiz('/x?korrektirovka=1'); fireEvent.click(await screen.findByRole('button', { name: /K-1/ })); const p = await screen.findByTestId('korr-paket');
    expect(p.textContent).toContain('summa sizga yopiq'); expect(within(p).queryByRole('button', { name: 'Qo‘shimcha kelishuv matni' })).toBeNull();
  });
  it('smeta yozish huquqi yo‘q: faqat sonlar', async () => {
    h.ruxsat = new Set(); chiz('/x?korrektirovka=1'); await waitFor(() => expect(screen.getByTestId('korrektirovka').textContent).toContain('Smetada yo‘q: 2'));
    expect(screen.queryByTestId('korr-nomzodlar')).toBeNull();
  });
  it('server yangilanmagan: sababi ko‘rinadi', async () => {
    h.ol.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Korrektirovka bu bazada hali yoqilmagan (server yangilanmagan).' }); chiz('/x?korrektirovka=1');
    expect((await screen.findByRole('alert')).textContent).toContain('hali yoqilmagan');
  });
});

describe('F-2 ogohlantirishlari', () => {
  const Oyna = () => <F2Ogohlar d={useF2Ogoh(7, 9, 30)} obyektId={9} />;
  const chizO = () => render(<MemoryRouter><Oyna /></MemoryRouter>);
  it('shartnoma: sanalgan qismlar va yetishmaganini kiritish yo‘li', async () => {
    h.ogoh.mockResolvedValue({ ok: true, natija: { akt_id: 30, shu_f2_qqs_bilan: 1, tekshirilmadi: [], ogohlar: [{ kod: 'SHARTNOMA_SUMMASI', kiritilgan_qqs_bilan: 1000, f2_jami_qqs_bilan: 1500, shu_f2_qqs_bilan: 1, farq_qqs_bilan: 500, obyekt_soni: 1, ...SH }] } });
    chizO(); const o = await screen.findByTestId('f2-ogoh-SHARTNOMA_SUMMASI');
    expect(o.textContent).toContain('hisobga olindi'); expect(within(o).getByRole('link', { name: 'Kelishuvni kiritish' }).getAttribute('href')).toBe('/admin/nakopitelniy?obyekt=9&ds=1#shartnoma-svod');
  });
  it('kelishuvsiz ish: korrektirovkaga olib boradi', async () => {
    h.ogoh.mockResolvedValue({ ok: true, natija: { akt_id: 30, shu_f2_qqs_bilan: 1, tekshirilmadi: [{ kod: 'SHARTNOMA_SUMMASI', sabab: 'SHARTNOMA_SUMMA_YOQ' }], ogohlar: [{ kod: 'KELISHUVSIZ_ISH', soni: 1, yangi_soni: 1, oshgan_soni: 0, kutilmoqda_soni: 0, yangi_qqs_bilan: 5, qatorlar: [] }] } });
    chizO(); expect(within(await screen.findByTestId('f2-ogoh-KELISHUVSIZ_ISH')).getByRole('link').getAttribute('href')).toBe('/admin/holat/9?korrektirovka=1');
    expect(screen.getByTestId('f2-ogoh-tekshirilmadi').textContent).toContain('summa kiritilmagan');
  });
  it('sahifa umumiy namunadagi matnni to‘liq ko‘rsatadi (Telegram va ilova bilan bir xil)', async () => {
    h.ogoh.mockResolvedValue({ ok: true, natija: namuna.natija }); const r = chizO(); await screen.findByTestId('f2-ogoh-SHARTNOMA_SUMMASI');
    for (const o of namuna.matnlar.uz.ogohlar) for (const x of [o.sarlavha, o.matn, o.qadam, ...o.qismlar, ...(o.manba ? [o.manba] : [])]) expect(r.container.textContent).toContain(x);
    for (const x of namuna.matnlar.uz.tekshirilmadi) expect(r.container.textContent).toContain(x);
  });
  it('tasdiq oynasi kechikkan ogohlantirishni kutib qolmaydi', async () => {
    h.ogoh.mockReturnValue(new Promise(() => undefined)); expect(await f2OgohTez(7, 9, 30, 5)).toBeNull();
    h.ogoh.mockRejectedValue(new Error('x')); expect(await f2OgohTez(7, 9, 30, 5)).toBeNull(); h.ogoh.mockResolvedValue({ ok: true, natija: { ogohlar: [] } }); expect((await f2OgohTez(7, 9, 30))?.ok).toBe(true);
  });
  it('bazada yoqilmagan bo‘lsa jim, boshqa xatoda aytadi', async () => {
    h.ogoh.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); const a = chizO(); await waitFor(() => expect(h.ogoh).toHaveBeenCalled()); expect(a.container.textContent).toBe(''); cleanup();
    h.ogoh.mockResolvedValue({ ok: false, code: 'TARMOQ', error: 'uzildi' }); chizO(); expect((await screen.findByTestId('f2-ogoh-xato')).textContent).toContain('uzildi');
  });
});
