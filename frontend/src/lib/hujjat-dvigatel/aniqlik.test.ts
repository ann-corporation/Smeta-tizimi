/**
 * «Soatdek aniq» (egasi 22.12.2026): dvigatel chiqaradigan har pulli hujjat sintetik kirishdan quriladi va KATAKMA-KATAK tekshiriladi:
 *  (1) hujjat jamilari = hisob-yadro natijasi (shu kirish uchun), tiyinigacha, har darajada (ustamasiz / ustamali / QQS bilan);
 *  (2) qator → oraliq jami → jami: har formula keshlangan qiymatidan qayta hisoblanadi (Excel qayta hisoblaganda ham shu son chiqadi);
 *  (3) raqam, sana, tomonlar — bitta manbadan, hujjatning hamma joyida bir xil;
 *  (5) noma'lum qiymat noma'lum ko'rinadi (bo'sh katak yoki «цена не определена»), hech qachon 0 emas.
 * (4) — ikkinchi formula qidiruvi docs/HUJJAT_IZI.md da (statik ro'yxat).
 * Barcha ma'lumot sintetik.
 */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir, type HujjatHisobot } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { hisob, kesimYigish, qatorSumma, qqsBilan, yigindi2Qatiy, f2Baholash } from '../hisob-yadro';
import { subAktHujjat } from '../subpudratchi/eksport';
import { aktSverkaHujjat } from '../buxgalteriya/eksport';
import { sverkaQatorlari } from '../buxgalteriya/hisob';
import { naryadHujjat } from '../naryad/hujjat';
import { naryadJami, type Naryad, type NaryadQator } from '../naryad';
import { ishHaqiVedomosti } from '../hr/eksport';
import { kpiJamlari } from '../hr/hisob';
import type { HrKpiQator } from '../../api/t2-hr';
import { solishtirmaHujjatXlsx } from '../loyiha-smeta/solishtirma-export';
import { farqJami, type FarqQator } from '../loyiha-smeta/farq';
import { shablonYoz, takliflarMinimumi, chetlanishFoiz } from '../hujjat-aylanish/shablon';
import { m29Hisobla } from '../m29';
import { m29Hujjat } from '../m29/export';
import { nakopitelniyVedomostHujjat } from '../nakopitelniy-vedomost-export';
import { ostatkaHujjatModeli, ostatkaHujjatXlsx } from '../ostatka-export';
import { slichitelniyModeli, slichitelniyHujjatXlsx } from '../slichitelniy-vedomost';
import { forma3Hujjat, type Forma3Manba } from '../forma3-export';
import { f2Hujjat } from '../f2-hujjat';
import { bosKiritma, f2Qatorlar, f2Qur } from '../f2-tayyor';
import type { NakopitelniyQator } from '../../api/t2-nakopitelniy';
import type { T2Qator, T2QatorHolat } from '../../api/supabase';

/* ---------- umumiy o'quvchi ---------- */

type Katak = { ref: string; ustun: string; qator: number; matn: string | null; son: number | null; f: string | null };
type Varaq = { nom: string; kataklar: Katak[] };

function oqi(bytes: Uint8Array): { h: HujjatHisobot; varaqlar: Varaq[] } {
  const h = hujjatTekshir(bytes);
  const varaqlar = h.varaqlar.map((v) => ({
    nom: v.nom,
    kataklar: v.kataklar.map((k) => {
      const m = /^([A-Z]+)(\d+)$/.exec(k.ref)!;
      const son = k.matn == null && k.v != null && k.v !== '' && Number.isFinite(Number(k.v)) ? Number(k.v) : null;
      return { ref: k.ref, ustun: m[1], qator: Number(m[2]), matn: k.matn, son, f: k.f };
    }),
  }));
  return { h, varaqlar };
}

/** `re` matnli birinchi qator (varaq ixtiyoriy) — shu qatorning `ustun` dagi soni (null — bo'sh/matn). */
function qatorSon(vs: Varaq[], re: RegExp, ustun: string, varaq?: string): number | null {
  for (const v of vs) {
    if (varaq && v.nom !== varaq) continue;
    const label = v.kataklar.find((k) => k.matn != null && re.test(k.matn));
    if (!label) continue;
    return v.kataklar.find((k) => k.qator === label.qator && k.ustun === ustun)?.son ?? null;
  }
  throw new Error(`QATOR_YOQ ${re}`);
}

function katak(vs: Varaq[], varaq: string, ref: string): Katak | undefined {
  return vs.find((v) => v.nom === varaq)?.kataklar.find((k) => k.ref === ref);
}

/** (2): hamma formula keshidan qayta hisoblanadi; Excel qayta hisoblaganda ham tizim soni chiqadi (yarim tiyin chegarasi). */
function zanjirToza(bytes: Uint8Array): number {
  const r = formulalarniQaytaHisobla(bytes);
  expect(r.xato, 'formula o‘qilmadi').toEqual([]);
  expect(r.farq, 'formula keshdan farq qiladi').toEqual([]);
  return r.soni;
}

