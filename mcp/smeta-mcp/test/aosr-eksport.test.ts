import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { aosrEksport } from '../src/tools/aosr-eksport';

const satr = (id: number, o: Record<string, unknown> = {}) => ({
  id, kompaniya_id: 5, obyekt_id: 153, obyekt: 'Объект 153', tur: 'aosr', raqam: String(id), sana: '2026-12-05', ish_nomi: 'Ish ' + id, ish_tavsifi: 'Tavsif',
  boshlanish_sana: '2026-12-01', tugash_sana: '2026-12-05', blank_varianti: 'subpudratchisiz', loyiha_tashkiloti: null, loyiha_hujjati: 'марка ТВ',
  materiallar: 'Kabel', chetlanishlar: null, keyingi_ishlar: 'Shchit', holat: 'yangi', kompaniya_nom: 'NT',
  komissiya: [{ rol: 'smo', fio: 'Рахмонов. Қ', lavozim: 'Мастер', tashkilot: 'NT' }], ...o,
});
const mu = (rows: unknown[]) => {
  const sorovlar: string[] = [];
  const m = { query: vi.fn(async (sql: string) => { sorovlar.push(sql); return { rows: sql.includes('t2_aosr_reestr_v2') ? rows : [{ ok: 1 }] }; }) };
  return { sorovlar, mu: { aktorKerak: () => 1, kompaniyaDoira: [5], oqish: async (f: (x: never) => Promise<unknown>) => f(m as never) } as never };
};

describe('aosr amal:eksport', () => {
  it('preview hech narsa yozmaydi, bitta aktlar SELECT', async () => {
    const { mu: x, sorovlar } = mu([satr(1), satr(2, { holat: 'bekor' })]);
    const r = await aosrEksport(x, { aosr_ids: [1, 2, 3] }) as { aktlar: unknown[]; rad_etilgan: Array<{ sabab: string }>; rejim: string };
    expect(r.aktlar).toHaveLength(1);
    expect(r.rad_etilgan.map((q) => q.sabab)).toEqual(['akt bekor qilingan', 'topilmadi']);
    expect(r.rejim).toMatch(/preview/);
    expect(sorovlar.filter((s) => s.includes('t2_aosr_reestr_v2'))).toHaveLength(1); // bitta arzon so'rov
  });
  it('tasdiq: bitta akt — xlsx shablonga yoziladi', async () => {
    const papka = mkdtempSync(path.join(tmpdir(), 'aosr-'));
    const { mu: x } = mu([satr(7)]);
    await aosrEksport(x, { aosr_id: 7, tasdiq: true, papka });
    const f = readdirSync(papka);
    expect(f).toHaveLength(1);
    const wb = XLSX.read(readFileSync(path.join(papka, f[0])));
    expect(wb.SheetNames[0]).toBe('АКТ');
    expect(wb.Sheets['АКТ'].A6.v).toBe('АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № 7');
    expect(wb.Sheets['АКТ'].F55.v).toBe('Рахмонов. Қ');
  });
  it('tasdiq: bir nechta akt — zip', async () => {
    const papka = mkdtempSync(path.join(tmpdir(), 'aosr-'));
    const { mu: x } = mu([satr(1), satr(2)]);
    await aosrEksport(x, { aosr_ids: [1, 2], tasdiq: true, papka });
    expect(readdirSync(papka)).toEqual(['AOSR_paket.zip']);
  });
  it('pdf MCP da yo\'q, akt_id kerak', async () => {
    await expect(aosrEksport(mu([]).mu, { aosr_id: 1, format: 'pdf' })).rejects.toThrow(/PDF/);
    await expect(aosrEksport(mu([]).mu, {})).rejects.toThrow(/majburiy/);
  });
});