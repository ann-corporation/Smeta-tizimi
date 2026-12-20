import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { oxirgiObyektOl, oxirgiObyektYoz } from '../../umumiy/kontekst/oxirgiObyekt';
import { oxirgiObyektOl as reestrOl, oxirgiObyektYoz as reestrYoz } from '../../qobiq/reestr';
import { sozlamaFoydalanuvchi, sozlamaOl, sozlamaSinxron, sozlamaYoz } from './foydalanuvchi-sozlama';

const posts = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST');

describe('foydalanuvchi sozlamasi', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear(); sessionStorage.clear();
    fetchMock = vi.fn(async (_u: string, init?: RequestInit) => ({ ok: true, json: async () => (init?.method === 'POST' ? { ok: true } : { ok: true, sozlamalar: [] }) }) as Response);
    vi.stubGlobal('fetch', fetchMock);
    sozlamaFoydalanuvchi(7);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); sozlamaFoydalanuvchi(null); });

  it('mahalliy qiymat darhol o\'qiladi; ketma-ket o\'zgarishlar bitta yozuvga yig\'iladi (debounce)', async () => {
    sozlamaYoz(7, 5, 'oxirgi_obyekt', { objectId: 1, periodId: null });
    sozlamaYoz(7, 5, 'oxirgi_obyekt', { objectId: 2, periodId: null });
    sozlamaYoz(7, 5, 'oxirgi_obyekt', { objectId: 3, periodId: null });
    expect(sozlamaOl(7, 5, 'oxirgi_obyekt')).toEqual({ objectId: 3, periodId: null });
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3100);
    const p = posts(fetchMock);
    expect(p).toHaveLength(1);
    expect(JSON.parse(String((p[0][1] as RequestInit).body))).toMatchObject({ kalit: 'oxirgi_obyekt', kompaniya_id: 5, qiymat: { objectId: 3 } });
  });

  it('o\'zgarmagan qiymat qayta yozilmaydi (na xotira, na server)', async () => {
    sozlamaYoz(7, 5, 'oxirgi_obyekt', { objectId: 4, periodId: null });
    await vi.advanceTimersByTimeAsync(3100);
    sozlamaYoz(7, 5, 'oxirgi_obyekt', { objectId: 4, periodId: null });
    await vi.advanceTimersByTimeAsync(3100);
    expect(posts(fetchMock)).toHaveLength(1);
  });

  it('server qiymati yangi bo\'lsa qabul qilinadi; sessiyada faqat BIR marta o\'qiladi', async () => {
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => ({ ok: true, sozlamalar: [{ kalit: 'narx_hudud', kompaniya_id: 5, qiymat: { hudud: 'Navoiy' }, yangilandi: '2099-01-01T00:00:00Z' }] }) }) as Response);
    expect(await sozlamaSinxron(7)).toBe(1);
    expect(sozlamaOl(7, 5, 'narx_hudud')).toEqual({ hudud: 'Navoiy' });
    expect(await sozlamaSinxron(7)).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mahalliy yangiroq bo\'lsa serverdagi ustiga yozmaydi, aksincha serverga bitta yozuv ketadi', async () => {
    fetchMock.mockImplementation(async () => { throw new Error('tarmoq yo\'q'); });   // birinchi yozuv serverga yetmadi — mahalliy sinxronlanmagan
    sozlamaYoz(7, 5, 'narx_hudud', { hudud: 'Mening' });
    await vi.advanceTimersByTimeAsync(3100);
    fetchMock.mockClear();
    fetchMock.mockImplementation(async (_u: string, init?: RequestInit) => ({ ok: true, json: async () => (init?.method === 'POST' ? { ok: true } : { ok: true, sozlamalar: [{ kalit: 'narx_hudud', kompaniya_id: 5, qiymat: { hudud: 'Eski' }, yangilandi: '2000-01-01T00:00:00Z' }] }) }) as Response);
    await sozlamaSinxron(7);
    expect(sozlamaOl(7, 5, 'narx_hudud')).toEqual({ hudud: 'Mening' });
    await vi.advanceTimersByTimeAsync(3100);
    expect(posts(fetchMock)).toHaveLength(1);
  });

  it('server/migratsiya yo\'q (xato javob) — jimgina, mahalliy ishlayveradi', async () => {
    fetchMock.mockImplementation(async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response);
    expect(await sozlamaSinxron(7)).toBe(0);
    sozlamaYoz(7, 5, 'royxat_korinish', { x: 1 });
    expect(sozlamaOl(7, 5, 'royxat_korinish')).toEqual({ x: 1 });
  });

  it('royxat_korinish kompaniyaga bog\'lanmaydi (butun odam uchun)', async () => {
    sozlamaYoz(7, 5, 'royxat_korinish', { a: 1 });
    expect(sozlamaOl(7, 99, 'royxat_korinish')).toEqual({ a: 1 });
    await vi.advanceTimersByTimeAsync(3100);
    expect(JSON.parse(String((posts(fetchMock)[0][1] as RequestInit).body)).kompaniya_id).toBeNull();
  });

  it('IKKI «oxirgi obyekt» interfeysi bitta xotirani ko\'rsatadi', () => {
    oxirgiObyektYoz(5, 11, '2026-12');
    expect(reestrOl(7, 5)).toBe(11);
    reestrYoz(7, 5, 22);
    expect(oxirgiObyektOl(5)).toEqual({ companyId: 5, objectId: 22, periodId: null });
    expect(oxirgiObyektOl(6)).toBeNull();
  });

  it('eski mahalliy qiymat yo\'qolmaydi', () => {
    localStorage.setItem('fz-oxirgi-obyekt', JSON.stringify({ companyId: 5, objectId: 8, periodId: '2026-11' }));
    expect(oxirgiObyektOl(5)).toEqual({ companyId: 5, objectId: 8, periodId: '2026-11' });
  });
});
