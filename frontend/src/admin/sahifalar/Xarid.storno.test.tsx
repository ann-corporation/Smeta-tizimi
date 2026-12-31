// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// Faqat sintetik ma'lumot. t2-xarid-storno klienti haqiqiy: faqat tarmoq (yozAmali, fetch) mock.
const m = vi.hoisted(() => ({ navbat: vi.fn(), yoz: vi.fn(), oqi: vi.fn(), qatorlar: vi.fn(), sora: vi.fn() }));
vi.mock('../../umumiy/ui/Tasdiq', async (asl) => ({ ...(await asl<Record<string, unknown>>()), matnSora: m.sora }));
vi.mock('../../api/t2-xarid', () => ({ xaridNavbatOl: m.navbat, navbatJami: () => 1, materialSora: vi.fn(), xaridBekor: vi.fn(), xaridKeldi: vi.fn(), xaridOldim: vi.fn(), xaridTolandi: vi.fn(), zayavkaTasdiq: vi.fn() }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<Record<string, unknown>>()), yozAmali: m.yoz, yangiOperationId: () => 'op-1' }));
vi.mock('../../api/vaqtli-fetch', async (asl) => ({ ...(await asl<Record<string, unknown>>()), vaqtliOqish: m.oqi }));
vi.mock('../../api/t2-toliq-oqish', () => ({ t2ToliqOqi: m.qatorlar }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkalarOl: vi.fn(), sbZayavkaHolatYoz: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1 } }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({}), useGlobalObyektId: () => [null, () => {}] }));
vi.mock('../../lib/jarvis/useSahifaKontekst', () => ({ useSahifaKontekst: () => {} }));
vi.mock('../../components/ombor/OmborHujjatTugma', () => ({ OmborHujjatTugma: () => null }));
vi.mock('../../components/ombor/HujjatdanToldirish', () => ({ HujjatdanToldirish: () => null }));
vi.mock('../../umumiy/ui/GuruhliTbody', () => ({ GuruhliBandlar: <T,>({ bandlar, band }: { bandlar: T[]; band: (x: T) => React.ReactNode }) => <>{bandlar.map(band)}</> }));
import Xarid from './Xarid';