/** Pul formulasi ROUND siz ko'paytma/bo'linma bo'lsa Excel qayta hisoblaganda tiyindan kichik «dum» paydo bo'ladi. */
function qatiyFarqlar(bytes: Uint8Array): string[] {
  return formulalarniQaytaHisobla(bytes, { chegara: 1e-6 }).farq;
}

/** (3): «№ X» — hujjat raqami hamma joyda bir xil (jadval «№ п/п» sarlavhasi va forma raqami «ФОРМА № 02» dan tashqari). */
function raqamlar(vs: Varaq[]): Set<string> {
  const s = new Set<string>();
  for (const v of vs) for (const k of v.kataklar) {
    if (!k.matn) continue;
    for (const m of k.matn.matchAll(/№\s*([^\s,);]+)/g)) {
      if (m[1].endsWith(':')) {
        // «№ акта:» yorlig'i — qiymat shu qatorning keyingi katagida.
        const qiymat = v.kataklar.find((x) => x.qator === k.qator && x.ref !== k.ref && x.matn != null && x.ustun > k.ustun);
        if (qiymat?.matn) s.add(qiymat.matn.trim());
        continue;
      }
      if (/^п\/п$/i.test(m[1]) || /ФОРМА\s*№\s*0?2/i.test(k.matn.slice(Math.max(0, (m.index ?? 0) - 7), (m.index ?? 0) + 6)) || /^(2|02)$/.test(m[1])) continue;
      s.add(m[1]);
    }
  }
  return s;
}

const NK = { ТРАНСПОРТ_МАТЕРИАЛ: 5, СКЛАДСКИЕ_МАТЕРИАЛ: 2, СКЛАДСКИЕ_МК: 2, ТРАНСПОРТ_КАБЕЛЬ: 3, ПРОЧИЕ_ПОДРЯДЧИК: 10, ТРАНСПОРТ_ОБОРУД: 4, ЗАГОТ_СКЛАД_ОБОРУД: 1.5, СТРАХОВАНИЕ: 1, РИСК: 0, НДС: 12 };
const yadro = (qatorlar: ReadonlyArray<{ kat: string | null; summa: number | null }>) =>
  hisob(kesimYigish(qatorlar, (x) => x.kat, (x) => x.summa), { koef: NK });

/* ---------- sintetik smeta ---------- */

function tq(id: number, ota_id: number | null, tur: string, hajm: number | null, extra: Partial<T2Qator> = {}): T2Qator {
  return {
    id, obyekt_id: 1, obyekt: 'X', kompaniya_id: 1, ota_id, daraja: 0, tartib: id, tur, kod: 'К' + id, nom: 'ПОЗИЦИЯ ' + id,
    birlik: 'м3', hajm, narx: 1000, summa: null, kat: tur === 'rs' ? 'ЧЕЛ' : tur === 'mat' ? 'МАТ' : null, narx_usul: null, qoshimcha: false, zamena: false,
    d1: null, d2: null, d3: null, xom_qator: id, yangilandi: null, manba_id: null, versiya: 1, raqam: null, norma: null, ...extra,
  } as T2Qator;
}
const th = (qator_id: number, fakt_hajm: number, f2_hajm = 0): T2QatorHolat => ({
  id: qator_id, qator_id, obyekt_id: 1, tur: null, kod: null, nom: null, birlik: null, kat: null, smeta_hajm: null,
  smeta_summa: null, fakt_hajm, fakt_summa: 0, f2_hajm, f2_summa: 0, qoldiq_hajm: null, qoldiq_summa: null,
} as T2QatorHolat);
const ROWS: T2Qator[] = [
  tq(1, null, 'rz', null, { nom: 'РАЗДЕЛ 1' }),
  tq(2, 1, 'bl', 10, { nom: 'РАБОТА А' }),
  tq(3, 2, 'rs', 20, { nom: 'ЗАТРАТЫ ТРУДА', birlik: 'чел.-ч', narx: 25_000.33, norma: 2 }),
  tq(4, 2, 'mat', 7, { nom: 'ПЕСОК', narx: 1234.567, norma: 0.7 }),
  tq(5, 1, 'bl', 3, { nom: 'РАБОТА Б' }),
  tq(6, 5, 'mat', 3, { nom: 'ПЛИТКА', narx: 3333.333, norma: 1 }),
];
const HOLAT = [th(2, 4, 1), th(3, 8, 2), th(4, 3, 1), th(5, 1), th(6, 1)];

