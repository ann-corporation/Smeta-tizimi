// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ImzoNazorati } from './ImzoNazorati';
import { Imzolarim } from './Imzolarim';

const T = (c: string) => c.repeat(22);
const kut = (o: Record<string, unknown>) => ({ tur: 'zanjir', id: 1, nom: 'Sinov xati', rol: 'pto', kompaniya: 'SINOV', ozimiz: true, kim: 'Sinov Pto', muddat: null, dan: '2027-01-01', kun: 12, ...o });
const nusxa = (c: string, x: string) => ({ token: T(c), xulosa: x, sabab: 's', hujjat: { turi: 'f2', raqam: '7', oy: '2027-01-01', chiqarilgan: '2027-01-05T05:00:00Z' }, ozgargan: x === 'ozgargan' ? ['narxlar', 'begona_kalit'] : [], kim: 'Sinov Pto' });
const javoblar = (m: Record<string, [unknown, number?]>) => {
  const f = vi.fn(async (url: string) => { const k = Object.keys(m).find((x) => String(url).includes(x)); if (!k) throw new Error('kutilmagan: ' + url); return Response.json(m[k][0], { status: m[k][1] ?? 200 }); });
  vi.stubGlobal('fetch', f); return f;
};
const korsat = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ImzoNazorati', () => {
  it('kimda va necha kun; odam bo\'yicha filtr; eskirgan nusxa QR sahifasiga olib boradi; keyingi sahifa', async () => {
    const f = javoblar({ 'dan=55': [{ ok: true, kutmoqda: null, nusxalar: [nusxa('b', 'bekor')], tekshirildi: 3, keyingi: null }],
      'amal=nazorat': [{ ok: true, kutmoqda: [kut({}), kut({ tur: 'taqdim', id: 9, nom: 'Sinov akti', ozimiz: false, kompaniya: 'SINOV ZAKAZCHIK', kim: null, kun: 3 })], kutmoqda_jami: 2, nusxalar: [nusxa('a', 'ozgargan')], tekshirildi: 30, keyingi: 55 }] });
    korsat(<ImzoNazorati kompaniyaId={1} />);
    const r = await screen.findByTestId('imzo-turganlar');
    expect(within(r).getByText('12 kundan beri')).toBeTruthy(); expect(within(r).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/admin/hujjat-aylanish?zanjir=1', '/admin/taqdimlar?id=9']);
    fireEvent.click(screen.getByRole('button', { name: /SINOV ZAKAZCHIK/ })); expect(within(r).queryByText('Sinov xati')).toBeNull();
    const n = screen.getByTestId('imzo-nusxalar'); expect(within(n).getByRole('link').getAttribute('href')).toBe('/t/' + T('a')); expect(n.textContent).toContain('Narx va summalar'); expect(n.textContent).not.toContain('begona_kalit');
    fireEvent.click(screen.getByRole('button', { name: 'Eskiroq nusxalarni tekshirish' })); await waitFor(() => expect(within(screen.getByTestId('imzo-nusxalar')).getAllByRole('link')).toHaveLength(2));
    expect(f.mock.calls.some(([u]) => String(u).includes('amal=qayta'))).toBe(false);
  });
  it('chala javob {ok:true} «hammasi joyida» emas; eski server va ruxsatsiz - sababi yoziladi', async () => {
    javoblar({ 'amal=nazorat': [{ ok: true }] }); korsat(<ImzoNazorati kompaniyaId={1} />); await screen.findByText('Server xatosi.'); expect(screen.queryByText(/hujjat yo‘q/)).toBeNull(); cleanup();
    javoblar({ 'amal=nazorat': [{ ok: false, code: 'SERVER_YANGILANMAGAN' }, 404] }); korsat(<ImzoNazorati kompaniyaId={1} />); await screen.findByText(/serverda hali yoqilmagan/); cleanup();
    javoblar({ 'amal=nazorat': [{ ok: false, code: 'RUXSAT_YOQ' }, 403] }); korsat(<ImzoNazorati kompaniyaId={1} />); await screen.findByText(/faqat shu kompaniya rahbariga/);
  });
  it('qayta chiqarish: faqat reja, bosib bo\'lmaydi, POST yo\'q', async () => {
    const f = javoblar({ 'amal=nazorat': [{ ok: true, kutmoqda: [], kutmoqda_jami: 0, nusxalar: [], tekshirildi: 0, keyingi: null }],
      'amal=qayta': [{ ok: true, dry_run: true, turlar: { f2: 2 }, qatorlar: [{ token: T('c'), turi: 'f2', nom: 'F2_2027-01', chiqarilgan: null, reja: 'aniq' }], keyingi: null }] });
    korsat(<ImzoNazorati kompaniyaId={1} />); fireEvent.click(await screen.findByRole('button', { name: /Qaysilari ekanini/ })); await screen.findByTestId('qayta-reja');
    expect((screen.getByRole('button', { name: 'Hammasini qayta chiqarish' }) as HTMLButtonElement).disabled).toBe(true); expect(f.mock.calls.every((c) => c.length < 2 || !(c as unknown[])[1])).toBe(true);
  });
});

describe('Imzolarim', () => {
  it('faqat imzo va tasdiq kartalari, bitta tugma, summa ko\'rinmaydi; imzolanganlar holati bilan', async () => {
    const k = (o: Record<string, unknown>) => ({ tur: 'tasdiq', manba_jadval: 't2_tomon_taqdim', manba_id: 4, obyekt_id: null, sarlavha: 'Sinov akti', kimdan: 'SINOV SUB', muddat: null, holat: 'yuborildi', amallar: ['ochish', 'qabul'], summa: 987654, yaratilgan: '', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [], ...o });
    javoblar({ '/api/kutilmoqda': [{ ok: true, qatorlar: [k({}), k({ tur: 'javob', manba_jadval: 't2_xat', sarlavha: 'Xatga javob' })], jami: 2, oqilmagan: 0 }],
      'amal=mening': [{ ok: true, imzolar: [{ id: 1, token: T('d'), fayl_nomi: 'sinov.xlsx', imzolovchi: 'x', rol: 'pto', usul: 'tizim', tomon: 'pudratchi', imzolovchi_kompaniya: 'SINOV', nomidan_kompaniya: null, kod: 'K', vaqt: '2027-01-01T00:00:00.000Z', holat: 'hujjat_ozgargan' }] }] });
    const { container } = korsat(<Imzolarim kompaniyaId={1} />);
    expect((await screen.findByRole('link', { name: /Qabul qilish/ })).getAttribute('href')).toBe('/admin/taqdimlar?id=4'); expect(screen.queryByText('Xatga javob')).toBeNull(); expect(container.textContent).not.toMatch(/987/);
    await screen.findByText('Hujjat o‘zgargan - imzo yaroqsiz'); expect(screen.getByRole('link', { name: /Hozirgi holati/ }).getAttribute('href')).toBe('/t/' + T('d'));
  });
});