const z = { id: 20, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', miqdor: 5, birligi: 't', kerak_sana: null, izoh: null, holat: 'approved', yetkazildi: 0, sana: '2026-01-02' };
const navbat = (imkon: Record<string, boolean>, meniki: unknown[] = []) => ({ ok: true, natija: { imkon: { sorov: true, tasdiq: false, xarid: false, qabul: false, tolov: false, ...imkon },
  tasdiqlash: [], sotib_olish: [], kelishi: [], tolash: [], meniki, jami: { tasdiqlash: 0, sotib_olish: 0, kelishi: 0, tolash: 0, meniki: meniki.length } } });
const KIRIMLAR = { ok: true, jami: 1, kirimlar: [{ id: 9, zayavka_id: 20, obyekt_id: 3, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', birligi: 't', miqdor: 6, keldi_miqdor: 5, yetkazuvchi: 'Alfa', keldi_vaqt: '2026-12-20T05:00:00Z' }] };
const ZANJIR = (o: Record<string, unknown> = {}) => ({ ok: true, jami: 1, narx_ochiq: { xarid: false, buyurtma: false }, zanjirlar: [{ zayavka: { ...z, yetkazildi: 5 }, smeta: null, smeta_noaniq: 0,
  xaridlar: [{ id: 9, holat: 'keldi', miqdor: 5, birligi: 't', yetkazuvchi: 'Alfa', narx: null, kirimlar: [{ harakat_id: 55, sana: '2026-12-20', miqdor: 5, bekor: false, sabab: null }, { harakat_id: 50, sana: '2026-12-19', miqdor: 7, bekor: true, sabab: 'boshqa mol' }] }],
  buyurtmalar: null, ombor_kirimlari: null, m29: null, ...o }] });
/** /api/sb javoblari soro nomi bo'yicha. */
const server = (j: Record<string, unknown>) => m.oqi.mockImplementation(async (_y: string, i: RequestInit) => {
  const b = JSON.parse(String(i.body)) as { soro: string }; const r = j[b.soro];
  return Response.json(r && (r as { ok?: boolean }).ok ? { ok: true, natija: r } : r);
});
const YOQ = { ok: false, code: 'FUNKSIYA_YOQ', error: 'server' };
afterEach(() => { cleanup(); Object.values(m).forEach((f) => f.mockReset()); });

async function oynagacha() {
  render(<Xarid />);
  fireEvent.click(await screen.findByRole('button', { name: 'Kelgan xaridlar' }));
  const karta = await screen.findByTestId('kelgan-karta');
  expect(karta.textContent).toContain('hujjatda: 6');
  fireEvent.click(within(karta).getByRole('button', { name: 'Kirimni bekor qilish' }));
  return screen.findByRole('dialog');
}

describe('Xarid — kelgan kirimni bekor qilish', () => {
  it('oqibat aytiladi, sababsiz bosilmaydi; tasdiqdan keyin yoziladi va ro‘yxat yangilanadi', async () => {
    m.navbat.mockResolvedValue(navbat({ qabul: true })); server({ zayavka_kirimlar_v1: KIRIMLAR });
    m.yoz.mockResolvedValue({ ok: true, miqdor: 5, birligi: 't', qoldiq_keyin: 2, zayavka_holat: 'ordered', nazorat_bekor: true, xarid_oldin: 10, xarid_miqdor: 6 });
    const oyna = await oynagacha();
    expect(within(oyna).getByTestId('storno-oqibat').textContent).toContain('5 t «Sinov obyekt»');
    const ha = within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }) as HTMLButtonElement;
    expect(ha.disabled).toBe(true);
    fireEvent.change(within(oyna).getByRole('textbox'), { target: { value: 'xato' } }); expect(ha.disabled).toBe(true);
    fireEvent.change(within(oyna).getByRole('textbox'), { target: { value: ' boshqa mol kelgan ' } }); expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(ha);
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith({ amal: 'zayavka_xarid_storno_v1', kompaniya_id: 1, xarid_id: 9, sabab: 'boshqa mol kelgan', operation_id: 'op-1' }));
    const holat = await screen.findByText(/obyekt omborida 2 t qoldi/);
    expect(holat).toBeTruthy(); expect(screen.getByText(/Xarid miqdori 10 t emas, endi 6 t/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(m.navbat.mock.calls.length).toBeGreaterThan(1));
  });
  it('rad bo‘lsa oyna ochiq qoladi: oddiy gap va keyingi qadam; qayta bosish shu amal raqami bilan', async () => {
    m.navbat.mockResolvedValue(navbat({ qabul: true })); server({ zayavka_kirimlar_v1: KIRIMLAR });
    m.yoz.mockResolvedValue({ ok: false, code: 'QOLDIQ_YETMAYDI', qoldiq: 2, karantin: 0, kirim: 5, birligi: 't' });
    const oyna = await oynagacha();
    fireEvent.change(within(oyna).getByRole('textbox'), { target: { value: 'boshqa mol kelgan' } });
    fireEvent.click(within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }));
    expect((await within(oyna).findByRole('alert')).textContent).toContain('2 t qolgan, bu kirim esa 5 t');
    fireEvent.click(within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2)); expect(m.yoz.mock.calls[1][0].operation_id).toBe('op-1');
  });
  it('server yangilanmagan — sababi aytiladi, sahifa ishlayveradi', async () => {
    m.navbat.mockResolvedValue(navbat({ qabul: true }, [z])); server({ zayavka_kirimlar_v1: YOQ, zayavka_zanjir_v1: YOQ });
    render(<Xarid />);
    fireEvent.click(await screen.findByRole('button', { name: 'Kelgan xaridlar' }));
    expect(await screen.findByText(/serverda hali yoqilmagan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Zanjir/ }));
    expect(await within(screen.getByTestId('xarid-zanjir')).findByText(/serverda hali yoqilmagan/)).toBeTruthy();
    expect(screen.getByTestId('meniki-karta').textContent).toContain('Sinov sement');
  });
  it('qabul huquqi yo‘q odamda bo‘lim ko‘rinmaydi', async () => {
    m.navbat.mockResolvedValue(navbat({}, [z])); render(<Xarid />);
    await screen.findByTestId('meniki-karta'); expect(screen.queryByTestId('kelgan-xaridlar')).toBeNull(); expect(m.oqi).not.toHaveBeenCalled();
  });
});