let seq = 0;
function nq(p: Partial<NakopitelniyQator> & { tur: NakopitelniyQator['tur'] }): NakopitelniyQator {
  seq++;
  return {
    qator_id: seq, tartib: seq, kod: null, nom: null, birlik: null, kat: null, qoshimcha: false, zamena: false,
    smeta_hajm: null, smeta_narx: null, smeta_summa: null, fakt_hajm: 0, fakt_summa: 0,
    oldingi_hajm: 0, oldingi_summa: 0, joriy_hajm: 0, joriy_summa: 0, joriy_qoralama_summa: 0,
    jami_hajm: 0, jami_summa: 0, f2_mumkin_hajm: 0, qoldiq_hajm: 0, qoldiq_summa: 0,
    jami_baseline_summa: 0, jami_actual_summa: null, narx_variance_summa: 0, bajarilish_foiz: null, ...p,
  } as NakopitelniyQator;
}
const NROWS: NakopitelniyQator[] = [
  nq({ tur: 'rz', nom: 'РАЗДЕЛ 1' }),
  nq({ tur: 'bl', kod: 'Е01', nom: 'РАБОТА А', birlik: 'м3', smeta_hajm: 100 }),
  nq({ tur: 'rs', kat: 'ЧЕЛ', kod: '1-100', nom: 'ЗАТРАТЫ ТРУДА', birlik: 'чел.-ч', smeta_hajm: 200, smeta_narx: 5000.33, smeta_summa: 1_000_066, oldingi_hajm: 60, oldingi_summa: 300_019.8, joriy_hajm: 40, joriy_summa: 200_013.2 }),
  nq({ tur: 'mat', kat: 'МАТ', kod: 'С101', nom: 'ПЕСОК', birlik: 'м3', smeta_hajm: 50, smeta_narx: 12_000.01, smeta_summa: 600_000.5, oldingi_hajm: 10, oldingi_summa: 120_000.1, joriy_hajm: 15, joriy_summa: 180_000.15 }),
];

/* ---------- hujjatlar ---------- */

describe('F-2 (f2)', () => {
  const rows = ROWS.map((r) => (r.id === 6 ? { ...r, narx: null } : r));
  const b = f2Qur(rows, [{ qator_id: 2, f2_mumkin_hajm: 4 }, { qator_id: 3, f2_mumkin_hajm: 8 }, { qator_id: 4, f2_mumkin_hajm: 2.8 }, { qator_id: 5, f2_mumkin_hajm: 1 }, { qator_id: 6, f2_mumkin_hajm: 1 }]);
  const q = f2Qatorlar(b, { ...bosKiritma(), hajm: { 2: '4', 4: '2.8', 5: '1', 6: '1' } });
  const h = f2Hujjat(b, q, { obyektNom: 'ОБЪЕКТ-СИНТЕТИК', davr: '2026-09', raqam: '5', nakrutka: NK, ndsFoiz: 12 });
  const { varaqlar } = oqi(h.bytes);
  const baho = f2Baholash([{ kalit: 'yangi', kesim: kesimYigish(q, (x) => x.kat, (x) => x.summa) }], { koef: NK });

  it('(1) ПРЯМЫЕ / ИТОГО-4 / ВСЕГО = hisob-yadro f2Baholash, tiyinigacha', () => {
    expect(qatorSon(varaqlar, /^ПРЯМЫЕ ЗАТРАТЫ — ВСЕГО$/, 'H', 'Ф-2')).toBe(baho.ustamasiz);
    expect(qatorSon(varaqlar, /^ИТОГО-4/, 'H', 'Ф-2')).toBe(baho.ustamali);
    expect(qatorSon(varaqlar, /^ВСЕГО К ОПЛАТЕ/, 'H', 'Ф-2')).toBe(baho.qqsBilan);
    expect(h.jami).toBe(baho.ustamasiz);
  });
  it('(2) qator → razdel → jami zanjiri', () => { expect(zanjirToza(h.bytes)).toBeGreaterThan(20); });
  it('(3) akt raqami va obyekt ikkala varaqda bir xil', () => {
    expect([...raqamlar(varaqlar)]).toEqual(['5']);
    expect(varaqlar.flatMap((v) => v.kataklar).some((k) => k.matn?.includes('«ОБЪЕКТ-СИНТЕТИК»'))).toBe(true);
    expect(varaqlar.find((v) => v.nom !== 'Ф-2')!.kataklar.some((k) => k.matn === 'ОБЪЕКТ-СИНТЕТИК')).toBe(true);
  });
  it('(5) narxsiz resurs: narx bo‘sh, summa «цена не определена» — 0 emas', () => {
    const v = varaqlar.find((x) => x.nom === 'Ф-2')!;
    const r = v.kataklar.find((k) => k.matn === 'ПЛИТКА')!.qator;
    expect(katak(varaqlar, 'Ф-2', `G${r}`)?.son ?? null).toBeNull();
    expect(katak(varaqlar, 'Ф-2', `H${r}`)?.matn).toBe('цена не определена');
  });
});

