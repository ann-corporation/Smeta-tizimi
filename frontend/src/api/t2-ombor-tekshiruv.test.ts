/** So'rov argumentlari migratsiyalardagi SQL bilan mixlanadi (faqat mokda ishlaydigan ekran bo'lmasin). */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SF_USTUNLAR, chegaraSaqla, hujjatQatorlariOl } from './t2-ombor-tekshiruv';

const m = vi.hoisted(() => ({ oqi: vi.fn(), yoz: vi.fn(), ol: vi.fn() }));
vi.mock('./supabase', () => ({ sbOqi: m.oqi }));
vi.mock('./kompaniya-sozlama-yuklovchi', () => ({ kompaniyaSozlamaYoz: m.yoz, kompaniyaSozlamaOl: m.ol }));

const papka = resolve(__dirname, '../../../supabase/migrations');
const sql = readdirSync(papka).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/.test(f)).map((f) => readFileSync(resolve(papka, f), 'utf8')).join('\n');
/** t2_sklad_harakat ustunlari: INSERT ro'yxatlari va ADD COLUMN lardan. */
const ustunlar = new Set<string>(['id']);
for (const x of sql.matchAll(/insert\s+into\s+(?:public\.)?t2_sklad_harakat\s*\(([^)]*)\)/gi)) for (const u of x[1].split(',')) ustunlar.add(u.trim());
for (const x of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?t2_sklad_harakat\b[^;]*;/gi)) for (const a of x[0].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z0-9_]+)/gi)) ustunlar.add(a[1]);

describe('takror hujjat so‘rovi', () => {
  beforeEach(() => { m.oqi.mockReset(); m.yoz.mockReset(); });
  it('har ustun t2_sklad_harakat SQL ida bor', () => {
    expect(SF_USTUNLAR.split(',').filter((u) => !ustunlar.has(u))).toEqual([]);
  });
  it('kompaniya filtri bilan, raqam kodlangan; qatorlar birlashtiriladi', async () => {
    m.oqi.mockResolvedValue({ ok: true, qatorlar: [{ id: 1 }] });
    expect(await hujjatQatorlariOl(7, ' 4&5 ')).toEqual([{ id: 1 }]);
    const filtrlar = m.oqi.mock.calls.map((c) => (c[0] as { jadval: string; filtr: string }).filtr);
    expect(filtrlar).toEqual(['kompaniya_id=eq.7&c11_sf_tasdiq=ilike.4%265*', 'kompaniya_id=eq.7&izoh=ilike.*%E2%84%96*4%265*']);
    expect((m.oqi.mock.calls[0][0] as { jadval: string }).jadval).toBe('t2_sklad_harakat');
  });
  it('o‘qib bo‘lmasa (yoki faqat {ok:true}) — null, «toza» emas', async () => {
    m.oqi.mockResolvedValue({ ok: true });
    expect(await hujjatQatorlariOl(7, '45')).toBeNull();
  });
  it('chegara kaliti va maydonlari migratsiya oq ro‘yxatida; bo‘sh — null', async () => {
    await chegaraSaqla(7, { narxFoiz: 10, miqdorFoiz: null });
    await chegaraSaqla(7, { narxFoiz: null, miqdorFoiz: null });
    expect(m.yoz.mock.calls.map((c) => c[0])).toEqual([
      { kompaniya_id: 7, kalit: 'taminot.narx_chegara', qiymat: { narx_foiz: 10 } }, { kompaniya_id: 7, kalit: 'taminot.narx_chegara', qiymat: null }]);
    const mig = readFileSync(resolve(papka, '20270302160000_t2_taminot_chegara_v1.sql'), 'utf8');
    expect(mig).toContain("'taminot.narx_chegara'");
    const server = readFileSync(resolve(__dirname, '../../functions/api/kompaniya-sozlama.ts'), 'utf8');
    expect(server).toContain("'taminot.narx_chegara'");
  });
});
