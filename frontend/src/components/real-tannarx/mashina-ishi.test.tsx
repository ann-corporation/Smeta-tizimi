import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mashinaXarajatYoz, mashinaTannarxOl } from '../../api/t2-mashina-tannarx';
import { mashinaTekshir, mashinaXulosa, mashinaYigma, type MashinaHujjat, type MashinaXom } from '../../lib/real-tannarx/mashina';
import { MashinaKompaniyaTanasi, MashinaObyektTanasi } from './MashinaIshi';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const h = (x: Partial<MashinaHujjat>): MashinaHujjat => ({ tur: 'ijara', id: 1, oy: '2026-11-01', sana: '2026-11-30', nom: 'Ekskavator', raqam: '85A111AA', egasi: 'Sinov Texnika', oz: false, soat: 10, miqdor: 10, birlik: 'soat', narx: 200000, summa: 2000000,
  holat: 'yozilmagan', akt_holat: 'qabul', xarajat_id: null, yetishmaydi: [], shubha: [], ...x });
const xom = (x: Partial<MashinaXom> = {}): MashinaXom => ({ yozish: true, smeta_mash: 9000000, f2_mash: null, qolda: [], hujjatlar: [h({})],
  obyektlar: [{ obyekt_id: 7, nom: 'Obyekt A', loyiha_id: null, yozilgan: { soni: 1, summa: 500000 }, yozilmagan: { soni: 1, summa: 2000000, shubhali_soni: 0 }, tasdiqlanmagan_soni: 1, aktsiz_soni: 0, aktsiz_soat: null, narxsiz_soni: 1, qolda: { soni: 0, summa: null } }], ...x });
const matn = (id: string) => screen.getByTestId(id).textContent!.replace(/\s/g, ' ');
const javob = (...js: unknown[]) => { const f = vi.fn(async () => Response.json(js.length > 1 ? js.shift() : js[0])); vi.stubGlobal('fetch', f); return f; };
const tana = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse(String((f.mock.calls[i] as unknown as [string, RequestInit])[1].body));

describe('mashina ishi: hisob va gaplar', () => {
  it('noma’lum summa nolga aylanmaydi; yozilmagani va izohlar aytiladi', () => {
    const o = xom().obyektlar[0], y = mashinaYigma([o, { ...o, yozilgan: { soni: 0, summa: null }, yozilmagan: { soni: 0, summa: null, shubhali_soni: 0 } }]);
    expect(y).toMatchObject({ yozilgan: 500000, yozilmagan: 2000000, qolda: null, narxsiz: 2 });
    const g = mashinaXulosa(y); expect(g.bosh.replace(/\s/g, ' ')).toContain('2 000 000'); expect(g.izohlar.join(' ')).toMatch(/2 ta ijara akti.*2 ta hujjatning summasi/);
    expect(mashinaXulosa(mashinaYigma([])).bosh).toContain('hujjat yo‘q');
  });
  it('shakl buzilsa null, bo‘sh ro‘yxat emas', () => {
    expect(mashinaTekshir({ ok: true })).toBeNull(); expect(mashinaTekshir({ ok: true, ...xom(), hujjatlar: [{ id: 1 }] })).toBeNull(); expect(mashinaTekshir({ ok: true, ...xom() })).not.toBeNull();
  });
});

describe('mashina ishi: ekran', () => {
  it('kompaniya: yozilgan va yozilmagan alohida, obyekt ochiladi', () => {
    const f = vi.fn(); render(<MashinaKompaniyaTanasi d={xom()} manba={null} onTanla={f} />); expect(matn('mashina-daraxt')).toMatch(/500 000.*yozilmagan.*2 000 000/); fireEvent.click(screen.getByRole('button', { name: /Obyekt A/ })); expect(f).toHaveBeenCalledWith(7);
  });
  it('shubhasiz hujjat bir bosishda yoziladi', async () => {
    const f = javob({ ok: true, xarajat_id: 5 }), y = vi.fn(); render(<MashinaObyektTanasi d={xom()} kid={3} onYozildi={y} />); fireEvent.click(screen.getByRole('button', { name: 'Xarajatga yozish' }));
    await waitFor(() => expect(y).toHaveBeenCalled()); expect(tana(f)).toMatchObject({ amal: 'mashina_xarajat_v1', kompaniya_id: 3, data: { tur: 'ijara', id: 1, tasdiq: [] } });
  });
  it('shubhali hujjat: avval sabab, so‘ng aynan ko‘rilgan kodlar bilan; serverda yangi sabab chiqsa yana so‘raydi', async () => {
    const f = javob({ ok: false, code: 'SHUBHA', error: 'x', shubha: ['REYS_HAM_BOR', 'YOQILGI_KIRIM'] }, { ok: true }), y = vi.fn();
    render(<MashinaObyektTanasi d={xom({ hujjatlar: [h({ shubha: ['REYS_HAM_BOR'] })] })} kid={3} onYozildi={y} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xarajatga yozish' })); expect(f).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Tekshirdim, baribir yozish' }));
    await waitFor(() => expect(matn('shubha')).toContain('yoqilg‘i kirimi')); expect(y).not.toHaveBeenCalled(); expect(tana(f).data.tasdiq).toEqual(['REYS_HAM_BOR']);
    fireEvent.click(screen.getByRole('button', { name: 'Tekshirdim, baribir yozish' })); await waitFor(() => expect(y).toHaveBeenCalled()); expect(tana(f, 1).data.tasdiq).toEqual(['REYS_HAM_BOR', 'YOQILGI_KIRIM']);
  });
  it('yozish huquqi yo‘q odamda tugma yo‘q; noma’lum summa so‘z bilan', () => {
    render(<MashinaObyektTanasi d={xom({ yozish: false, hujjatlar: [h({}), h({ id: 2, holat: 'narxsiz', summa: null, narx: null }), h({ id: 3, tur: 'ijara_kun', holat: 'aktsiz', summa: null }), h({ id: 4, holat: 'yozilgan', xarajat_id: 9 })] })} kid={3} onYozildi={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull(); expect(matn('mashina-narxsiz')).toContain('noma’lum'); expect(matn('mashina-aktsiz')).toContain('akti yo‘q'); expect(within(screen.getByTestId('mashina-yozilgan')).getByText('2 000 000')).toBeTruthy();
    expect(matn('mashina-smeta')).toMatch(/9 000 000.*noma’lum/);
  });
});

describe('mashina ishi: server javobi', () => {
  it('server hali yoqilmagan bo‘lsa aniq kod; shakl buzilsa xato', async () => {
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }); await expect(mashinaTannarxOl(1, null)).rejects.toMatchObject({ code: 'FUNKSIYA_YOQ' });
    javob({ ok: true, natija: { ok: true } }); await expect(mashinaTannarxOl(1, 7)).rejects.toMatchObject({ code: 'SHAKL' });
  });
  it('javob kelmasa «yozildi» demaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('uzildi'); })); const r = await mashinaXarajatYoz(1, { tur: 'reys', id: 2 }, []); expect(r.ok).toBe(false);
  });
});
