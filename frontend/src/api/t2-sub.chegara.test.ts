/**
 * E-07 (WP-24): subpudrat sahifalari chegarasi. Server `{ ok: true }` (yoki massivsiz natija) qaytarsa,
 * api qatlami oddiy xato javob beradi — sahifa `natija.aktlar.filter` da qulamaydi (qoida 16).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { subAktTafsilotOl, subAktlarOl, subBoshqaruvOl, subIshlarimOl, subKunAktOl, subKunNavbatOl, subOyXulosaOl, subTolovOl } from './t2-sub';
import { aloqalarOl } from './t2-tomon';

const javob = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
afterEach(() => vi.unstubAllGlobals());

const HAMMASI = [
  ['subIshlarimOl', () => subIshlarimOl(1)],
  ['subBoshqaruvOl', () => subBoshqaruvOl(1, 2)],
  ['subAktlarOl', () => subAktlarOl(1, 'kelgan')],
  ['subAktTafsilotOl', () => subAktTafsilotOl(1, 3)],
  ['subTolovOl', () => subTolovOl(1)],
  ['subKunNavbatOl', () => subKunNavbatOl(1)],
  ['subKunAktOl', () => subKunAktOl(1, 3)],
  ['subOyXulosaOl', () => subOyXulosaOl(1, '2026-09')],
  ['aloqalarOl', () => aloqalarOl(1)],
] as const;

describe('t2-sub chegara tekshiruvi', () => {
  for (const [nom, chaqir] of HAMMASI) {
    it(`${nom}: faqat { ok: true } — oddiy xato, tashlamaydi`, async () => {
      javob({ ok: true });
      const r = await chaqir();
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/Server javobi/);
    });
  }
  it('massiv o‘rniga satr/obyekt kelsa ham xato', async () => {
    javob({ ok: true, natija: { aktlar: 'x' } });
    expect((await subAktlarOl(1, 'kelgan')).ok).toBe(false);
    javob({ ok: true, natija: { ok: true } });
    expect((await aloqalarOl(1)).ok).toBe(false);
  });
  it('to‘g‘ri shakl o‘tadi (bo‘sh massiv ham)', async () => {
    javob({ ok: true, natija: { aktlar: [] } });
    const r = await subAktlarOl(1, 'kelgan');
    expect(r.ok && r.natija.aktlar).toEqual([]);
    javob({ ok: true, natija: [] });
    const a = await aloqalarOl(1);
    expect(a.ok && a.natija).toEqual([]);
    javob({ ok: true, oy: '2026-09', aktlar: [], subpudratchilar: [] });
    expect((await subOyXulosaOl(1)).ok).toBe(true);
  });
  it('server xatosi o‘zgarishsiz o‘tadi', async () => {
    javob({ ok: false, error: 'RUXSAT', code: 'X' });
    const r = await subTolovOl(1);
    expect(r).toEqual({ ok: false, error: 'RUXSAT', code: 'X' });
  });
});