describe('Subpudratchi akti (sub_akt)', () => {
  const qatorlar = [{ kod: 'A', nom: 'Работа 1', birlik: 'м3', hajm: 3.333, narx: 1234.567 }, { kod: 'B', nom: 'Работа 2', birlik: 'м2', hajm: 7, narx: 99.99 }];
  const r = subAktHujjat({ subNom: 'СУБ', gcNom: 'ГЕН', obyektNom: 'ОБ', oy: '2026-11', raqam: '7', qqsFoiz: 12, qatorlar });
  const { varaqlar } = oqi(r.bytes);
  const jami = yigindi2Qatiy(qatorlar.map((x) => qatorSumma(x.hajm, x.narx)));
  it('(1) ИТОГО = yigindi2Qatiy(qatorSumma), ВСЕГО = qqsBilan', () => {
    expect(qatorSon(varaqlar, /^ИТОГО без НДС$/, 'G')).toBe(jami);
    expect(qatorSon(varaqlar, /^ВСЕГО с НДС$/, 'G')).toBe(qqsBilan(jami, 12));
  });
  it('(2) qator formulasi ROUND bilan: Excel qayta hisoblaganda ham tiyinsiz dum yo‘q', () => {
    zanjirToza(r.bytes);
    expect(qatiyFarqlar(r.bytes)).toEqual([]);
  });
  it('(3) raqam bitta', () => { expect([...raqamlar(varaqlar)]).toEqual(['7']); });
  it('(5) narxsiz qator: summa bo‘sh, ИТОГО va ВСЕГО ham bo‘sh (0 emas)', () => {
    const u = subAktHujjat({ subNom: 'С', gcNom: 'Г', obyektNom: 'О', oy: '2026-11', raqam: '1', qqsFoiz: 12, qatorlar: [qatorlar[0], { ...qatorlar[1], narx: null }] });
    const vs = oqi(u.bytes).varaqlar;
    expect(qatorSon(vs, /^ИТОГО без НДС$/, 'G')).toBeNull();
    expect(qatorSon(vs, /^ВСЕГО с НДС$/, 'G')).toBeNull();
  });
});

describe('Akt-sverka (akt_sverka)', () => {
  const hujjatlar = [
    { sana: '2026-01-05', hujjat: 'Акт 1', shartnoma_raqam: 'Д-1', dt: 1000.33, kt: 0 },
    { sana: '2026-01-07', hujjat: 'Оплата 1', shartnoma_raqam: 'Д-1', dt: 0, kt: 2000.1 },
    { sana: '2026-01-09', hujjat: 'Акт 2', shartnoma_raqam: 'Д-2', dt: 555.55, kt: 0 },
  ] as never[];
  const r = aktSverkaHujjat({ kompaniya: 'ОРГ', kontragent: 'КОНТР', dan: '2026-01-01', gacha: '2026-01-31', ochilish: 100.1, hujjatlar });
  const { varaqlar } = oqi(r.bytes);
  const s = sverkaQatorlari(100.1, hujjatlar);
  it('(1) oborot va yopilish saldosi = sverkaQatorlari', () => {
    expect(qatorSon(varaqlar, /^Обороты за период$/, 'C')).toBe(s.dt);
    expect(qatorSon(varaqlar, /^Обороты за период$/, 'D')).toBe(s.kt);
    const dt = qatorSon(varaqlar, /^Сальдо конечное на /, 'C')!; const kt = qatorSon(varaqlar, /^Сальдо конечное на /, 'D')!;
    expect(Math.round((dt - kt) * 100) / 100).toBe(s.yopilish);
  });
  it('(2) zanjir', () => { zanjirToza(r.bytes); expect(qatiyFarqlar(r.bytes)).toEqual([]); });
  it('(3) tomonlar nomi hamma joyda bir xil', () => {
    const m = varaqlar[0].kataklar.map((k) => k.matn ?? '').join('\n');
    expect(m).toContain('между ОРГ и КОНТР'); expect(m).toContain('От ОРГ'); expect(m).toContain('От КОНТР');
  });
});

describe('Naryad (naryad)', () => {
  const nqq = (o: Partial<NaryadQator>): NaryadQator => ({
    id: 1, qator_id: 10, tartib: 1, kod: 'К1', nom: 'Кладка', birlik: 'м3', hajm: 10.333, norma_chel_soat: 50, smeta_mehnat_birlik: 800.77, usta_narx: 600.55,
    kat: 'ЧЕЛ', usta_birlik: null, koef: null, usta_narx_birlik: null, smeta_kat_birlik: null,
    bajarilgan_hajm: null, qabul_hajm: 10.333, fakt_boshida: 2, fakt_delta: null, fakt_yozilgan: null, ...o,
  } as NaryadQator);
  const n = { id: 1, obyekt_id: 1, raqam: 'Н-1', davr_dan: '2026-11-01', davr_gacha: '2026-11-30', usta_nom: 'УСТА', brigada: 'БР', holat: 'qabul', izoh: null,
    versiya: 1, fakt_operation_id: 'x', fakt_holat: null, fakt_akt_id: null, xarajat_id: null, xarajat_summa: null, yaratildi: '2026-11-01',
    qatorlar: [nqq({}), nqq({ id: 2, tartib: 2, usta_narx: null, nom: 'Окна' })] } as unknown as Naryad;
  const r = naryadHujjat(n, { obyektNom: 'ОБ' });
  const { varaqlar, h } = oqi(r.bytes);
  it('(1) ИТОГО «Сумма к оплате» = naryadJami.ustaSumma', () => {
    expect(qatorSon(varaqlar, /^ИТОГО$/, 'H')).toBe(naryadJami(n.qatorlar, 'amalda').ustaSumma);
  });
  it('(2) zanjir', () => { zanjirToza(r.bytes); });
  it('(3) hujjat rus tilida: holat nomi ham ruscha', () => {
    expect(h.matnlar.join('\n')).toContain('Состояние: принят (прораб)');
    expect(h.matnlar.join('\n')).not.toMatch(/Qabul qilindi/);
  });
  it('(5) narxsiz qator: summa bo‘sh', () => {
    const r2 = varaqlar[0].kataklar.find((k) => k.matn === 'ОКНА' || k.matn === 'Окна')!.qator;
    const c = katak(varaqlar, varaqlar[0].nom, `H${r2}`);
    expect(c?.son ?? null).toBeNull();
  });
});

