// @vitest-environment jsdom
/** Tashuvchi shikoyatlari (25.12): jim xatolar, tashuvchi uyi, mashina tanlab tayinlash, yuk turi bir marta, xarita surgichi va o'ng tugma bandlari. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { raqamXato } from '../../lib/yuk-tashish/yuk-topish';
import { qatorXato, qoidaXato } from './YukTariflari';
import { tashuvchiHolati, TashuvchiBosh } from './TashuvchiBosh';
import { ReysQator } from './Dispetcher';
import { Mashinalarim } from './HaydovchiRoyxat';
import XaritaTugmalar from '../../components/yuk/XaritaTugmalar';
import { xaritaBandlari } from '../../components/yuk/xarita-menyu';
import HaydovchiSahifa from './HaydovchiSahifa';

vi.mock('../../components/yuk/TileMap', () => ({ default: () => null }));
vi.mock('./YukTopish', () => ({ YukTopish: () => null }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('davlat raqami', () => {
  it.each(['01 A 123 BC', '01A123BC', '01 123 ABC', '011234AA', '01-a-111-aa'])('%s — qabul', (s) => expect(raqamXato(s)).toBeNull());
  it.each([['', /yozing/], ['SINOVCHI1', /viloyat kodidan/], ['01А123ВС', /lotin/], ['01A1', /to‘liq emas/], ['01A123BCDE', /juda uzun/], ['01ABCDEF', /mos emas/]])('«%s» — sababi aytiladi', (s, sabab) => expect(raqamXato(s)).toMatch(sabab));

  it('Mashinalarim: xato raqamda sabab yoziladi, «chet el» belgisi bilan saqlanadi', async () => {
    const yuborildi: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => { yuborildi.push(JSON.parse(String(i?.body))); return Response.json({ ok: true, natija: { ok: true } }); }));
    render(<Mashinalarim profil={{ id: 1, tur: 'yakka', kompaniya_id: null, ism: 'Vali', telefon: null, daraja: 1, reyting_ortacha: null, reyting_soni: 0, onlayn: false, joy_lat: null, joy_lng: null, joy_vaqt: null }} mashinalar={[]} onYangila={async () => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mashina qo‘shish' }));
    fireEvent.click(screen.getByRole('button', { name: /Samosval/ }));
    fireEvent.click(screen.getByRole('button', { name: '10 t' }));
    fireEvent.change(screen.getByPlaceholderText('01 A 123 BC'), { target: { value: 'ABC 7777 X' } });
    const saqla = screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement;
    expect(saqla.disabled).toBe(true);
    expect(screen.getAllByText(/viloyat kodidan/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText('Chet el yoki boshqa turdagi raqam'));
    expect(saqla.disabled).toBe(false);
    fireEvent.click(saqla);
    await waitFor(() => expect(yuborildi).toHaveLength(1));
  });
});

describe('tarif qiymati', () => {
  it('manfiy va 0 rad etiladi, bo‘sh narx xato emas', () => {
    expect(qatorXato({ km: '0', stavka: '-500' })).toMatch(/0 dan katta/);
    expect(qatorXato({ km: '0', stavka: '0' })).toMatch(/0 dan katta/);
    expect(qatorXato({ km: '-1', stavka: '500' })).toMatch(/Masofa/);
    expect(qatorXato({ km: '', stavka: '' })).toBeNull();
    expect(qatorXato({ km: '10', stavka: '1 500' })).toBeNull();
    expect(qoidaXato('-1')).toMatch(/0 dan katta/);
    expect(qoidaXato('')).toBeNull();
    expect(qoidaXato('80')).toBeNull();
  });
});

const park = { tashuvchi_id: 1, tur: 'firma' as const, haydovchilar: [{ foydalanuvchi_id: 7, ism: 'Ali', holat: 'faol' }, { foydalanuvchi_id: 8, ism: 'Vali', holat: 'faol' }],
  mashinalar: [{ id: 3, davlat_raqami: '01A123BC', turi: 'tent', yuk_t: 10, yuk_m3: null, holat: 'faol' }] };
const bron = (x = {}) => ({ id: 90, yuk_id: 1, holat: 'bron', qadam: 'bron' as const, narx_qqs_siz: 100, yuk: 'Sement', a_nom: 'A', b_nom: 'B', a_lat: null, a_lng: null, b_lat: null, b_lng: null, yetkazildi_vaqt: null, baholangan: false, haydovchi_id: null, haydovchi: null, mening: false, buyurtma_id: null, ...x });

describe('tashuvchi uyi', () => {
  it('band haydovchi ayriladi; keyingi ish bittadan', () => {
    expect(tashuvchiHolati({ park: { ...park, mashinalar: [] }, reyslar: [], ochiq: 3 }).keyingi).toBe('mashina');
    expect(tashuvchiHolati({ park: { ...park, haydovchilar: [] }, reyslar: [], ochiq: 3 }).keyingi).toBe('haydovchi');
    expect(tashuvchiHolati({ park, reyslar: [bron()], ochiq: 3 }).keyingi).toBe('tayinla');
    expect(tashuvchiHolati({ park, reyslar: [bron({ haydovchi_id: 7 })], ochiq: 3 })).toMatchObject({ keyingi: 'buyurtma', bosh: 1, faolReys: 1 });
    expect(tashuvchiHolati({ park, reyslar: [], ochiq: null }).keyingi).toBe('kutish');
  });
  it('lenta serveri yo‘q — 0 emas, «—»; saqlanmaydigan ma’lumot ochiq aytiladi', () => {
    render(<MemoryRouter><TashuvchiBosh park={park} reyslar={[]} ochiq={null} /></MemoryRouter>);
    expect(screen.getByText('server yangilanmagan')).toBeTruthy();
    expect(screen.getByText(/hali saqlanmaydi/)).toBeTruthy();
  });
  it('reysga haydovchi va mashina birga tayinlanadi; yuk ortilgach tanlov yo‘q', () => {
    const f = vi.fn();
    const r = render(<MemoryRouter><ul><ReysQator b={bron()} park={park} band={false} onTayinla={f} /></ul></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Haydovchi'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Mashina'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tayinlash' }));
    expect(f).toHaveBeenCalledWith(7, 3);
    r.unmount();
    render(<MemoryRouter><ul><ReysQator b={bron({ qadam: 'yuklandi' })} park={park} band={false} onTayinla={f} /></ul></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Tayinlash' })).toBeNull();
  });
});

describe('firma parki: haydovchi qo‘shish', () => {
  it('yo‘q login — maydon ostida sababi turadi', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => {
      const { amal } = JSON.parse(String(i?.body ?? '{}')) as { amal?: string };
      const j = (n: object) => Response.json({ ok: true, natija: { ok: true, ...n } });
      if (amal === 'profil') return j({ tashuvchi: { id: 1, tur: 'firma', kompaniya_id: 5, ism: 'Firma', telefon: null, daraja: 1, reyting_ortacha: null, reyting_soni: 0, onlayn: false, joy_lat: null, joy_lng: null, joy_vaqt: null }, mashinalar: park.mashinalar });
      if (amal === 'reys') return j({ bronlar: [] });
      if (amal === 'park') return j(park);
      if (amal === 'haydovchi_qosh') return Response.json({ ok: true, natija: { ok: false, code: 'FOYDALANUVCHI_TOPILMADI' } });
      return Response.json({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    }));
    render(<MemoryRouter><HaydovchiSahifa /></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText('Haydovchi logini (firma a‘zosi)'), { target: { value: 'yoq' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qo‘shish' }));
    await waitFor(() => expect(screen.getAllByText(/Bunday loginli foydalanuvchi topilmadi/).length).toBeGreaterThan(0));
  });
});

describe('xarita', () => {
  it('surgich daraja beradi; berilmasa ko‘rinmaydi', () => {
    const f = vi.fn();
    const p = { quti: { current: null }, surilgan: false, hammasi: false, onZoom: () => undefined, onQaytar: () => undefined };
    const r = render(<XaritaTugmalar {...p} daraja={{ qiymat: 6, min: 4, max: 18, qadam: 0.25, onQiymat: f }} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Xarita masshtabi' }), { target: { value: '9' } });
    expect(f).toHaveBeenCalledWith(9);
    r.unmount(); render(<XaritaTugmalar {...p} />);
    expect(screen.queryByRole('slider')).toBeNull();
  });
  it('o‘ng tugma bandlari: tanlash faqat tanlanadigan xaritada; joy noma’lum bo‘lsa hech narsa qilmaydi', () => {
    const tanla = vi.fn();
    let joy: { lat: number; lng: number } | null = null;
    const o = { joy: () => joy, yaqinlashtir: vi.fn(), markazga: vi.fn() };
    const b = xaritaBandlari({ ...o, onTanla: tanla });
    expect(b.map((x) => x.nom)).toContain('Shu yerni tanlash');
    expect(xaritaBandlari(o).map((x) => x.nom)).not.toContain('Shu yerni tanlash');
    b[0].bos(); expect(tanla).not.toHaveBeenCalled();
    joy = { lat: 40, lng: 65 }; b[0].bos(); expect(tanla).toHaveBeenCalledWith(joy);
  });
});
