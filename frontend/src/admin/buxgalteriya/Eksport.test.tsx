import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Deps } from '../../lib/buxgalteriya/tashqi/yigish';

const m = vi.hoisted(() => ({ token: vi.fn(), yuklab: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: m.token }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: m.yuklab }));
import { Eksport } from './Eksport';

const KOMP = { id: 1, nom: 'Q', kod: 'q', toliq_nom: 'OOO Q', inn: '123456789', manzil: null, rahbar: null, telefon: null, bank: 'Bank', hisob_raqam: '20208000100200300400', mfo: '00401', mavqe: null, versiya: 1 };
const KON = { id: 10, kompaniya_id: 1, inn: '987654321', nom: 'Mamur', rahbar: null, manzil: null, mfo: '00014', hisob_raqam: '20208000999888777666', qqs_tolovchi: true, mavqe: null, versiya: 1, yaratildi: '2026-01-01' };
const TOL = (o = {}) => ({ id: 1, sana: '2026-12-10', summa: 1000, tur: 'oddiy', hujjat_raqam: '17', izoh: 'Oplata', manba: null, shartnoma_id: 5, shartnoma_raqam: 'S5', asosiy: false, kontragent_id: 10, kontragent: 'Mamur', obyekt_id: null, yonalish: 'chiqim', provodkada: true, ...o });
const PROV = { id: 1, sana: '2026-12-02', dt: '2010', kt: '6010', summa: 100, kontragent_id: 10, kontragent: 'Mamur', shartnoma_id: 5, shartnoma_raqam: 'S5', obyekt_id: 3, manba_tur: 'ombor_kirim', manba_id: 77, hujjat: 'K-77', qism: 'asosiy', tur: 'avto', storno_id: null, izoh: null };
const OSV = { ok: true as const, dan: 'a', gacha: 'b', qatorlar: [{ kod: '2010', nom_uz: null, nom_ru: null, tur: null, ochilish: 0, dt: 100, kt: 0, yopilish: 100 }], jami_dt: 100, jami_kt: 0, jami_ochilish: 0 };
function deps(o: { tolovlar?: unknown[]; jurnal?: unknown[]; kompaniya?: unknown; osv?: unknown; nds?: unknown } = {}): Deps {
  const j = o.jurnal ?? [PROV]; const t = o.tolovlar ?? [TOL()];
  return {
    jurnalOl: async () => ({ ok: true, natija: { ok: true, jami: j.length, limit: 2000, qatorlar: j as never } }),
    tolovOl: async () => ({ ok: true, natija: { ok: true, limit: 2000, tolovlar: t as never, shartnomalar: [] } }),
    ndsOl: async () => ({ ok: true, natija: (o.nds ?? { ok: true, dan: 'a', gacha: 'b', sotuv: [], xarid: [] }) as never }),
    osvOl: async () => ({ ok: true, natija: (o.osv ?? OSV) as never }),
    profilOl: async () => (o.kompaniya ?? KOMP) as never,
    kontragentOl: async () => ({ ok: true, qatorlar: [KON] as never }),
  };
}
const DAVR = { dan: '2026-12-01', gacha: '2026-12-22' };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Eksport paneli', () => {
  it('ko‘rik: son, jami va sverka qatori (farq 0); Excel token orqali yuklanadi', async () => {
    m.token.mockResolvedValue({ ok: true, xabar: 'ok' });
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps()} />);
    await waitFor(() => expect(screen.getByText('Tayyor to‘lovlar')).toBeTruthy());
    expect(screen.getByText(/To‘lovlar reestri jami/).textContent).toMatch(/farq\s*0,00/);
    fireEvent.click(screen.getByRole('button', { name: /Excel \(chop etish\)/ }));
    await waitFor(() => expect(m.token).toHaveBeenCalledTimes(1));
    expect(m.token.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'BUX_EKSPORT_BANK' });
  });
  it('matn fayli: token tarifi yo‘q — o‘chiq va sababi ko‘rinadi; tarif berilsa yoqiladi', async () => {
    const { unmount } = render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps()} />);
    await waitFor(() => expect(screen.getByText('Tayyor to‘lovlar')).toBeTruthy());
    expect((screen.getByRole('button', { name: /Bank fayli/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/token tarifi hali belgilanmagan/)).toBeTruthy();
    unmount();
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps()} matnToken="qator" />);
    await waitFor(() => expect(screen.getByText('Tayyor to‘lovlar')).toBeTruthy());
    expect((screen.getByRole('button', { name: /Bank fayli/ }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('rekvizit yetishmasa to‘lov ro‘yxatda sabab bilan, eksportdan chiqarilgan', async () => {
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps({ kompaniya: { ...KOMP, mfo: null } })} />);
    await waitFor(() => expect(screen.getByText(/rekvizitni to‘ldiring/)).toBeTruthy());
    expect(screen.getByText(/To‘lovchi \(kompaniya\): MFO yo‘q/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Excel \(chop etish\)/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('bo‘sh davr: aniq xabar, yuklash tugmalari yo‘q', async () => {
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps({ tolovlar: [], jurnal: [], osv: { ...OSV, qatorlar: [] } })} />);
    await waitFor(() => expect(screen.getByText('Bu davrda eksport qilinadigan ma‘lumot yo‘q.')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Excel/ })).toBeNull();
  });
  it('1C: sonlar ko‘rinadi, sverka; XML tarif yo‘qligidan o‘chiq', async () => {
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps()} />);
    await waitFor(() => expect(screen.getByText('Tayyor to‘lovlar')).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: /1C:/ }));
    await waitFor(() => expect(screen.getByText('Provodkalar')).toBeTruthy());
    expect(screen.getByText(/Oborot-saldo Debet jami/).textContent).toMatch(/farq\s*0,00/);
    expect((screen.getByRole('button', { name: 'XML' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Excel' }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('soliq: «topshirilmaydi» ogohlantirishi va farq ko‘rsatiladi', async () => {
    const nds = { ok: true, dan: 'a', gacha: 'b', sotuv: [{ sana: '2026-12-03', hujjat: 'F3', manba_tur: 'forma3', manba_id: 1, kontragent: 'X', inn: '1', shartnoma_raqam: null, asos: 100, nds: 12, jami: 112 }], xarid: [] };
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={deps({ nds })} />);
    await waitFor(() => expect(screen.getByText('Tayyor to‘lovlar')).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: /Soliq:/ }));
    await waitFor(() => expect(screen.getAllByText(/soliq organiga topshirilmaydi/).length).toBeGreaterThan(0));
    expect(screen.getByText(/Reestr va jurnal farqi/).textContent).toMatch(/farq\s*212,00/);
  });
  it('{ ok: true } xolos javob: sahifa yiqilmaydi, xato ko‘rsatiladi', async () => {
    const bosh = (async () => ({ ok: true, natija: undefined })) as never;
    render(<Eksport kid={1} davr={DAVR} versiya={0} deps={{ ...deps(), jurnalOl: bosh }} />);
    await waitFor(() => expect(screen.getByText(/Server javobi noto‘g‘ri/)).toBeTruthy());
  });
  it('ruxsat yo‘q rol: ma‘lumot so‘ralmaydi', async () => {
    const d = deps(); const spy = vi.spyOn(d, 'jurnalOl');
    render(<Eksport kid={1} davr={DAVR} versiya={0} perm={['project.read']} deps={d} />);
    expect(screen.getByText(/ko‘rish ruxsati kerak/)).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
  });
});