describe('Ish haqi vedomosti (ish_haqi_vedomost)', () => {
  const hr = (o: Partial<HrKpiQator>): HrKpiQator => ({
    kadr_id: 1, ism: 'А', lavozim: null, rol: 'prorab', grafik: 5, sxema_id: null, sxema: null, f2_foiz: null, f2_baza: null, f2_rejim: null,
    norma_kun: 21, norma_soat: 168, kun_ishlagan: 10, kun_kelmadi: 0, kun_otpusk: 0, kun_kasal: 0, kun_otgul: 0, tabel_holat: 'tasdiqlangan', baza_turi: 'oylik', baza_summa: 2100000, baza: 1000000.47,
    kpi_f2: 300000.11, f2_summa: 15000000, f2_soni: 2, f2_nomalum_soni: 0, aktlar: [], bonus: 100000, jarima: 50000, tuzatmalar: [], tuzatma_kutilmoqda: 0,
    hisoblangan: 1350000.58, ndfl_foiz: 12, inps_foiz: 0.1, ndfl: 162000.07, inps: 1350, sof: 1186650.51, toliq: true, ogohlantirish: [], ...o,
  } as HrKpiQator);
  const qs = [hr({}), hr({ kadr_id: 2, ism: 'Б', baza: null, hisoblangan: null, ndfl: null, inps: null, sof: null, toliq: false })];
  it('(1)(2)(5) ИТОГО = kpiJamlari; noma’lum xodim — bo‘sh katak', async () => {
    const r = await ishHaqiVedomosti(qs, { kompaniya: 'К', oy: '2026-11', tasdiqlangan: true });
    const { varaqlar } = oqi(r.bytes);
    const j = kpiJamlari(qs);
    expect(qatorSon(varaqlar, /^ИТОГО$/, 'K')).toBe(j.hisoblangan);
    expect(qatorSon(varaqlar, /^ИТОГО$/, 'N')).toBe(j.sof);
    zanjirToza(r.bytes);
    const rb = varaqlar[0].kataklar.find((k) => k.matn === 'Б')!.qator;
    expect(katak(varaqlar, varaqlar[0].nom, `K${rb}`)?.son ?? null).toBeNull();
  });
});

describe('Loyiha–smeta–fakt solishtirma (loyiha_smeta_fakt)', () => {
  const fr = (o: Partial<FarqQator>): FarqQator => ({ tur: 'hajm_farqi', varaq: 'КР-5', miqdorId: 1, qatorId: 2, nom: 'Бетон', birlik: 'м3', loyiha: 12, smeta: 10, fakt: null, farq: 2, pulQQSsiz: 2000.33, pulQQSbilan: qqsBilan(2000.33, 12),
    narxsiz: false, qaror: null, qarorEskirgan: false, izoh: [], ...o } as FarqQator);
  const frs = [fr({}), fr({ tur: 'loyihada_bor_smetada_yoq', qatorId: null, nom: 'Новая', smeta: null, farq: 3, pulQQSsiz: null, pulQQSbilan: null, narxsiz: true })];
  const r = solishtirmaHujjatXlsx(frs, farqJami(frs), { obyektNomi: 'ОБ', sana: '2026-11-12', qqsFoiz: 12 });
  const { varaqlar } = oqi(r.bytes);
  it('(2) «с НДС» formulasi qatordagi qqsBilan bilan bir xil', () => { zanjirToza(r.bytes); expect(qatiyFarqlar(r.bytes)).toEqual([]); });
  it('(5) narxsiz qator: pul bo‘sh', () => {
    const rn = varaqlar[0].kataklar.find((k) => k.matn === 'НОВАЯ')!.qator;
    expect(katak(varaqlar, varaqlar[0].nom, `I${rn}`)?.son ?? null).toBeNull();
    expect(katak(varaqlar, varaqlar[0].nom, `J${rn}`)?.son ?? null).toBeNull();
  });
});

describe('Takliflar solishtirma (taklif_solishtirma)', () => {
  const k = { raqam: '8', sana: '2026-12-05', obyekt: 'ОБ', mavzu: 'Кровля', golib: 'Б',
    takliflar: [{ ishtirokchi: 'А', summa: 120_000_000.55 }, { ishtirokchi: 'Б', summa: 100_000_000.1 }, { ishtirokchi: 'В', summa: null }] };
  const r = (shablonYoz as unknown as (t: string, k: unknown) => { bytes: Uint8Array })('taklif_solishtirma', k);
  const { varaqlar } = oqi(r.bytes);
  it('(1) summalar kiritilgandek, chetlanish = chetlanishFoiz(takliflarMinimumi); (5) summasiz taklif bo‘sh', () => {
    const min = takliflarMinimumi(k.takliflar);
    const v = varaqlar[0];
    const qatorOf = (nom: string) => v.kataklar.find((x) => x.matn === nom || x.matn === nom.toUpperCase())!.qator;
    const sonlar = (r0: number) => v.kataklar.filter((x) => x.qator === r0 && x.son != null).map((x) => x.son);
    expect(sonlar(qatorOf('А'))).toContain(120_000_000.55);
    expect(sonlar(qatorOf('А'))).toContain(chetlanishFoiz(120_000_000.55, min));
    expect(sonlar(qatorOf('В')).filter((x) => x !== 3)).toEqual([]);
    zanjirToza(r.bytes);
  });
});

