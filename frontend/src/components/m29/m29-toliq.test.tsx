import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { M29Kirish } from '../../lib/m29';

const M = vi.hoisted(() => ({ kirish: vi.fn(), izi: vi.fn(), token: vi.fn(), yukla: vi.fn(), uid: { id: null as number | null } }));
vi.mock('../../lib/oylik-hujjat/m29', () => ({ m29KirishOl: M.kirish }));
vi.mock('../../api/t2-m29', async (orig) => ({ ...(await orig<typeof import('../../api/t2-m29')>()), m29IziOl: M.izi }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: M.token }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: M.yukla }));
vi.mock('../../umumiy/ui/SummaJuft', () => ({ SummaJuft: (p: { ustamasiz?: number | null }) => <span>{`summa ${p.ustamasiz}`}</span> }));
vi.mock('../../umumiy/ui/TokenNarx', () => ({ TokenNarx: () => null }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ foydalanuvchi: M.uid.id == null ? null : { id: M.uid.id } }) }));

import { m29Hisobla } from '../../lib/m29';
import { M29Korinish } from './M29Korinish';
import { M29Kompaniya } from './M29Kompaniya';
import { ogirNavbatTozala, ogirYozildi } from '../../lib/og-ir-rpc-navbat';

const kirish = (chiqim: number | null, sabab = true): M29Kirish => ({
  smeta: [{ id: 1, ota_id: null, tur: 'bl', kod: 'E1', nom: 'Poydevor', birlik: 'м3', hajm: 10, narx: null, kat: null }, { id: 2, ota_id: 1, tur: 'mat', kod: null, nom: 'Цемент', birlik: 'т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ' }],
  f2: [{ qator_id: 1, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 7 }],
  sklad: [{ operatsiya: 'prixod', sana: '2026-08-01', nomi: 'Цемент', birligi: 'т', obyomi: 40 }, ...(chiqim == null ? [] : [{ operatsiya: 'rasxod', sana: '2026-09-10', nomi: 'Цемент', birligi: 'т', obyomi: chiqim }])],
  sabablar: sabab ? [{ manba: 'pto', davr: '2026-09', sana: '2026-09-28', nomi: 'Цемент', birligi: 'т', sabab: 'Qayta quyildi' }] : [], kochirish: [],
});
beforeEach(() => { for (const f of [M.kirish, M.izi, M.token, M.yukla]) f.mockReset(); M.uid.id = null; ogirNavbatTozala(); });
afterEach(cleanup);

