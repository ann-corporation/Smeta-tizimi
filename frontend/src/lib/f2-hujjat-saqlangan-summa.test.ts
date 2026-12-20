import { describe, expect, it } from 'vitest';
import type { T2Qator } from '../api/supabase';
import { f2Hujjat } from './f2-hujjat';
import { bosKiritma, f2Qatorlar, f2Qur, type F2Holat } from './f2-tayyor';
import { readXlsx } from './f2-import-parse/xlsxReader';

/**
 * Excel F-2: saqlangan akt qator summasi bosiladi, `ROUND(F x G, 2)` qayta hisobi emas.
 * Ish hajmi 7 xonali bo'lsa resurs hajmi katakda 6 xonaga yaxlitlanadi (ROUND(E*F,6)); Excel F x G ni shundan qayta
 * hisoblaydi va saqlangan summadan farq qiladi. Bunda katak formulasiz, SAQLANGAN qiymat bilan yoziladi.
 * Sonlar sun'iy.
 */
const q = (o: Partial<T2Qator> & { id: number; tur: string; norma?: number | null }): T2Qator => ({
  obyekt_id: 8, obyekt: null, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: o.id, kod: null, nom: `q${o.id}`, birlik: 'м3',
  hajm: null, narx: null, summa: null, kat: null, narx_usul: null, qoshimcha: false, zamena: false,
  d1: null, d2: null, d3: null, xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, ...o,
} as T2Qator);

const rows = [
  q({ id: 1, tur: 'rz', nom: 'Bo‘lim' }),
  q({ id: 4, tur: 'bl', ota_id: 1, kod: 'Е1', nom: 'Ish A', hajm: 0.1234567 }),
  q({ id: 5, tur: 'rs', ota_id: 4, kod: '1', kat: 'ЧЕЛ', nom: 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', birlik: 'ЧЕЛ-Ч', norma: 2, narx: 100000 }),
  q({ id: 7, tur: 'bl', ota_id: 1, kod: 'Е2', nom: 'Ish B', hajm: 4 }),
  q({ id: 8, tur: 'rs', ota_id: 7, kod: '1', kat: 'ЧЕЛ', nom: 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', birlik: 'ЧЕЛ-Ч', norma: 3, narx: 1000 }),
];
const holat: F2Holat[] = [4, 5, 7, 8].map((id) => ({ qator_id: id, f2_mumkin_hajm: 100 }));

describe('F-2 Excel: saqlangan qator summasi', () => {
  it('saqlangan summa katakka aynan yoziladi (formulasiz); mos qator formulasi jonli; jami bosilgan qatorlar yig‘indisi', async () => {
    const b = f2Qur(rows, holat);
    const k = bosKiritma(); k.hajm[4] = '0.1234567'; k.hajm[7] = '4';
    const qs = f2Qatorlar(b, k);
    // akt saqlangan summasi hajm x narx dan farq qiladi (masalan, akt aniqroq hajm bilan hisoblangan)
    const q5 = qs.find((x) => x.id === 5)!; const q8 = qs.find((x) => x.id === 8)!;
    const saqlangan = 24691.37;
    expect(saqlangan).not.toBe(q5.summa);
    q5.summa = saqlangan;
    const r = f2Hujjat(b, qs, { obyektNom: 'Sinov', davr: '2026-10', raqam: '1', rows });
    const sh = (await readXlsx(r.bytes)).sheet('Ф-2')!;
    const H = 7; // H ustuni (summa)
    const formulalari = (v: number) => sh.rows.flatMap((row, i) => (row[H] === v ? [sh.formulalar?.[i]?.[H] ?? null] : []));
    const fs = formulalari(saqlangan);
    expect(fs.length, 'saqlangan summa katakda').toBeGreaterThan(0);
    expect(fs.some((f) => f == null), 'qator katagi formulasiz qiymat').toBe(true); // Excel qayta hisoblab o'zgartirmaydi
    expect(fs.some((f) => /ROUND\(F\d+\*G\d+,2\)/.test(f ?? ''))).toBe(false);
    expect(formulalari(q8.summa!).some((f) => /ROUND\(F\d+\*G\d+,2\)/.test(f ?? ''))).toBe(true); // mos qator: jonli formula
    expect(r.jami).toBe(Math.round((saqlangan + q8.summa!) * 100) / 100);
  });
});