describe('M-29 (m29)', () => {
  const n = m29Hisobla({ smeta: [
    { id: 1, ota_id: null, tur: 'rz', kod: null, nom: 'Р1', birlik: null, hajm: null, narx: null, kat: null },
    { id: 2, ota_id: 1, tur: 'bl', kod: 'Е6', nom: 'ФУНД', birlik: '100 М3', hajm: 2, narx: null, kat: null },
    { id: 3, ota_id: 2, tur: 'mat', kod: '12', nom: 'БЕТОН', birlik: 'М3', hajm: 203, narx: 800_000.3, norma: 101.5, kat: 'МАТ' },
    { id: 4, ota_id: 2, tur: 'mat', kod: '13', nom: 'ВОДА', birlik: 'М3', hajm: 0.4, narx: 5_000, norma: 0.2, kat: 'МАТ' },
  ] as never, f2: [{ qator_id: 2, oy: '2026-09-01', hajm: 0.3, akt_holat: 'tasdiqlangan' }] as never,
  sklad: [{ operatsiya: 'prixod', sana: '2026-09-01', nomi: 'БЕТОН', birligi: 'М3', obyomi: 100 }, { operatsiya: 'rasxod', sana: '2026-09-15', nomi: 'БЕТОН', birligi: 'М3', obyomi: 31 }] as never }, '2026-09');
  const r = m29Hujjat(n, { obyektNom: 'ОБ', pudratchi: 'П' });
  const { varaqlar } = oqi(r.bytes);
  it('(2) zanjir; (5) skladda yo‘q material — fakt bo‘sh (0 emas)', () => {
    zanjirToza(r.bytes);
    const v = varaqlar[0];
    const rv = v.kataklar.find((k) => k.matn === 'ВОДА')!.qator;
    const sonlar = v.kataklar.filter((k) => k.qator === rv && k.son != null).map((k) => k.son);
    expect(sonlar).not.toContain(0);
  });
});

describe('Nakopitelniy (nakopitelniy)', () => {
  const r = nakopitelniyVedomostHujjat(NROWS, { obyektNom: 'ОБ', davr: '2026-09-01', ndsFoiz: 12, nakrutka: NK } as never);
  const { varaqlar } = oqi(r.bytes);
  const barg = NROWS.filter((q) => q.tur !== 'rz' && q.tur !== 'bl');
  it('(1) «за отчетный период» podvali = hisob-yadro (joriy summalar kesimi)', () => {
    const y = yadro(barg.map((q) => ({ kat: q.kat, summa: q.joriy_summa })));
    expect(qatorSon(varaqlar, /^ПРЯМЫЕ ЗАТРАТЫ — ВСЕГО$/, 'M')).toBe(y.ustamasiz);
    expect(qatorSon(varaqlar, /^ИТОГО-4/, 'M')).toBe(y.ustamali);
    expect(qatorSon(varaqlar, /^ВСЕГО К ОПЛАТЕ/, 'M')).toBe(y.qqsBilan);
    const ys = yadro(barg.map((q) => ({ kat: q.kat, summa: q.smeta_summa })));
    expect(qatorSon(varaqlar, /^ВСЕГО К ОПЛАТЕ/, 'G')).toBe(ys.qqsBilan);
  });
  it('(2) zanjir', () => { expect(zanjirToza(r.bytes)).toBeGreaterThan(50); });
});

describe('Ostatka (ostatka)', () => {
  const m = ostatkaHujjatModeli(ROWS, HOLAT);
  const r = ostatkaHujjatXlsx(m, { obyektNomi: 'ОБ', sana: '2026-09-25', nakrutka: NK } as never);
  const { varaqlar } = oqi(r.bytes);
  it('(1) ВСЕГО К ОПЛАТЕ = hisob-yadro (barglar kesimi) = qatorlar «к оплате» yig‘indisi', () => {
    const barglar = m.qatorlar.filter((q) => q.tur === 'barg').map((q) => ({ kat: (q as { kat?: string | null }).kat ?? null, summa: q.summa }));
    const y = yadro(barglar);
    expect(qatorSon(varaqlar, /^ВСЕГО К ОПЛАТЕ/, 'I')).toBe(y.qqsBilan);
    expect(r.kOplataVsego).toBe(y.qqsBilan);
    expect(qatorSon(varaqlar, /^ВСЕГО ОСТАТОК РАБОТ/, 'K')).toBe(y.qqsBilan);
  });
  it('(2) zanjir', () => { zanjirToza(r.bytes); });
});

