// @vitest-environment node
// QR turi (nom sizmasin), matnlar to'liqligi, nashrni manbaga bog'lash (yakka, zip, PDF). Sintetik ma'lumot.
import { describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { AMALLAR, holatJavobi, imzoXulosasi, KORISH_IZOHI, QISM_NOMI, SABAB_MATNI, XULOSA_MATNI, YETISHMAYDI_NOMI } from './qr-holat';
import { turiFaylNomidan, turiKaliti, turiNomi } from './turi';
import { nashrQoy, nashrQoyZip, nashrTokenOl, type NashrAdapter } from './nashr';
import * as kontekst from './nashr-kontekst';

const SQL = readFileSync(new URL('../../../../supabase/migrations/20270212017100_t2_qr_holati_v1.sql', import.meta.url), 'utf8');
const xlsx = async (x: string) => { const wb = new ExcelJS.Workbook(); wb.addWorksheet('A').addRow([x]); return new Uint8Array(await wb.xlsx.writeBuffer()); };
const adapter = () => {
  let n = 0;
  return { tayyor: vi.fn(async () => ({ ok: true as const, token: String(n++).padStart(22, 'T'), yangi: true, hujjat_id: 1 })), yukla: vi.fn(async () => null), biriktir: vi.fn(async () => true), origin: () => 'https://t.example',
    bogla: vi.fn(async () => true), manbaBogla: vi.fn(async () => true) } satisfies NashrAdapter;
};

describe('hujjat turi', () => {
  it('obyekt yoki odam nomi tur bo\'lib chiqmaydi; hujjat turi nomning istalgan bo\'lagidan topiladi', () => {
    const kut: [string, string][] = [['F2_Obyekt_5.xlsx', 'f2'], ['Sinov bog_Ф-2_2027-01.xlsx', 'f2'], ['Sinov_Форма № 3_1.xlsx', 'forma3'], ['001_Sinov_АОСР_5.xlsx', 'aosr'], ['Sinov_М-29_2027.xlsx', 'm29'], ['Sinovov_приказ.xlsx', 'hujjat'],
      ['Sinovov Anvar.xlsx', 'hujjat'], ['М-15_1.xlsx', 'm15'], ['F-20_x.xlsx', 'hujjat'], ['Акт сверки_Sinov.xlsx', 'akt_sverki']];
    for (const [nom, k] of kut) expect(turiFaylNomidan(nom), nom).toBe(k);
    expect([turiKaliti('f2_hujjat'), turiKaliti('F-2'), turiKaliti('sinovov'), turiKaliti(null), turiNomi('sinovov')]).toEqual(['f2', 'f2', 'hujjat', 'hujjat', 'Hujjat']);
  });
});

describe('matnlar', () => {
  it('SQL qaytaradigan har xulosa, sabab, amal, qism va yetishmaydi kaliti uchun matn bor', () => {
    const top = (re: RegExp) => [...new Set([...SQL.matchAll(re)].map((m) => m[1]))];
    const x = top(/v_xulosa := '([a-z_]+)'/g), s = top(/v_sabab := '([a-z_]+)'/g), a = top(/"kalit": ?"([a-z0-9_]+)"/g);
    expect(x.length).toBeGreaterThan(4); expect(s.length).toBeGreaterThan(6); expect(a.length).toBeGreaterThan(6);
    expect(x.filter((k) => !(k in XULOSA_MATNI))).toEqual([]); expect(s.filter((k) => !(k in SABAB_MATNI))).toEqual([]); expect(a.filter((k) => !(k in AMALLAR))).toEqual([]);
  });
  it('har matnning ru/en tarjimasi bor', () => {
    const lug = JSON.parse(readFileSync(new URL('../../i18n/lugat/qism/qr-holat.json', import.meta.url), 'utf8')) as Record<string, { ru: string; en: string }>;
    const hammasi = [...Object.values(XULOSA_MATNI).map((v) => v.sarlavha), ...Object.values(SABAB_MATNI), ...Object.values(QISM_NOMI), ...Object.values(YETISHMAYDI_NOMI), ...Object.values(AMALLAR).flatMap((v) => [v.nom, v.izoh]), ...Object.values(KORISH_IZOHI).filter(Boolean),
      ...['f2', 'forma3', 'aosr', 'm29', 'm4', 'm11', 'm15', 'sub_akt', 'nakopitelniy', 'slichitelniy', 'ostatka', 'akt_sverki', 'naryad', 'spisaniya_akti', 'buyurtma', 'zayavka', 'x'].map(turiNomi)];
    expect(hammasi.filter((k) => !(lug[k]?.ru && lug[k]?.en))).toEqual([]);
  });
  it('chala yoki notanish javob - null; haqiqiy imzo «amalda» degani emas', () => {
    for (const j of [null, { ok: true }, { ok: true, xulosa: 'toString', sabab: 'mos', korish: 'ochiq' }, { ok: true, xulosa: 'amalda', sabab: 'mos', korish: 'x' }, { ok: true, xulosa: 'amalda', korish: 'ochiq' }]) expect(holatJavobi(j as never, 'T'.repeat(22))).toBeNull();
    expect(imzoXulosasi('haqiqiy')[0]).toBe('kuzatilmaydi');
  });
});

describe('nashrni manbaga bog\'lash', () => {
  it('aktId - t2_akt; manba - o\'zi; tur manbadan; server yangilanmagan (rad) bo\'lsa ham QR qo\'yiladi', async () => {
    vi.spyOn(kontekst, 'nashrKompaniyasi').mockReturnValue(17);
    const a = adapter(); a.manbaBogla.mockRejectedValueOnce(new Error('404'));
    expect(await nashrQoy(await xlsx('1'), 'Sinov.xlsx', { aktId: 5 }, a)).not.toBeNull();
    expect(a.bogla).toHaveBeenCalledWith(expect.any(String), 5); expect(a.manbaBogla).toHaveBeenCalledWith(expect.any(String), { jadval: 't2_akt', id: 5 }); expect(a.tayyor).toHaveBeenCalledWith(expect.objectContaining({ turi: 'f2' }));
    const p = await nashrTokenOl(await xlsx('2'), 'x.pdf', { manba: { jadval: 't2_aosr', id: 8 } }, a);
    expect(p?.token).toHaveLength(22); expect(a.manbaBogla).toHaveBeenLastCalledWith(p!.token, { jadval: 't2_aosr', id: 8 }); expect(a.bogla).toHaveBeenCalledTimes(1);
  });
  it('zip: har fayl FAQAT o\'z yozuviga bog\'lanadi, ko\'rsatilmagani bog\'lanmaydi', async () => {
    vi.spyOn(kontekst, 'nashrKompaniyasi').mockReturnValue(17);
    const a = adapter(); const zip = zipSync({ 'F2/a.xlsx': await xlsx('a'), 'F2/b.xlsx': await xlsx('b'), 'reestr.xlsx': await xlsx('c') });
    expect(await nashrQoyZip(zip, 'p.zip', { fayllar: { 'F2/a.xlsx': { aktId: 1 }, 'F2/b.xlsx': { aktId: 2 } } }, a)).not.toBeNull();
    expect(a.tayyor).toHaveBeenCalledTimes(3); expect(a.manbaBogla.mock.calls.map((c) => (c as unknown as [string, { id: number }])[1].id).sort()).toEqual([1, 2]);
  });
});
