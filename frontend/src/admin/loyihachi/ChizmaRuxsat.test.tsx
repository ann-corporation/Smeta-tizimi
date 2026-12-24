import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ToplamKorinishi, RevizyaKorinishi } from '../../api/t2-loyihachi';

const m = vi.hoisted(() => ({ bm: vi.fn(), chiqar: vi.fn(async () => ({ ok: true, natija: {} })), orqali: vi.fn(async () => ({ ok: true, natija: {} })), togridan: vi.fn(async () => ({ ok: true, natija: {} })) }));
vi.mock('../../api/t2-loyihachi', () => ({ chizmaBuyurtmachilariOl: m.bm, revizyaChiqar: m.chiqar, revizyaChiqarBuyurtmachiga: m.orqali, revizyaChiqarTogridan: m.togridan, revizyaBekor: vi.fn() }));

import { ChiqarishPaneli, ChizmaTaqdimKorinish, ZanjirIzoh } from './ChizmaRuxsat';

const aloqalar = [{ id: 3, qarshi_nom: 'Buyurtmachi AJ', qarshi_rol: 'buyurtmachi', holat: 'faol' }, { id: 4, qarshi_nom: 'Pudrat MChJ', qarshi_rol: 'pudratchi', holat: 'faol' }] as never;
const toplam = { id: 9, aloqa_id: 4 } as ToplamKorinishi;
const r = { id: 2, document_id: 1 } as RevizyaKorinishi;
const panel = () => render(<ChiqarishPaneli kompaniyaId={1} toplam={toplam} r={r} aloqalar={aloqalar} matn="" setMatn={() => {}} band={false} bajar={async (f) => { await f(); }} />);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('ChiqarishPaneli', () => {
  it('bog‘liq buyurtmachi bor — kalit yoniq, buyurtmachiga yuboradi', async () => {
    m.bm.mockResolvedValue({ ok: true, natija: { buyurtmachilar: [{ aloqa_id: 3, nom: 'Buyurtmachi AJ', bogliq: true }] } });
    panel();
    expect((await screen.findByRole('switch') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Buyurtmachiga yuborish' }));
    expect(m.orqali).toHaveBeenCalledWith(1, 2, 3, [4], '');
    expect(m.chiqar).not.toHaveBeenCalled();
  });
  it('kalit o‘chirilsa — ongli «to‘g‘ridan» chaqiruv (server sukuti emas)', async () => {
    m.bm.mockResolvedValue({ ok: true, natija: { buyurtmachilar: [{ aloqa_id: 3, nom: 'Buyurtmachi AJ', bogliq: true }] } });
    panel();
    fireEvent.click(await screen.findByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Ishga chiqarish' }));
    expect(m.togridan).toHaveBeenCalledWith(1, 2, [4], '');
    expect(m.chiqar).not.toHaveBeenCalled();
    expect(m.orqali).not.toHaveBeenCalled();
  });
  it('buyurtmachi yo‘q yoki server bilmaydi — avvalgidek, kalitsiz', async () => {
    m.bm.mockResolvedValue({ ok: false, error: 'yo‘q', code: 'FUNKSIYA_YOQ' });
    panel();
    const tugma = screen.getByRole('button', { name: 'Ishga chiqarish' }) as HTMLButtonElement;
    await vi.waitFor(() => expect(tugma.disabled).toBe(false));
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.click(tugma);
    expect(m.chiqar).toHaveBeenCalledWith(1, 2, [4], '');
  });
  it('ro‘yxat olinmasa chiqarish yopiq (tasdiq jim chetlab o‘tilmaydi)', async () => {
    m.bm.mockResolvedValue({ ok: false, error: 'Tarmoq' });
    panel();
    await screen.findByRole('alert');
    expect((screen.getByRole('button', { name: 'Ishga chiqarish' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('zanjir va taqdim kartasi', () => {
  it('hozirgi qadam ajratiladi, qaytarilgan izoh ko‘rinadi', () => {
    render(<ZanjirIzoh z={{ buyurtmachi_nom: 'B', holat: 'tuzatish', vaqt: null, kim: null, izoh: 'o‘qlar noto‘g‘ri', pudratchilar: [{ nom: 'P', holat: null }] }} />);
    expect(screen.getByText('Buyurtmachida').closest('li')?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByText(/o‘qlar noto‘g‘ri/)).toBeTruthy();
  });
  it('buyurtmachi: ikki katta tugma; pudratchi: tugmasiz, ruxsat belgisi bilan', () => {
    const onQaror = vi.fn();
    const umumiy = { band: false, izoh: '', setIzoh: () => {}, onQaror };
    render(<ChizmaTaqdimKorinish {...umumiy} holat="yuborilgan" qarorMumkin snapshot={{ marka: 'КЖ', varaq: '1', revizya: 0, ruxsat_kerak: true, document_id: 5, fayl: 'a.pdf' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ishga ruxsat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tuzatishga qaytarish' }));
    expect(onQaror.mock.calls).toEqual([['qabul'], ['tuzatish']]);
    cleanup();
    render(<ChizmaTaqdimKorinish {...umumiy} holat="yuborilgan" qarorMumkin={false} snapshot={{ marka: 'КЖ', varaq: '1', revizya: 0, ishga_ruxsat: { kompaniya_nom: 'Buyurtmachi AJ', kim: 'A', vaqt: '2026-12-24T10:00:00Z', taqdim_id: 1 } }} />);
    expect(screen.queryByRole('button', { name: 'Ishga ruxsat' })).toBeNull();
    expect(screen.getByText(/Ishga ruxsat: Buyurtmachi AJ, 24\.12\.2026/)).toBeTruthy();
  });
});