describe('Slichitelniy (slichitelniy)', () => {
  const r = slichitelniyHujjatXlsx(slichitelniyModeli(ROWS, HOLAT), { obyektNomi: 'ОБ', sana: '2026-09-25', nakrutka: NK } as never);
  it('(2) zanjir (ikki varaq, varaqlararo havolalar bilan)', () => { expect(zanjirToza(r.bytes)).toBeGreaterThan(100); });
});

describe('Forma-3 (forma3)', () => {
  const MANBA = { nakopitelniy: [{ obyekt_id: 1, obyektNom: 'ОБ', qatorlar: NROWS }], f2Oylik: [
    { obyekt_id: 1, qator_id: 3, oy: '2026-08', summa: 300_019.8 }, { obyekt_id: 1, qator_id: 3, oy: '2026-09', summa: 200_013.2 }, { obyekt_id: 1, qator_id: 4, oy: '2026-09', summa: 180_000.15 }] } as unknown as Forma3Manba;
  const r = forma3Hujjat(MANBA, { davr: '2026-09', nakrutka: NK, obyektNom: 'ОБ' } as never);
  const { varaqlar } = oqi(r.bytes);
  it('(1) «за отчетный месяц» ИТОГО К ОПЛАТЕ = hisob-yadro (oy F2 summalari kesimi); boshidan — barcha tasdiqlangan F2', () => {
    const oy = yadro([{ kat: 'ЧЕЛ', summa: 200_013.2 }, { kat: 'МАТ', summa: 180_000.15 }]);
    const bosh = yadro([{ kat: 'ЧЕЛ', summa: 500_033 }, { kat: 'МАТ', summa: 180_000.15 }]);
    expect(qatorSon(varaqlar, /^ИТОГО К ОПЛАТЕ \(С УЧЕТОМ НДС\)$/, 'P')).toBe(oy.qqsBilan);
    expect(qatorSon(varaqlar, /^ИТОГО К ОПЛАТЕ \(С УЧЕТОМ НДС\)$/, 'J')).toBe(bosh.qqsBilan);
    // Nakopitelniy «за период» bilan bir xil son (ikki hujjat — bitta haqiqat).
    const nak = oqi(nakopitelniyVedomostHujjat(NROWS, { obyektNom: 'ОБ', davr: '2026-09-01', ndsFoiz: 12, nakrutka: NK } as never).bytes).varaqlar;
    expect(qatorSon(nak, /^ВСЕГО К ОПЛАТЕ/, 'M')).toBe(oy.qqsBilan);
  });
  it('(2) zanjir: SUMIFS manba varag‘idan', () => { zanjirToza(r.bytes); });
});

describe('Shablon hujjatlari (lab_protokol, akt_osvidetelstvovaniya, predpisaniya, soprovod_xat, yakuniy_qabul, nuqson_dalolatnoma, namuna_akti)', () => {
  const K: Record<string, Record<string, unknown>> = {
    lab_protokol: { raqam: 'Л-11', sana: '2026-11-04', obyekt: 'ОБ-1', laboratoriya: 'ЛАБ', sinovTuri: 'Прочность', normativ: 'ГОСТ', xulosa: 'Соответствует',
      korsatkichlar: [{ nom: 'Прочность', birlik: 'МПа', talab: '≥ 25', natija: null, xulosa: 'соотв.' }] },
    akt_osvidetelstvovaniya: { raqam: 'А-12', sana: '2026-11-04', obyekt: 'ОБ-1', ishNomi: 'Армирование', loyiha: 'КЖ', ishTavsifi: 'Выполнено', xulosa: 'Разрешается' },
    predpisaniya: { raqam: 'П-13', sana: '2026-11-04', obyekt: 'ОБ-1', pudratchi: 'ПОДР', muddat: '2026-11-10', normativ: 'ШНК', nuqsonlar: [{ matn: 'Защитный слой', joy: null }] },
    soprovod_xat: { raqam: 'С-14', sana: '2026-11-04', qabulQiluvchi: 'ЗАК', mavzu: 'Передача', ilovalar: [{ nom: 'АОСР', varaqlar: null }] },
    yakuniy_qabul: { raqam: 'Я-15', sana: '2026-12-05', obyekt: 'ОБ-1', zakazchik: 'ЗАК', pudratchi: 'ПОДР', shartnoma: 'Д-1', ishBoshlanishi: '2026-01-10', ishTugashi: '2026-11-30',
      komissiya: [{ nom: 'Член 1', lavozim: 'Председатель', tashkilot: 'ЗАК' }], qabulQarori: 'qabul' },
    nuqson_dalolatnoma: { raqam: 'Н-16', sana: '2026-12-05', obyekt: 'ОБ-1', pudratchi: 'ПОДР', muddat: '2026-12-20', nuqsonlar: [{ matn: 'Трещины', joy: null }] },
    namuna_akti: { raqam: 'О-17', sana: '2026-12-05', obyekt: 'ОБ-1', laboratoriya: 'ЛАБ', konstruksiya: 'Плита', marka: 'B25', normativ: 'ГОСТ', yetkazuvchi: 'БСЗ', betonHajmi: null,
      namunalar: [{ seriya: '1', soni: 6, joy: 'ось 2' }] },
  };
  const yoz = shablonYoz as unknown as (t: string, k: unknown) => { bytes: Uint8Array; faylNomi: string };
  for (const [tur, k] of Object.entries(K)) {
    it(`${tur}: (3) raqam va sana bitta manbadan, hujjat va fayl nomida bir xil; (5) bo‘sh qiymat — «null»/0 emas`, () => {
      const r = yoz(tur, k);
      const { h, varaqlar } = oqi(r.bytes);
      const hammasi = h.matnlar.join('\n');
      expect([...raqamlar(varaqlar)].filter((x) => x !== '1')).toEqual([String(k.raqam)]);
      const sanaRu = String(k.sana).split('-').reverse().join('.');
      expect(hammasi).toContain(sanaRu);
      expect(r.faylNomi).toContain(String(k.sana));
      expect(h.taqiqlangan.filter((x) => x.qoida === 'JS qiymat')).toEqual([]);
      zanjirToza(r.bytes);
    });
  }
});