describe('Xarid — to‘lov belgisini qaytarish (buxgalter)', () => {
  const TOLANGAN = { ok: true, jami: 1, xaridlar: [{ id: 9, zayavka_id: 20, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', birligi: 't', miqdor: 5, narx: null, summa: null, yetkazuvchi: 'Alfa', holat: 'keldi', tolandi: '2026-12-21T05:00:00Z' }] };
  it('sabab so‘raladi, keyin yoziladi va navbat yangilanadi; noma‘lum summa «—»', async () => {
    m.navbat.mockResolvedValue(navbat({ tolov: true })); server({ zayavka_tolangan_v1: TOLANGAN }); m.yoz.mockResolvedValue({ ok: true });
    m.sora.mockResolvedValueOnce(null).mockResolvedValueOnce('xat').mockResolvedValueOnce(' boshqa xarid edi ');
    render(<Xarid />); fireEvent.click(await screen.findByRole('button', { name: 'To‘langan xaridlar' }));
    const karta = await screen.findByTestId('tolangan-karta'); expect(karta.textContent).toContain('— so‘m'); expect(karta.textContent).not.toContain('0 so‘m');
    const tugma = within(karta).getByRole('button', { name: 'To‘lov belgisini qaytarish' });
    fireEvent.click(tugma); await waitFor(() => expect(m.sora).toHaveBeenCalledTimes(1)); fireEvent.click(tugma); await waitFor(() => expect(m.sora).toHaveBeenCalledTimes(2)); expect(m.yoz).not.toHaveBeenCalled();
    fireEvent.click(tugma); await waitFor(() => expect(m.yoz).toHaveBeenCalledWith({ amal: 'zayavka_xarid_tolov_bekor_v1', kompaniya_id: 1, xarid_id: 9, sabab: 'boshqa xarid edi', operation_id: 'op-1' }));
    await waitFor(() => expect(m.navbat.mock.calls.length).toBeGreaterThan(1));
  });
  it('30 tadan eskisi serverda qidiriladi; yopilgan oy sabab so‘raganda aytiladi', async () => {
    m.navbat.mockResolvedValue(navbat({ tolov: true })); server({ zayavka_tolangan_v1: { ...TOLANGAN, jami: 45, xaridlar: [{ ...TOLANGAN.xaridlar[0], oy_yopiq: true }] } }); m.sora.mockResolvedValue(null);
    render(<Xarid />); fireEvent.click(await screen.findByRole('button', { name: 'To‘langan xaridlar' }));
    const karta = await screen.findByTestId('tolangan-karta'); expect(karta.textContent).toContain('oy yopilgan');
    fireEvent.click(within(karta).getByRole('button', { name: 'To‘lov belgisini qaytarish' })); await waitFor(() => expect(m.sora.mock.calls.at(-1)?.[0].matn).toContain('oy yopilgan'));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Xaridni qidirish' }), { target: { value: ' Alfa ' } }); fireEvent.click(screen.getByRole('button', { name: 'Qidirish' }));
    await waitFor(() => expect(m.oqi.mock.calls.some((c) => JSON.stringify(c).includes('Alfa') && !JSON.stringify(c).includes(' Alfa '))).toBe(true));
  });
  it('to‘lov huquqi yo‘q odamda bo‘lim ko‘rinmaydi; to‘langan xarid stornosi buxgalterga yo‘llaydi', async () => {
    m.navbat.mockResolvedValue(navbat({ qabul: true })); server({ zayavka_kirimlar_v1: KIRIMLAR }); m.yoz.mockResolvedValue({ ok: false, code: 'TOLANGAN' });
    const oyna = await oynagacha(); expect(screen.queryByTestId('tolangan-xaridlar')).toBeNull();
    fireEvent.change(within(oyna).getByRole('textbox'), { target: { value: 'boshqa mol kelgan' } }); fireEvent.click(within(oyna).getByRole('button', { name: 'Ha, kirimni bekor qilish' }));
    expect((await within(oyna).findByRole('alert')).textContent).toContain('Avval buxgalter');
  });
});

describe('Xarid — so‘rov zanjiri', () => {
  it('yo‘q bo‘g‘in «bog‘lanmagan», bekor kirim belgilanadi, yopiq narx haqida gap yo‘q; huquqsiz odamda tanlash tugmasi yo‘q', async () => {
    m.navbat.mockResolvedValue(navbat({}, [z])); server({ zayavka_zanjir_v1: ZANJIR() });
    render(<Xarid />);
    fireEvent.click(await screen.findByRole('button', { name: /^Zanjir/ }));
    const r = await screen.findByRole('list', { name: 'So‘rov zanjiri' });
    expect(JSON.parse(String(m.oqi.mock.calls[0][1].body))).toEqual({ soro: 'zayavka_zanjir_v1', kompaniya_id: 1, zayavka_id: 20 });
    const [smeta, xarid, kirim, m29] = [...r.children].map((x) => x.textContent ?? '');
    expect(smeta).toContain('bog‘lanmagan'); expect(m29).toContain('bog‘lanmagan');
    expect(xarid).toContain('Alfa'); expect(xarid).not.toContain('narx');
    expect(kirim).toContain('bekor qilingan'); expect(kirim).toContain('boshqa mol');
    expect(screen.queryByRole('button', { name: 'Smeta qatorini tanlash' })).toBeNull();
  });
  it('smeta qatori tanlanadi va yoziladi; mehnat va eski versiya qatori ro‘yxatda yo‘q', async () => {
    m.navbat.mockResolvedValue(navbat({ xarid: true }, [z])); server({ zayavka_zanjir_v1: ZANJIR() });
    m.qatorlar.mockResolvedValue({ ok: true, toliq: true, qatorlar: [
      { qator_id: 301, kod: 'М-1', nom: 'Sinov sement M400', birlik: 'т', kat: 'МАТ', smeta_hajm: 12 },
      { qator_id: 302, kod: 'М-2', nom: 'Sinov qum', birlik: 'м3', kat: 'МАТ', smeta_hajm: null },
      { qator_id: 303, kod: '1', nom: 'Sinov mehnat', birlik: 'чел-ч', kat: 'ЧЕЛ', smeta_hajm: 3 },
      { qator_id: 304, kod: 'М-9', nom: 'Eski sement', birlik: 'т', kat: 'МАТ', smeta_hajm: 0 }] });
    m.yoz.mockResolvedValueOnce({ ok: false, code: 'QATOR_ESKI_VERSIYA' }).mockResolvedValue({ ok: true });
    render(<Xarid />);
    fireEvent.click(await screen.findByRole('button', { name: /^Zanjir/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Smeta qatorini tanlash' }));
    const tanlov = await screen.findByTestId('smeta-qator-tanlov');
    await within(tanlov).findByRole('button', { name: /Sinov qum/ });
    expect(within(tanlov).getByRole('button', { name: /Sinov qum/ }).textContent).toContain('—');
    expect(within(tanlov).queryByText(/Sinov mehnat|Eski sement/)).toBeNull();
    fireEvent.change(within(tanlov).getByRole('textbox'), { target: { value: 'sement' } });
    expect(within(tanlov).queryByRole('button', { name: /Sinov qum/ })).toBeNull();
    fireEvent.click(within(tanlov).getByRole('button', { name: /M400/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('eski smeta versiyasidan');
    fireEvent.click(within(screen.getByTestId('smeta-qator-tanlov')).getByRole('button', { name: /M400/ }));
    await waitFor(() => expect(screen.queryByTestId('smeta-qator-tanlov')).toBeNull());
    expect(m.yoz).toHaveBeenLastCalledWith({ amal: 'zayavka_qator_bogla_v1', kompaniya_id: 1, zayavka_id: 20, qator_id: 301, operation_id: 'op-1' });
    expect(m.oqi).toHaveBeenCalledTimes(2);
  });
  it('bog‘langan qator: eski versiya belgisi va bog‘ni olib tashlash (null)', async () => {
    m.navbat.mockResolvedValue(navbat({ xarid: true }, [z])); m.yoz.mockResolvedValue({ ok: true });
    server({ zayavka_zanjir_v1: { ...ZANJIR({ smeta: { qator_id: 301, kod: 'М-1', nomi: 'Sinov sement M400', birligi: 'т', hajm: null, versiya_holat: 'almashtirilgan', manba: 'zayavka' }, m29: [{ harakat_id: 70, davr: '2026-12', miqdor: null, birligi: 'т', bekor: false }] }) } });
    render(<Xarid />);
    fireEvent.click(await screen.findByRole('button', { name: /^Zanjir/ }));
    expect(await screen.findByText('eski smeta versiyasi')).toBeTruthy(); expect(screen.getByText(/miqdori taqsimlanmagan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bog‘ni olib tashlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(expect.objectContaining({ amal: 'zayavka_qator_bogla_v1', qator_id: null })));
  });
});