describe('M29Korinish — sabab, balans, ishlar', () => {
  it('jadvalda og‘ish sababi (kim, qachon); balans oynasida boshi/chiqim/oxiri', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(13), '2026-09')} obyektId={7} />);
    expect(screen.getByText('Qayta quyildi').textContent).toMatch(/PTO · 28\.09\.2026/);
    fireEvent.click(screen.getByRole('tab', { name: 'Ombor balansi' }));
    const q = within(screen.getByTestId('m29-balans')).getAllByRole('row')[1];
    expect(q.textContent?.replace(/\s/g, '')).toMatch(/Цементт400013027/); // boshi 40, kirim 0, keldi 0, chiqim 13, berildi 0, oxiri 27
  });
  it('norma qisman noma’lum: «10 + noma’lum», ortiqcha deyilmaydi', () => {
    const k = kirish(13, false);
    k.smeta = [...k.smeta, { id: 3, ota_id: null, tur: 'bl', kod: 'E2', nom: 'Devor', birlik: 'м3', hajm: 10, narx: null, kat: null }, { id: 4, ota_id: 3, tur: 'mat', kod: null, nom: 'Цемент', birlik: 'т', hajm: null, narx: 100, norma: null, kat: 'МАТ' }] as never;
    k.f2 = [...k.f2, { qator_id: 3, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 7 }] as never;
    render(<M29Korinish natija={m29Hisobla(k, '2026-09')} obyektId={7} />);
    expect(document.body.textContent).toMatch(/10 \+ noma’lum/); expect(document.body.textContent).toMatch(/normadan oshgan0.*norma noma’lum1/);
    expect(document.body.textContent).not.toMatch(/Ortiqcha sarf \(normadan ko‘p\)summa 0/); // yagona material noma'lum: 0 emas
    expect(screen.queryByText('sabab yozilmagan')).toBeNull();
  });
  it('markaziy ombordan to‘g‘ridan chiqim: jadvalda miqdor va yozuvlar soni, balansdan tashqari jadval, haqiqiy sarf o‘zgarmaydi', () => {
    const k: M29Kirish = { ...kirish(9), togridan: [{ davr: '2026-09', nomi: 'Цемент', birligi: 'т', berildi: 6, qaytdi: 0, soni: 2 }, { davr: '2026-08', nomi: 'КРАСКА', birligi: 'кг', berildi: 4, qaytdi: 1, soni: 1 }] };
    k.sklad = k.sklad.map((s) => ({ ...s, m29_hujjat_id: null }));
    render(<M29Korinish natija={m29Hisobla(k, '2026-09')} obyektId={7} />);
    expect(screen.getByTestId('m29-togridan').textContent).toMatch(/to‘g‘ridan: 6 т \(2 ta yozuv\), shu oyda 6 т/);
    expect(screen.getAllByText('shundan M-29 siz: 9 (1 ta yozuv)')).toHaveLength(2); // oy va boshidan beri
    expect(screen.getByText('to‘g‘ridan berilgan — sarfi noma’lum')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Ombor balansi' }));
    expect(within(screen.getByTestId('m29-balans')).getAllByRole('row')[1].textContent?.replace(/\s/g, '')).toMatch(/Цементт40009031/); // 40 − 9 = 31: 6 kirmagan
    const q = within(screen.getByTestId('m29-togridan-jadval')).getAllByRole('row').slice(1).map((r) => r.textContent?.replace(/\s/g, ''));
    expect(q[0]).toMatch(/Цементт662/); expect(q[1]).toMatch(/КРАСКАsmetadayo‘qкг031/); // avgustda 4 − 1 = 3, sentabrda 0
    fireEvent.click(screen.getByRole('tab', { name: 'Smetada yo‘q (1)' })); expect(screen.getByTestId('m29-togridan').textContent).toMatch(/3 кг/);
  });
  it('to‘g‘ridan chiqimlar o‘qilmagan — ochiq aytiladi', () => {
    render(<M29Korinish natija={m29Hisobla({ ...kirish(9), togridan: null }, '2026-09')} obyektId={7} />); expect(screen.getByTestId('m29-togridan-oqilmadi')).toBeTruthy();
  });
  it('sababsiz ortiqcha — belgisi bor', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(13, false), '2026-09')} obyektId={7} />);
    expect(screen.getByText('sabab yozilmagan')).toBeTruthy();
  });
  it('faqat kirim — sklad bo‘sh holati: tejash ko‘rsatilmaydi', () => {
    render(<M29Korinish natija={m29Hisobla(kirish(null), '2026-09')} obyektId={7} />);
    expect(screen.getByTestId('m29-sklad-bosh')).toBeTruthy(); expect(screen.queryByText('Tejash (normadan kam)')).toBeNull();
  });
  it('ishlar oynasi izni faqat ochilganda o‘qiydi; taqsimlanmagan — «noma’lum»', async () => {
    M.izi.mockResolvedValue({ ok: true, natija: { jami: {}, chiqimlar: [{ sklad_harakat_id: 1, sana: '2026-09-10', nomi: 'Цемент', birligi: 'т', miqdor: 13, manba: 'm29', m29_hujjat_id: 1,
      qatorlar: [{ qator_id: 2, kod: null, nom: 'Цемент', birlik: 'т', ish_qator_id: 1, ish_kod: 'E1', ish_nom: 'Poydevor', miqdor: null, usul: 'taqsimlanmagan' }] }] } });
    render(<M29Korinish natija={m29Hisobla(kirish(13), '2026-09')} obyektId={7} kompaniyaId={1} />);
    expect(M.izi).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Ishlar bo‘yicha' }));
    const oyna = await screen.findByTestId('m29-ishlar');
    expect(within(oyna).getByText('Poydevor')).toBeTruthy(); expect(within(oyna).getAllByText('noma’lum')).toHaveLength(2);
  });
});