describe('Ikkinchi formula: yadro helperiga almashtirilgan joylar (natija o‘zgarmaydi)', () => {
  it('nakopitelniyJamilar: jami = qosh(oldingi, joriy) — float dumi yo‘q', async () => {
    const { nakopitelniyJamilar } = await import('../nakopitelniy-vedomost-export');
    const j = nakopitelniyJamilar([
      nq({ tur: 'mat', kat: 'МАТ', smeta_summa: 1, oldingi_summa: 0.05, joriy_summa: 0.35 }),
    ]);
    expect(j.jami).toBe(0.4); // xom «0.05 + 0.35» = 0.39999999999999997 edi
    expect(j.qoldiq).toBe(0.6);
  });
});

/**
 * EGASI UCHUN (o'zgartirilmadi — foydalanuvchi ko'radigan son o'zgaradi): F-3 «jami» rejimi (real shartnoma F-3, гр.6)
 * QQS siz = yaxlit2(S / (1 + st/100)) — float bo'linma; yadro qqsAjrat2 aniq bo'linma. Farq qiladigan sintetik kirish: S = 2,38, st = 12 %.
 */
describe('EGASI UCHUN: F-3 jami rejimi QQS ajratish (forma3-export.ts:1561)', () => {
  it('S = 2,38 / 12 %: hujjat formulasi 2,12, yadro qqsAjrat2 2,13', async () => {
    const { qqsAjrat2, yaxlit2 } = await import('../hisob-yadro');
    expect(yaxlit2(2.38 / (1 + 12 / 100))).toBe(2.12);
    expect(qqsAjrat2(2.38, 12)).toBe(2.13);
  });
});

describe('Ombor/ta’minot hujjatlari (m4, m11, m15, buyurtma, spisaniya_akti, zayavka): formula zanjiri katakma-katak', () => {
  it('har tur: formula keshdan qayta hisoblanadi (1e-6), raqam/sana yozuvdan, narxsiz qator — bo‘sh va jami noma’lum', async () => {
    const { m4Modeli, chiqimModeli, buyurtmaModeli, zayavkaModeli, spisaniyaAktiModeli } = await import('../ombor-hujjat/model');
    const { ombordaHujjatXlsx } = await import('../ombor-hujjat/eksport');
    const y = (id: number, narx: number | null) => ({ id, sana: '2026-03-05', nomi: 'Sinov material', birligi: 'kg', obyomi: 10.5, postavshik: 'Sinov MChJ', qabul_qiluvchi: 'Sinov brigada', qabul_turi: 'brigada', izoh: null, narx });
    const K = { obyektNom: 'Sinov obyekt', qqsFoiz: 12, omborNom: 'Sinov ombor' };
    const z = { id: 5, obyekt: 'Sinov obyekt', nomi: 'Sinov material', miqdor: 40, birligi: 't', kerak_sana: '2026-03-20', izoh: null, sana: '2026-03-01', kim: 'Sinov' };
    const modellar = [
      m4Modeli([y(11, 1234.56), y(12, null)], K), chiqimModeli('m11', [y(21, 55.1)], K), chiqimModeli('m15', [y(22, 55.1)], K),
      buyurtmaModeli({ ...z, xarid: { id: 9, yetkazuvchi: 'Sinov MChJ', narx: 1500.5, qqs_foiz: 12, sana: '2026-03-02' } }, K), zayavkaModeli(z, K),
      spisaniyaAktiModeli({ id: 3, davr: '2026-02', tuzildi: '2026-02-28T09:00:00Z', holat: 'qabul_qilindi', m29_hujjat_id: null, qatorlar: [{ nomi: 'Sinov material', birligi: 'kg', miqdor: 2, norma: null }], norma_ortiq: [], pto_sabablar: [] } as never, { obyektNom: 'Sinov obyekt' }),
    ];
    for (const m of modellar) {
      const { bytes } = ombordaHujjatXlsx(m);
      const r = formulalarniQaytaHisobla(bytes, { chegara: 1e-6 });
      expect(r.xato, m.tur).toEqual([]);
      expect(r.farq, m.tur).toEqual([]);
      expect(String(m.raqam), m.tur).toMatch(/\d/);
    }
    expect(modellar[0].summaJami, 'narxsiz qator bor: jami noma’lum, 0 emas').toBeNull();
  });
});
