// @vitest-environment jsdom
/** Ta'sir kartasi (varaq belgisi), «Buyurtmachi tasdig'i kutilmoqda», almashtirilgan revizya, Esc, namuna belgisi. Server javoblari sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

const k = vi.hoisted(() => ({ kompaniya: { joriy: { id: 3, nom: 'Sinov', rol: 'pto' } }, tur: { profil: [] as string[], kutilmoqda: false } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => k.kompaniya }));
vi.mock('../../qobiq/tomon/TomonIshingiz', () => ({ useTomonTuri: () => k.tur }));
import ChizmaReestri from './ChizmaReestri';
import { AosrChizmaTanlash } from './AosrChizmaTanlash';
import { TasirKartasi } from './RevizyaTasir';

const rev = (id: number, revizya: number, holat: string, x: Partial<RevizyaKorinishi> = {}) =>
  ({ id, revizya, holat, ozgarish_izohi: null, taasir_izoh: null, document_id: id, fayl: `s-${id}.pdf`, ruxsat_vaqti: '2026-01-01T00:00:00Z', taqdim_id: null, taqdim_holat: 'qabul', qaror_izoh: null, qaror_vaqti: null, taklif_soni: 0, taklif_yangi: 0, ...x }) as RevizyaKorinishi;
const top = (revizyalar: RevizyaKorinishi[], x: Partial<ToplamKorinishi> = {}) =>
  ({ id: 9, bosqich: 'RD', marka: 'КЖ', varaq: '12', nom: null, obyekt_id: 5, obyekt_nom: 'Sinov obyekti', aloqa_id: 2, egasi: false, egasi_nom: 'Sinov loyiha', boglanish_soni: 0, revizyalar, ...x }) as ToplamKorinishi;
const kut = { toplam_id: 9, bosqich: 'RD', marka: 'КЖ', varaq: '12', nom: null, revizya: 2, sana: '2026-02-01T00:00:00Z', egasi_nom: 'Sinov loyiha', obyekt_id: 5, obyekt_nom: 'Sinov obyekti' };

/** bolim → javob; berilmagan bo'lim — server hali bilmaydi (FUNKSIYA_YOQ). */
let javoblar: Record<string, unknown>;
const sorovlar: URLSearchParams[] = [];
const yozuvlar: Array<Record<string, unknown>> = [];
beforeEach(() => {
  sorovlar.length = 0; yozuvlar.length = 0; javoblar = { taasir: { ok: true, boglanishlar: [] } };
  k.kompaniya = { joriy: { id: 3, nom: 'Sinov', rol: 'pto' } };
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    if (init?.method === 'POST') { yozuvlar.push(JSON.parse(String(init.body))); return Response.json({ ok: true }); }
    if (!u.startsWith('/api/loyihachi')) return Response.json({ ok: true, natija: [] });
    const q = new URL(u, 'https://x.test').searchParams; sorovlar.push(q);
    const j = javoblar[q.get('bolim')!];
    return j === undefined ? Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, { status: 404 }) : Response.json(typeof j === 'function' ? j(q) : j);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const BOLIM = [{ id: 1, nom: 'Poydevor (КЖ-12)' }, { id: 2, nom: 'Tom (КЖ-120)' }];
const ish = (x: object) => ({ qator_id: 7, kod: 'E6-1', nom: 'Sinov beton', birlik: 'm3', bolim: 'Poydevor (КЖ-12)', manba: 'belgi', fakt_hajm: 12.5, ...x });
const belgiJavobi = (qatorlar: object[], x: object = {}) => (q: URLSearchParams) => q.get('qadam') === 'ishlar'
  ? { ok: true, yopiq: false, oz_obyekt: true, fakt_ochiq: true, jami: qatorlar.length, bolimlar: [], qatorlar, ...x }
  : { ok: true, yopiq: false, oz_obyekt: true, fakt_ochiq: true, jami: null, bolimlar: BOLIM, qatorlar: [], ...x };
const karta = (t = top([]), koruvchi = false) => { render(<MemoryRouter><TasirKartasi kompaniyaId={3} toplam={t} r={rev(11, 1, 'ruxsat')} koruvchi={koruvchi} /></MemoryRouter>); fireEvent.click(screen.getByRole('button', { name: 'Bu reviziya nimaga ta’sir qiladi' })); };

describe('ta’sir kartasi: varaq belgisi bo‘yicha', () => {
  beforeEach(() => { javoblar.tasir_karta = { ok: true, revizya: 1, egasi: false, bolimlar: [], qatorlar: [], aosr: [] }; });
  it('faqat aniq mos bo‘lim yuboriladi; ishlar bo‘lim bo‘yicha, hajm va manba yorlig‘i bilan', async () => {
    javoblar.tasir_karta = { ok: true, revizya: 1, egasi: false, bolimlar: [], aosr: [], qatorlar: [{ qator_id: 7, kod: 'E6-1', nom: 'Sinov beton', birlik: 'm3', ishlatilgan: 0, obyekt_id: 5, kompaniya_nom: null, bolim: null, fakt_hajm: 12.5 }] };
    javoblar.tasir_belgi = belgiJavobi([ish({}), ish({ qator_id: 8, nom: 'Sinov suvoq', bolim: 'Pardoz', manba: 'xarita', fakt_hajm: 0 })]);
    karta();
    const b = await screen.findByTestId('belgi-ishlari');
    await within(b).findByText(/\(КЖ-12\): 2$/);
    expect(sorovlar.filter((q) => q.get('bolim') === 'tasir_belgi').map((q) => [q.get('belgi'), q.get('qadam'), q.get('bolim_idlar')])).toEqual([['КЖ-12', null, null], ['КЖ-12', 'ishlar', '1']]);
    expect(b.textContent).toContain('Bajarilgan: 12,5 m3');
    expect(b.textContent).toContain('Bo‘lim nomidagi belgi bo‘yicha'); expect(b.textContent).toContain('PTO shu varaqqa bog‘lagan bo‘lim');
    await waitFor(() => expect(within(b).getAllByText('qo‘lda ham bog‘langan')).toHaveLength(1));
    expect(screen.getByText('Varaq belgisi bo‘yicha ish').previousElementSibling?.textContent).toBe('2');
  });
  it('belgi topilmasa — 0 emas: nima va qayerda belgilash aytiladi, PTO shu yerda bog‘laydi', async () => {
    javoblar.tasir_belgi = belgiJavobi([]);
    karta();
    await screen.findByText(/Smetada «КЖ-12» belgisi topilmadi — ta’sir qilgan ishlar noma’lum/);
    fireEvent.change(screen.getByLabelText('Smeta bo‘limi'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'КЖ-12 ga bog‘lash' }));
    await waitFor(() => expect(yozuvlar[0]).toMatchObject({ amal: 'xarita', kompaniya_id: 3, obyekt_id: 5, varaq: 'КЖ-12', bolim_qator_id: 2, harakat: 'qosh', manba: 'qolda' }));
  });
  it('loyihachi: yopiq obyekt — soni «—»; fakt ruxsati yo‘q — hajm 0 deb ko‘rsatilmaydi', async () => {
    javoblar.bolimlar = { ok: true, yopiq: true, tanlangan: [], bolimlar: [] };
    javoblar.tasir_belgi = { ok: true, yopiq: true, oz_obyekt: false, fakt_ochiq: false, jami: null, bolimlar: [], qatorlar: [] };
    karta(top([], { egasi: true }));
    await screen.findByText(/Ishlar soni noma’lum: pudratchi/);
    await waitFor(() => expect(screen.getByText('Varaq belgisi bo‘yicha ish').previousElementSibling?.textContent).toBe('—'));
    cleanup();
    javoblar.tasir_belgi = belgiJavobi([ish({ fakt_hajm: null })], { oz_obyekt: false, fakt_ochiq: false });
    karta(top([], { egasi: true }));
    const b = await screen.findByTestId('belgi-ishlari');
    await within(b).findByText(/«fakt» ruxsatini bermagan/);
    expect(b.textContent).not.toMatch(/Bajarilgan: |Fakt yo‘q/);
    expect(within(b).queryAllByRole('link')).toHaveLength(0);
  });
  it('varaq raqami oraliq — so‘rov ketmaydi, sababi aytiladi', async () => {
    javoblar.tasir_belgi = belgiJavobi([]);
    karta(top([], { varaq: '1-5' }));
    await screen.findByText(/«КЖ-1-5» bitta aniq varaq belgisi emas/);
    expect(sorovlar.some((q) => q.get('bolim') === 'tasir_belgi')).toBe(false);
  });
  it('server yangilanmagan — halol matn, xato emas', async () => {
    karta();
    await screen.findByText(/server yangilanishini kutyapti/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

const reestr = () => render(<MemoryRouter><ChizmaReestri /></MemoryRouter>);
describe('pudratchi reyestri', () => {
  it('kutilayotgan revizya: nom, raqam, sana — fayl havolasi va qaror tugmasi yo‘q; amaldagisi ishlayveradi', async () => {
    javoblar.royxat = { ok: true, toplamlar: [top([rev(11, 1, 'ruxsat')])] };
    javoblar.kutilmoqda = { ok: true, kutilmoqda: [kut] };
    reestr();
    const b = await screen.findByTestId('kutilgan-revizyalar');
    expect(b.textContent).toContain('КЖ-12 rev. 2'); expect(b.textContent).toContain('Buyurtmachi tasdig‘i kutilmoqda');
    expect(within(b).queryAllByRole('link')).toHaveLength(0); expect(within(b).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(/Joriy: rev\. 1/)).toBeTruthy();
  });
  it('server yangilanmagan — bo‘lim jim yo‘q, xato ham yo‘q', async () => {
    javoblar.royxat = { ok: true, toplamlar: [top([rev(11, 1, 'ruxsat')])] };
    reestr();
    await screen.findByText(/КЖ-12/);
    await waitFor(() => expect(sorovlar.some((q) => q.get('bolim') === 'kutilmoqda')).toBe(true));
    expect(screen.queryByTestId('kutilgan-revizyalar')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
  });
  it('{ok:true} — «kutilayotgan yo‘q» emas, xato', async () => {
    javoblar.royxat = { ok: true, toplamlar: [] }; javoblar.kutilmoqda = { ok: true };
    reestr();
    expect((await screen.findByRole('alert')).textContent).toContain('Server javobi noto‘g‘ri');
  });
  it.each([['pudratchi', 'pto', false], ['loyihachi', 'loyihachi', true]])('%s: yangi revizya chiqqach eskisi «Almashtirilgan», Esc ochiq varaqni yopadi', async (_n, rol, egasi) => {
    k.kompaniya = { joriy: { id: 3, nom: 'Sinov', rol } };
    javoblar.royxat = { ok: true, toplamlar: [top([rev(10, 0, 'ruxsat'), rev(11, 1, 'ruxsat')], { egasi })] };
    reestr();
    fireEvent.click(await screen.findByText('Ochish'));
    expect(screen.getAllByText(/Almashtirilgan: amaldagisi rev\. 1/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Revizyalarni solishtirish' })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/Almashtirilgan: amaldagisi/)).toBeNull());
  });
  it('tayyor hujjatlar «namuna» belgisi bilan, Esc yopadi (varaq ochiq qoladi)', async () => {
    javoblar.royxat = { ok: true, toplamlar: [top([rev(11, 1, 'ruxsat')])] };
    reestr();
    fireEvent.click(await screen.findByText('Ochish'));
    fireEvent.click(screen.getByRole('button', { name: 'Revizyalar reyestri' }));
    expect(screen.getByTestId('chizma-reestr-shakli').textContent).toContain('НАМУНА (образец): форма не утверждена');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByTestId('chizma-reestr-shakli')).toBeNull();
    expect(screen.getByText('Yopish')).toBeTruthy();
  });
});

describe('АОСР chizma tanlash', () => {
  it('kutilayotgan revizya ko‘rinadi, lekin tanlab bo‘lmaydi; ruxsat so‘ralgan revizya joriy emas', async () => {
    javoblar.royxat = { ok: true, toplamlar: [top([rev(11, 1, 'ruxsat')]), top([rev(31, 0, 'ruxsat', { ruxsat_kerak: true, taqdim_holat: 'yuborilgan' })], { id: 10, varaq: '30' })] };
    javoblar.kutilmoqda = { ok: true, kutilmoqda: [kut] };
    render(<AosrChizmaTanlash kompaniyaId={3} obyektId={5} aosrId={1} onToldir={() => {}} />);
    const o = await screen.findByRole('option', { name: /КЖ-12 rev\. 2 — Buyurtmachi tasdig‘i kutilmoqda/ }) as HTMLOptionElement;
    expect(o.disabled).toBe(true);
    expect(screen.getByRole('option', { name: 'КЖ-12 (RD)' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /КЖ-30/ })).toBeNull();
  });
});
