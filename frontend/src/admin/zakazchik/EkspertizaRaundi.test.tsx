// @vitest-environment jsdom
/** Ekspertiza bo'limi: har holatda bitta keyingi qadam, izohlarni ajratish, javob + tuzatilgan varaq, boshqa kompaniyaga berish, chop shakli. Server javoblari sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Aloqa } from '../../api/t2-tomon';
import type { Ekspertiza, EkspertizaIzoh, EkspertizaTafsilot } from '../../api/t2-hujjat-aylanish';
import { sinovUlagichOrnat } from '../../umumiy/ui/Tasdiq';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 3, nom: 'Sinov', rol: 'boss' } }) }));
import { EkspertizaRaundi } from './EkspertizaRaundi';

const eks = (x: Partial<Ekspertiza> = {}): Ekspertiza => ({ id: 7, obyekt_id: 5, obyekt_nom: 'Sinov obyekti', obyekt_ozimniki: true, nom: 'Sinov loyihasi', bosqich: 'PD', tashkilot: 'Sinov ekspertizasi', tashkilot_kompaniya_id: null,
  ariza_raqam: null, reja_sana: null, masul_id: null, masul_nom: null, izoh: null, zanjir_id: null, versiya: 4, holat: 'topshirildi', raund: 1, topshirildi: '2026-12-01', muddat: '2026-12-20', kechikkan: true,
  xulosa_raqam: null, xulosa_sana: null, xulosa_document_id: null, izoh_soni: 0, ochiq_soni: 0, javob_soni: 0, ...x });
const izoh = (id: number, x: Partial<EkspertizaIzoh> = {}): EkspertizaIzoh => ({ id, raund: 1, raqam: String(id), bolim: 'KJ', matn: `Izoh ${id}`, varaq: null, masul: null, holat: 'ochiq', versiya: 2, javob: null, javob_vaqti: null,
  qaytgan: 0, eski_javoblar: [], revizya: null, murojaat: null, ...x });
const ALOQA = { id: 21, holat: 'faol', qarshi_kompaniya_id: 9, qarshi_nom: 'Sinov loyihachi' } as Aloqa;
const VARAQ = { id: 1, bosqich: 'PD', marka: 'KJ', varaq: '1', obyekt_id: 5, revizyalar: [{ id: 31, revizya: 0, holat: 'ruxsat' }, { id: 32, revizya: 1, holat: 'qoralama' }, { id: 33, revizya: 2, holat: 'bekor' }] };

let d: EkspertizaTafsilot; let royxat: unknown; const yozuv: Array<Record<string, unknown>> = []; let yozJavob: Record<string, unknown>;
const tanlash = vi.fn(); const faylYukla = vi.fn(async () => 77 as number | null);
beforeEach(() => {
  yozuv.length = 0; tanlash.mockClear(); faylYukla.mockClear(); yozJavob = { ok: true, id: 7, versiya: 5, takror: 0 };
  d = { ekspertiza: eks(), ekspert_matni: null, raundlar: [], izohlar: [] }; royxat = null;
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    if (u.startsWith('/api/hujjat-aylanish') && init?.method === 'POST') { yozuv.push(JSON.parse(String(init.body))); return Response.json(yozJavob); }
    if (u.includes('bolim=ekspertizalar')) return Response.json(royxat ?? { ok: true, qatorlar: [d.ekspertiza] });
    if (u.includes('bolim=ekspertiza&')) return Response.json({ ok: true, ...d });
    if (u.startsWith('/api/loyihachi')) return Response.json({ ok: true, toplamlar: [VARAQ] });
    return Response.json({ ok: true, natija: [], qatorlar: [] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sinovUlagichOrnat(null); });
const och = (id: number | null = 7, aloqalar = [ALOQA]) => render(<MemoryRouter><EkspertizaRaundi kompaniyaId={3} aloqalar={aloqalar} tanlangan={id} tanlash={tanlash} faylYukla={faylYukla} /></MemoryRouter>);

describe('Ekspertiza bo‘limi', () => {
  it('ro‘yxat: kechikkani ajratiladi, tugaganlari standart holatda yashirin', async () => {
    royxat = { ok: true, qatorlar: [eks(), eks({ id: 8, nom: 'Tugagan loyiha', holat: 'ijobiy', kechikkan: false })] };
    och(null);
    await screen.findByText('Sinov loyihasi');
    expect(screen.getByText('muddat o‘tgan: 1')).toBeTruthy(); expect(screen.queryByText('Tugagan loyiha')).toBeNull();
    fireEvent.change(screen.getByLabelText('Ko‘rsatish'), { target: { value: 'hammasi' } });
    fireEvent.click(screen.getByText('Tugagan loyiha')); expect(tanlash).toHaveBeenCalledWith(8);
  });
  it('bazada hali yoqilmagan bo‘lsa — sabab ko‘rinadi, sahifa qulamaydi', async () => {
    royxat = { ok: false, code: 'BAZADA_YOQ', error: 'Bu bo‘lim bazada hali yoqilmagan' };
    och(null); await screen.findByText('Bu bo‘lim bazada hali yoqilmagan');
  });
  it('izohlar keldi: matn ajratiladi, jadvalda tuzatiladi, takror raqam saqlashni to‘sadi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Izohlar keldi' }));
    const k = screen.getByTestId('ekspertiza-izoh-kiritish');
    fireEvent.change(within(k).getByLabelText(/Izohlar matni/), { target: { value: 'Hurmatli hamkasblar\n1. Birinchi izoh, varaq KJ-1\n2. Ikkinchi izoh' } });
    fireEvent.click(within(k).getByRole('button', { name: 'Izohlarga ajratish' }));
    expect(within(k).getByText(/Izoh deb olinmagan satrlar: Hurmatli hamkasblar/)).toBeTruthy();
    const raqam = within(k).getAllByLabelText('Raqam');
    fireEvent.change(raqam[1], { target: { value: '1' } });
    const saqla = within(k).getByRole('button', { name: '2 ta izohni 1-raundga yozish' }) as HTMLButtonElement;
    expect(saqla.disabled).toBe(true); expect(within(k).getByText('Bu raqam takrorlangan')).toBeTruthy();
    fireEvent.change(raqam[1], { target: { value: '2' } }); fireEvent.click(saqla);
    await waitFor(() => expect(yozuv[0]).toMatchObject({ amal: 'ekspertiza_amal', harakat: 'izoh_keldi', ekspertiza_id: 7, versiya: 4, kompaniya_id: 3,
      izohlar: [{ raqam: '1', bolim: '', matn: 'Birinchi izoh, varaq KJ-1', varaq: 'KJ-1' }, { raqam: '2', bolim: '', matn: 'Ikkinchi izoh', varaq: '' }], qaytgan_idlar: [] }));
  });
  it('tashkilot QURAI da bo‘lsa natijani foydalanuvchi yozolmaydi', async () => {
    d.ekspertiza = eks({ tashkilot_kompaniya_id: 9, zanjir_id: 3 });
    och(); await screen.findByText(/Hujjat ekspertizada/);
    expect(screen.queryByRole('button', { name: 'Izohlar keldi' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Xulosa keldi' })).toBeNull();
  });
  it('ekspertiza qaytargan matn kiritish maydonida tayyor turadi', async () => {
    d = { ...d, ekspertiza: eks({ tashkilot_kompaniya_id: 9, zanjir_id: 3, holat: 'izoh' }), ekspert_matni: '1. Yuk hisobi yo‘q' };
    och(); expect(((await screen.findByLabelText(/Izohlar matni/)) as HTMLTextAreaElement).value).toBe('1. Yuk hisobi yo‘q');
  });
  it('javob tuzatilgan varaq bilan; bekor qilingan revizya tanlovda yo‘q; ijrochi javobi o‘zi ko‘chmaydi', async () => {
    d = { ...d, ekspertiza: eks({ holat: 'izoh', izoh_soni: 1, ochiq_soni: 1 }), izohlar: [izoh(1, { murojaat: { id: 40, kompaniya_nom: 'Sinov loyihachi', holat: 'bajarildi', muddat: null, javob_matn: 'Sarf qo‘shildi', kechikkan: false } })] };
    och(); const q = await screen.findByTestId('izoh-1');
    expect(within(q).getByText('Sarf qo‘shildi')).toBeTruthy(); expect(within(q).getByText('Javob yo‘q')).toBeTruthy();
    fireEvent.click(within(q).getByRole('button', { name: 'Javob yozish' }));
    const s = await within(q).findByLabelText('Tuzatilgan varaq') as HTMLSelectElement;
    expect([...s.options].map((o) => o.textContent)).toEqual(['— varaqsiz —', 'KJ-1 rev. 1 (qoralama)', 'KJ-1 rev. 0']);
    expect((within(q).getByLabelText('Javob matni') as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(within(q).getByRole('button', { name: 'Ijrochi javobini ko‘chirish' })); fireEvent.change(s, { target: { value: '31' } });
    fireEvent.click(within(q).getByRole('button', { name: 'Javobni saqlash' }));
    await waitFor(() => expect(yozuv[0]).toMatchObject({ amal: 'ekspertiza_izoh', harakat: 'javob', izoh_id: 1, versiya: 2, javob: 'Sarf qo‘shildi', revizya_id: 31 }));
  });
  it('belgilangan izohlar bitta murojaat bilan, faqat tasdiqdan keyin yuboriladi', async () => {
    d = { ...d, ekspertiza: eks({ holat: 'izoh', izoh_soni: 3, ochiq_soni: 2 }), izohlar: [izoh(1), izoh(2), izoh(3, { holat: 'javob', javob: 'Bor' })] };
    let ruxsat = false; sinovUlagichOrnat({ tasdiq: () => ruxsat });
    och(); fireEvent.click(await screen.findByLabelText('1-izohni belgilash')); fireEvent.click(screen.getByLabelText('2-izohni belgilash'));
    expect(screen.queryByLabelText('3-izohni belgilash')).toBeNull();
    const b = screen.getByTestId('ekspertiza-berish'); fireEvent.change(within(b).getByLabelText('2 ta izohni kimga berish'), { target: { value: '21' } });
    fireEvent.click(within(b).getByRole('button', { name: 'Yuborish' })); await new Promise((r) => setTimeout(r, 20)); expect(yozuv).toHaveLength(0);
    ruxsat = true; fireEvent.click(within(b).getByRole('button', { name: 'Yuborish' }));
    await waitFor(() => expect(yozuv[0]).toMatchObject({ amal: 'ekspertiza_izoh', harakat: 'berish', izoh_idlar: [1, 2], aloqa_id: 21 }));
  });
  it('javobsiz izoh bilan qayta topshirish ogohlantiradi; rad etilsa hech narsa yozilmaydi', async () => {
    d = { ...d, ekspertiza: eks({ holat: 'izoh', izoh_soni: 1, ochiq_soni: 1 }), izohlar: [izoh(1)] };
    const tasdiq = vi.fn((_: string) => false); sinovUlagichOrnat({ tasdiq });
    och(); const t = await screen.findByRole('button', { name: 'Qayta topshirildi' });
    fireEvent.click(t); await waitFor(() => expect(tasdiq).toHaveBeenCalledWith('1 ta izohga javob yozilmagan. Shunday topshirilsinmi?')); expect(yozuv).toHaveLength(0);
    tasdiq.mockReturnValue(true); fireEvent.click(t);
    await waitFor(() => expect(yozuv[0]).toMatchObject({ harakat: 'topshirildi', ochiq_bilan: true }));
  });
  it('xulosa: fayl yuklanmasa yozilmaydi; yuklansa hujjat va reestr belgisi bilan ketadi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Xulosa keldi' }));
    const x = screen.getByTestId('ekspertiza-xulosa'); const saqla = within(x).getByRole('button', { name: 'Xulosani yozish' }) as HTMLButtonElement;
    expect(saqla.disabled).toBe(true); fireEvent.change(within(x).getByLabelText('Xulosa raqami'), { target: { value: 'X-9' } });
    faylYukla.mockResolvedValueOnce('xato' as never); fireEvent.click(saqla); await waitFor(() => expect(faylYukla).toHaveBeenCalledTimes(1)); await waitFor(() => expect(saqla.disabled).toBe(false)); expect(yozuv).toHaveLength(0);
    fireEvent.click(saqla); await waitFor(() => expect(yozuv[0]).toMatchObject({ harakat: 'xulosa', natija: 'ijobiy', raqam: 'X-9', document_id: 77, reestrga: true }));
  });
  it('xato yozilgan xulosa tuzatiladi; tashkilot QURAI da bo‘lsa natijasi tanlanmaydi', async () => {
    d.ekspertiza = eks({ holat: 'ijobiy', xulosa_raqam: 'X-9', xulosa_sana: '2026-12-25', muddat: null, kechikkan: false });
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Tuzatish' }));
    let x = screen.getByTestId('ekspertiza-xulosa'); fireEvent.change(within(x).getByLabelText('Xulosa'), { target: { value: 'salbiy' } });
    yozJavob = { ok: true, id: 7, versiya: 5, takror: 0, reestr: 'TUZATING' }; faylYukla.mockResolvedValueOnce(null);
    fireEvent.click(within(x).getByRole('button', { name: 'Xulosani yozish' }));
    await waitFor(() => expect(yozuv[0]).toMatchObject({ harakat: 'xulosa', natija: 'salbiy', raqam: 'X-9', sana: '2026-12-25', document_id: null, reestrga: false }));
    cleanup(); d.ekspertiza = eks({ holat: 'ijobiy', tashkilot_kompaniya_id: 9, zanjir_id: 3 });
    och(); x = await screen.findByTestId('ekspertiza-xulosa'); expect(within(x).queryByLabelText('Xulosa')).toBeNull();
  });
  it('yurayotgan muddat tahrirda uzaytiriladi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Tahrirlash' }));
    const f = screen.getByTestId('ekspertiza-forma'); fireEvent.change(within(f).getByLabelText('Ko‘rib chiqish muddati'), { target: { value: '2027-02-01' } });
    fireEvent.click(within(f).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yozuv[0]).toMatchObject({ amal: 'ekspertiza_saqla', ekspertiza_id: 7, versiya: 4, joriy_muddat: '2027-02-01', tashkilot: 'Sinov ekspertizasi' }));
  });
  it('eskirgan sahifadan yozilsa — qayta o‘qiladi', async () => {
    d.ekspertiza = eks({ holat: 'tayyorlanmoqda', raund: 0 }); yozJavob = { ok: false, code: 'ESKIRGAN', error: 'Ma’lumot yangilangan. Sahifani yangilang' };
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Topshirildi' }));
    d = { ...d, ekspertiza: eks({ versiya: 9 }) };
    await screen.findByRole('button', { name: 'Izohlar keldi' });
  });
  it('chop shakli: hamma izoh, javobsizi chiziq bilan', async () => {
    d = { ...d, ekspertiza: eks({ holat: 'izoh', izoh_soni: 2, ochiq_soni: 1 }), izohlar: [izoh(1), izoh(2, { holat: 'javob', javob: 'Tuzatildi', revizya: { id: 31, varaq: 'KJ-1', revizya: 1, holat: 'ruxsat' } })] };
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Izohlarga javoblar' }));
    const o = await screen.findByTestId('ekspertiza-javoblar'); const q = within(o).getAllByRole('row').slice(-2).map((r) => r.textContent);
    expect(q[0]).toMatch(/Izoh 1_+/); expect(q[1]).toContain('TuzatildiKJ-1, изм. 1');
    expect(o.textContent).toContain('ОТВЕТЫ на замечания экспертизы');
  });
});
