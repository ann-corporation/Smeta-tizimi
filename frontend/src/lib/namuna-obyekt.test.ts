/**
 * NAMUNA OBYEKT (20270303110000): yangi foydalanuvchi ko'radigan birinchi F-2 «0,00» chiqmasin.
 * Qatorlar migratsiya matnining O'ZIDAN o'qiladi (nusxa emas): shu qatorlardan F-2 tahrirlagich (f2Qatorlar) va hujjat (f2Hujjat)
 * bergan jami SQL qoralama jamiga teng, narxsiz resurs yo'q, saqlangan qoralama qayta ochilganda hajmlar tiklanadi.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { T2Qator } from '../api/supabase';
import { f2Hujjat } from './f2-hujjat';
import { bosKiritma, f2Jami, f2Qatorlar, f2Qur, f2Yuk, type F2Holat } from './f2-tayyor';
import { aktdanKiritma, type AktBand } from './f2-akt-kiritma';
import { davomMumkinmi } from './f2-tayyor-sabab';

const NOM = '20270303110000_t2_namuna_resurslar_v1';
const oqi = (kengaytma: string) => readFileSync(resolve(__dirname, '../../../supabase/migrations', NOM + kengaytma), 'utf8');
const sql = oqi('.sql'); const qabul = oqi('.acceptance.sql');

type Xom = { local_id: string; parent_local_id?: string; tur: string; kod?: string; nom: string; birlik?: string; norma?: number; hajm?: number; narx?: number; summa?: number };
const bosh = sql.indexOf("v_rows := '["); const xom = JSON.parse(sql.slice(bosh + 11, sql.indexOf("]'::jsonb;", bosh) + 1)) as Xom[];
/** Migratsiyadagi fakt ro'yxati: ('1.1', 320::numeric), ('1.2', 480) ... */
const faktMatn = /join \(values ([^\n]+)\) f\(kod, h\)/.exec(sql)![1];
const fakt = new Map([...faktMatn.matchAll(/\('([\d.]+)', ([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
/** SQL qoralama jami va obyekt jami: qabul faylidagi (haqiqiy PostgreSQL da tekshirilgan) sonlar. */
const F2_JAMI = Number(/a\.holat = 'qoralama'\)\s+is distinct from array\[(\d+),/.exec(qabul)![1]);
const OBYEKT_JAMI = Number(/if v_s is distinct from (\d+) then raise exception 'OBYEKT JAMI/.exec(qabul)![1]);

const kat = (b?: string) => (b?.includes('ЧЕЛ') ? 'ЧЕЛ' : b?.includes('МАШ') ? 'МАШ' : 'МАТ');
const idlar = new Map(xom.map((x, i) => [x.local_id, i + 1]));
const rows = xom.map((x, i) => ({ id: i + 1, obyekt_id: 8, kompaniya_id: 1, ota_id: x.parent_local_id ? idlar.get(x.parent_local_id)! : null, tartib: i + 1,
  daraja: x.tur === 'rz' ? 0 : x.tur === 'bl' ? 1 : 2, kod: x.kod ?? null, nom: x.nom, birlik: x.birlik ?? null, norma: x.norma ?? null, hajm: x.hajm ?? null, narx: x.narx ?? null,
  summa: x.summa ?? null, tur: x.tur, kat: x.tur === 'rs' ? kat(x.birlik) : null, qoshimcha: false, zamena: false, versiya: 1 })) as unknown as T2Qator[];
const xomId = (id: number) => xom[id - 1];
/** t2_qator_holat ko'zgusi: ish fakti - kiritilgan, resurs fakti - ish fakti x norma (hosila); tasdiqlangan F-2 hali yo'q. */
const holat: F2Holat[] = xom.filter((x) => x.tur !== 'rz').map((x) => {
  const f = x.tur === 'bl' ? fakt.get(x.kod!) ?? 0 : (fakt.get(xom.find((o) => o.local_id === x.parent_local_id)!.kod!) ?? 0) * x.norma!;
  return { qator_id: idlar.get(x.local_id)!, smeta_hajm: x.hajm!, fakt_hajm: f, f2_hajm: 0, f2_mumkin_hajm: f };
});
const bolimlar = f2Qur(rows, holat);
const hajm = Object.fromEntries(rows.filter((r) => r.tur === 'bl' && fakt.has(r.kod!)).map((r) => [r.id, String(fakt.get(r.kod!))]));
const qatorlar = f2Qatorlar(bolimlar, { ...bosKiritma(), hajm });

describe('namuna obyekt: resurslari bilan smeta', () => {
  it('2 bo‘lim, 18 ish, 52 resurs; ish narxni o‘zida olib yurmaydi, summasi = resurslari yig‘indisi', () => {
    expect(['rz', 'bl', 'rs'].map((t) => xom.filter((x) => x.tur === t).length)).toEqual([2, 18, 52]);
    for (const ish of xom.filter((x) => x.tur === 'bl')) {
      const res = xom.filter((x) => x.tur === 'rs' && x.parent_local_id === ish.local_id);
      expect(res.length, ish.kod).toBeGreaterThanOrEqual(2);
      expect(ish.narx, ish.kod).toBeUndefined();
      for (const r of res) { expect(r.hajm!, r.local_id).toBeCloseTo(r.norma! * ish.hajm!, 9); expect(r.summa!, r.local_id).toBeCloseTo(r.hajm! * r.narx!, 4); }
      expect(res.reduce((s, r) => s + r.summa!, 0), ish.kod).toBe(ish.summa);
    }
  });
  it('obyekt jami qabuldagi songa teng (faqat barglar)', () => {
    expect(OBYEKT_JAMI).toBe(491629000);
    expect(xom.filter((x) => x.tur === 'rs').reduce((s, x) => s + x.summa!, 0)).toBe(OBYEKT_JAMI);
  });
});

describe('namuna obyekt: F-2 qoralama', () => {
  it('f2Qatorlar: 8 ish + 20 resurs, xato va narxsiz resurs yo‘q, jami = SQL qoralama jami (0 emas)', () => {
    const j = f2Jami(qatorlar);
    expect(fakt.size).toBe(8);
    expect([j.ish, j.qator, j.xato, j.narxsiz, j.ogoh]).toEqual([8, 28, 0, 0, 0]);
    expect(qatorlar.filter((x) => x.tur !== 'bl' && (x.narxsiz || x.narx == null || x.summa == null))).toEqual([]);
    expect(F2_JAMI).toBe(113787000);
    expect(j.summa).toBe(F2_JAMI);
    expect(Object.values(j.kat).every((s) => s > 0) && Object.keys(j.kat).sort()).toEqual(['МАТ', 'МАШ', 'ЧЕЛ']);
  });
  it('f2Hujjat: chop etiladigan F-2 jami ham shu son', () => {
    const h = f2Hujjat(bolimlar, qatorlar, { obyektNom: 'Namuna obyekt', davr: '2026-12-01', raqam: 'NAMUNA-1', ndsFoiz: 12, nakrutka: null, rows } as Parameters<typeof f2Hujjat>[2]);
    expect(h.jami).toBe(F2_JAMI);
  });
  it('SQL yozgan qoralama sahifada ochiladi: manba belgisi va yuk shakli f2Yuk niki, hajmlar tiklanadi', () => {
    const yuk = f2Yuk(qatorlar, 'NAMUNA-1', 'fakt');
    // SQL dagi raw_snapshot literallari f2Yuk bergani bilan bir xil bo'lishi shart.
    for (const y of [yuk.find((x) => xomId(x.qatorId).tur === 'bl')!, yuk.find((x) => xomId(x.qatorId).tur === 'rs')!]) {
      const s = y.rawSnapshot as { source: string; sourceReference: string; hajmManba: string };
      expect(sql).toContain(`'source', '${s.source}', 'sourceReference', '${s.sourceReference}'`);
      expect(sql).toContain(`'hajmManba', '${s.hajmManba}'`);
    }
    const akt: AktBand[] = yuk.map((y) => ({ qator_id: y.qatorId, hajm: y.certifiedQuantity, certified_quantity: y.certifiedQuantity, certified_unit_price: y.certifiedUnitPrice ?? null,
      certified_amount: y.certifiedAmount ?? null, provenance_status: y.priceIntentionallyAbsent ? 'price_intentionally_absent' : 'source_certified', raw_snapshot: y.rawSnapshot }));
    expect(davomMumkinmi(akt)).toBe(true);
    const { k, yoq } = aktdanKiritma(akt, bolimlar);
    expect(yoq).toBe(0);
    expect(k.hajm).toEqual(hajm);
    expect([k.narx, k.summa]).toEqual([{}, {}]);
    expect(f2Jami(f2Qatorlar(bolimlar, k)).summa).toBe(F2_JAMI);
  });
});