describe('M29Kompaniya', () => {
  const obyektlar = [{ id: 7, nom: 'Obyekt A' }, { id: 8, nom: 'Obyekt B' }] as never;
  const y = (k: M29Kirish) => ({ kirish: k, ogoh: '', oylar: ['2026-09'], davrlar: [{ davr: '2026-09', spisaniya: 'pto_kutmoqda', bajarildi: false }] });
  it('ochilganda hech narsa o‘qilmaydi; tugma — obyektma-obyekt; bittasi yiqilsa qolgani hisoblanadi; obyektga o‘tish', async () => {
    let faol = 0, engKop = 0;
    M.kirish.mockImplementation(async (id: number) => { faol++; engKop = Math.max(engKop, faol); await new Promise((r) => setTimeout(r, 5)); faol--; if (id === 7) throw new Error('F2 o‘qilmadi'); return y(kirish(13, false)); });
    const ochildi = vi.fn();
    render(<M29Kompaniya kompaniyaId={1} kompaniyaNomi="Firma" obyektlar={obyektlar} boshOy="2026-09" onOch={ochildi} />);
    expect(M.kirish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Hamma obyektni hisoblash' }));
    await screen.findByText('1 / 2 obyekt hisoblandi');
    expect(M.kirish.mock.calls).toEqual([[7, { kompaniyaId: 1 }], [8, { kompaniyaId: 1 }]]); expect(engKop).toBe(1);
    expect(screen.getByText('F2 o‘qilmadi')).toBeTruthy();
    expect(screen.getByText('summa 300')).toBeTruthy(); // (13 − 10) × 100
    expect(screen.getByText('Spisaniya: PTO tekshiruvida')).toBeTruthy(); expect(screen.getByText('1 ta ortiqcha sarfda sabab yozilmagan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ochish' }));
    expect(ochildi).toHaveBeenCalledWith(8, '2026-09');
    // Oy almashsa qayta o'qilmaydi; ma'lumot yo'q oy — 0 emas.
    fireEvent.change(screen.getByLabelText('Oy', { selector: 'input' }), { target: { value: '2026-07' } });
    expect(await screen.findByText('bu oyda ma’lumot yo‘q')).toBeTruthy(); expect(M.kirish).toHaveBeenCalledTimes(2);
  });
  const ochish = (kompaniyaId = 1) => render(<M29Kompaniya kompaniyaId={kompaniyaId} kompaniyaNomi="Firma" obyektlar={obyektlar} boshOy="2026-09" onOch={() => {}} />);
  const hammasi = () => fireEvent.click(screen.getByRole('button', { name: 'Hamma obyektni hisoblash' }));
  it('kesh: sahifaga qaytganda qayta o‘qilmaydi; boshqa kompaniya va boshqa odamga berilmaydi', async () => {
    M.uid.id = 5; M.kirish.mockResolvedValue(y(kirish(13)));
    const a = ochish(); hammasi(); await screen.findByText(/2 \/ 2 obyekt hisoblandi/); expect(M.kirish).toHaveBeenCalledTimes(2); a.unmount();
    const b = ochish(); expect(await screen.findByText(/2 \/ 2 obyekt hisoblandi/)).toBeTruthy(); expect(screen.getByText(/ma’lumot vaqti/)).toBeTruthy(); expect(M.kirish).toHaveBeenCalledTimes(2); b.unmount();
    const c = ochish(2); expect(screen.getByText('0 / 2 obyekt hisoblandi')).toBeTruthy(); c.unmount();
    M.uid.id = 6; ochish(); expect(screen.getByText('0 / 2 obyekt hisoblandi')).toBeTruthy();
  });
  it('M-29 yozilgach faqat shu obyekt eskiradi; hujjat tokeni eskirtirmaydi; F-2 yozilsa — hammasi', async () => {
    M.uid.id = 5; M.kirish.mockResolvedValue(y(kirish(13)));
    ochish(); hammasi(); await screen.findByText(/2 \/ 2 obyekt hisoblandi/);
    act(() => ogirYozildi({ yol: 'sb-yoz', amal: 'token_sarfla_v1', obyektId: null })); expect(screen.getByText(/2 \/ 2 obyekt hisoblandi/)).toBeTruthy();
    act(() => ogirYozildi({ yol: 'sb-yoz', amal: 'm29_bajar_v2', obyektId: 7 }));
    expect(screen.getByText(/1 \/ 2 obyekt hisoblandi/)).toBeTruthy(); expect(screen.getByText('ma’lumot o‘zgardi — qayta hisoblang')).toBeTruthy(); expect(screen.getAllByText('summa 300')).toHaveLength(1); // eski son ko'rinmaydi
    M.kirish.mockResolvedValue(y(kirish(15))); hammasi(); await screen.findByText(/2 \/ 2 obyekt hisoblandi/);
    expect(M.kirish).toHaveBeenCalledTimes(3); expect(M.kirish.mock.calls[2][0]).toBe(7); expect(screen.getByText('summa 500')).toBeTruthy(); // (15 − 10) × 100
    act(() => ogirYozildi({ yol: 'f2-buyruq', amal: null, obyektId: null })); expect(screen.getByText('0 / 2 obyekt hisoblandi')).toBeTruthy();
  });
  it('«Yangilash» keshni chetlab o‘qiydi; bittasi yiqilsa — «o‘qilmadi», eski son va jami yo‘q, Excelda «не прочитан»', async () => {
    M.uid.id = 5; M.kirish.mockResolvedValue(y(kirish(13)));
    ochish(); hammasi(); await screen.findByText(/2 \/ 2 obyekt hisoblandi/);
    M.kirish.mockImplementation(async (id: number) => { if (id === 8) throw new Error('uzildi'); return y(kirish(12)); });
    fireEvent.click(screen.getByRole('button', { name: 'Yangilash' })); await screen.findByText('o‘qilmadi');
    expect(M.kirish).toHaveBeenCalledTimes(4); expect(screen.getByText('summa 200')).toBeTruthy(); expect(screen.queryByText('summa 300')).toBeNull();
    expect(screen.getByText('1 / 2 obyekt hisoblandi')).toBeTruthy(); expect(screen.getByTestId('m29-kompaniya-chala').textContent).toBe('1 ta obyekt o‘qilmadi — jamiga kirmagan');
    // xato keshlanmagan: keyingi urinish yana o'qiydi, birinchisi esa keshdan
    M.kirish.mockResolvedValue(y(kirish(13))); hammasi(); await screen.findByText(/2 \/ 2 obyekt hisoblandi/); expect(M.kirish).toHaveBeenCalledTimes(5);
  });
  it('Excel — mavjud «M-29» token kaliti bilan', async () => {
    M.kirish.mockResolvedValue(y(kirish(13))); M.token.mockImplementation(async (_p: unknown, f: () => void) => { f(); return { ok: true, xabar: '' }; });
    render(<M29Kompaniya kompaniyaId={1} kompaniyaNomi="Firma" obyektlar={obyektlar} boshOy="2026-09" onOch={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hamma obyektni hisoblash' }));
    await screen.findByText('2 / 2 obyekt hisoblandi');
    fireEvent.click(screen.getByRole('button', { name: 'Excel svod' }));
    await waitFor(() => expect(M.yukla).toHaveBeenCalled());
    expect(M.token.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'M-29' });
    // Tayyorlanayotganda ikkinchi bosish ikkinchi to'lov so'rovini ochmaydi; tugagach (xato bo'lsa ham) tugma yana ochiladi
    let tugat: (x: unknown) => void = () => {}; M.token.mockReset(); M.token.mockImplementation(() => new Promise((_, rad) => { tugat = rad; }));
    const b = screen.getByRole('button', { name: 'Excel svod' }) as HTMLButtonElement; await waitFor(() => expect(b.disabled).toBe(false));
    fireEvent.click(b); fireEvent.click(b); expect(M.token).toHaveBeenCalledTimes(1); expect(b.disabled).toBe(true); tugat(new Error('uzildi')); await waitFor(() => expect(b.disabled).toBe(false));
  });
});
