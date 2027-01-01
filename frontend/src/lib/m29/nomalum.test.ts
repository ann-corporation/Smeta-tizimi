/** M-29: noma'lum norma / narx / miqdor hech qayerda songa aylanmaydi. Kutilgan sonlar qo'lda hisoblangan; ma'lumot sintetik. */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { m29EngKopChetlanish, m29MaterialNisbat, m29Xulosa } from '../m29-korinish';
import { m29ChiqimTaklifi } from '../../api/t2-m29';
import { meyorChiqim } from '../maydon-bugun/model';
import { materialSolishtir, solishtiruvKirishiQur } from '../material-solishtiruv';
import { m29Hujjat } from './export';
import { m29Hisobla, type M29F2Qator, type M29Kirish, type M29Natija, type M29SkladQator, type M29SmetaQator } from './index';
import { m29IshKesimi } from './ishlar';
import { m29OyXulosa } from './svod';
import { m29SvodHujjat } from './svod-export';

const bl = (id: number, hajm: number | null = 10): M29SmetaQator => ({ id, ota_id: null, tur: 'bl', kod: `Е${id}-1`, nom: `ИШ ${id}`, birlik: 'М3', hajm, narx: null, kat: null });
const mat = (id: number, ota: number, nom: string, x: Partial<M29SmetaQator> = {}): M29SmetaQator => ({ id, ota_id: ota, tur: 'mat', kod: `С${id}-1`, nom, birlik: 'Т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ', ...x });
const normasiz = (id: number, ota: number, nom: string) => mat(id, ota, nom, { norma: null, hajm: null });
const f2 = (qator_id: number, oy: string, hajm: number, akt_id = 7): M29F2Qator => ({ qator_id, oy: `${oy}-01`, hajm, akt_holat: 'tasdiqlangan', akt_id });
const sk = (tur: 'prixod' | 'rasxod', sana: string, nomi: string, obyomi: number | null): M29SkladQator => ({ operatsiya: tur, sana, nomi, birligi: 'Т', obyomi });
const topM = (n: M29Natija, nom: string) => n.guruhlar.flatMap((g) => g.materiallar).find((m) => m.nom === nom)!;
const turlar = (n: M29Natija) => n.diqqat.map((d) => d.tur);

const oqi = (bytes: Uint8Array) => {
  const v = hujjatTekshir(bytes, { ruxsat: [/^Obj$/] }).varaqlar[0];
  const qator = (nom: string) => v.kataklar.find((x) => x.matn?.trim().startsWith(nom))!.ref.replace(/^[A-Z]+/, '');
  const ustun = (s: string, i = 0) => v.kataklar.filter((x) => x.matn === s)[i]!.ref.replace(/\d+$/, '');
  return { v, qator, ustun, kat: (c: string, r: string) => v.kataklar.find((x) => x.ref === c + r) };
};
const bosh = (x: { v?: string | null; matn?: string | null } | undefined) => (x?.v ?? x?.matn ?? '') === '';
/** Excel qayta hisoblaganda ham noma'lum — bo'sh (0 yoki qisman son emas). */
const excelToza = (bytes: Uint8Array) => { const r = formulalarniQaytaHisobla(bytes, { boshQatiy: true }); expect(r.xato).toEqual([]); expect(r.farq).toEqual([]); };

describe('1. norma noma’lum — 0 ham, «normadan oshgan» ham emas', () => {
  // Ish hajmi 5, material normasi yo'q, chiqim 9.
  const K1: M29Kirish = { smeta: [bl(1, null), normasiz(2, 1, 'ГЕРМЕТИК')], f2: [f2(1, '2026-09', 5)], sklad: [sk('rasxod', '2026-09-10', 'ГЕРМЕТИК', 9)], sabablar: [] };
  // ЦЕМЕНТ: 1-ish 5 × 2 = 10 (ma'lum) + 3-ish 4 × ? ; chiqim 60.
  const K2: M29Kirish = { smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ'), bl(3, null), normasiz(4, 3, 'ЦЕМЕНТ')], f2: [f2(1, '2026-09', 5), f2(3, '2026-09', 4)], sklad: [sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 60)], sabablar: [] };

  it('butunlay noma’lum: norma null, farq null; xulosa «normadan oshgan» demaydi', () => {
    const n = m29Hisobla(K1, '2026-09'), m = topM(n, 'ГЕРМЕТИК');
    expect(m).toMatchObject({ normaOy: null, normaJami: null, faktOy: 9, faktJami: 9, farqOy: null, farqJami: null, farqSummaJami: null });
    expect(m.normaMalumJami).toBe(0);
    expect(m.ishlar[0]).toMatchObject({ normaOy: null, normaJami: null, hajmJami: 5 });
    expect(m29MaterialNisbat(m)).toMatchObject({ holat: 'normaNomalum', foiz: null, farqFoiz: null });
    expect(m29Xulosa(n)).toMatchObject({ materialSoni: 1, ortiqchaSoni: 0, normasizSoni: 0, normaNomalumSoni: 1 });
    expect(turlar(n)).toEqual(['NORMA_YOQ']);
    expect(n.guruhlar[0].normaSummaJami).toBeNull();
  });
  it('qisman ma’lum: 10 + noma’lum, chiqim 60 — 600% va «eng ko‘p chetlanish» yo‘q', () => {
    const n = m29Hisobla(K2, '2026-09'), m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: null, normaJami: null, normaMalumOy: 10, normaMalumJami: 10, faktJami: 60, farqJami: null });
    expect(m29MaterialNisbat(m).foiz).toBeNull();
    expect(m29EngKopChetlanish(n)).toEqual([]);
    expect(m29Xulosa(n).ortiqchaSoni).toBe(0);
  });
  it('noma’lum ish faqat avgustda bo‘lsa — sentabr normasi ma’lum, boshidan beri noma’lum', () => {
    const m = topM(m29Hisobla({ ...K2, f2: [f2(1, '2026-09', 5, 8), f2(3, '2026-08', 4, 6)] }, '2026-09'), 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: 10, normaJami: null, normaMalumJami: 10, farqOy: 50, farqJami: null });
  });
  it('Excel: material, ish va oldingi oy ustuni bo‘sh — formula ham 0 yoki 10 chiqarmaydi', () => {
    for (const k of [K1, { ...K2, f2: [...K2.f2, f2(3, '2026-08', 2, 6)] }]) {
      const n = m29Hisobla(k, '2026-09');
      const nom = k === K1 ? 'ГЕРМЕТИК' : 'ЦЕМЕНТ';
      const b = m29Hujjat(n, { obyektNom: 'Obj', oldingiOylar: k === K1 ? [] : [{ oy: '2026-08', natija: m29Hisobla(k, '2026-08') }] }).bytes;
      const { qator, v, kat } = oqi(b), r = qator(nom);
      const normaUstunlari = v.kataklar.filter((x) => x.matn === 'Расход по норме').map((x) => x.ref.replace(/\d+$/, ''));
      expect(normaUstunlari).toHaveLength(k === K1 ? 2 : 3);
      for (const c of normaUstunlari) expect(bosh(kat(c, r)), `${c}${r}`).toBe(true);
      excelToza(b);
    }
  });
  it('svod: norma noma’lum — alohida soni, «fakt noma’lum» ga aralashmaydi', () => {
    const n = m29Hisobla(K1, '2026-09'), x = m29OyXulosa(n, K1, null);
    expect(x).toMatchObject({ materialSoni: 1, normaYoqSoni: 1, faktYoqSoni: 0, ortiqchaSoni: 0, sababsizSoni: 0, ortiqchaOy: null, tejashOy: null, ortiqchaJami: null, tejashJami: null }); // yagona material noma'lum: 0 emas
    const t = hujjatTekshir(m29SvodHujjat([{ obyekt: 'Obj', x }], { kompaniya: 'Obj', davr: '2026-09' }).bytes, { ruxsat: [/^Obj$/i] });
    expect(t.matnlar.join('|')).toMatch(/Материалов без нормы расхода: 1/);
  });
  it('ishlar kesimi: norma noma’lum ishda null', () => {
    const g = m29IshKesimi(m29Hisobla(K1, '2026-09'), []);
    expect(g[0].materiallar[0]).toMatchObject({ normaOy: null, normaJami: null, normaNomalum: true, oy: { fakt: null, farq: null } });
  });
  it('chiqim taklifi: ma’lum qismi taklif qilinadi va «norma to‘liq emas» belgisi bor', () => {
    expect(m29ChiqimTaklifi(topM(m29Hisobla(K2, '2026-09'), 'ЦЕМЕНТ') ? [topM(m29Hisobla({ ...K2, sklad: [] }, '2026-09'), 'ЦЕМЕНТ')] : [])).toEqual([
      { nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 10, normaChala: true, qatorlar: [{ qator_id: 2 }, { qator_id: 4 }] }]);
  });
  it('me’yor-chiqim va material solishtiruvda ham noma’lum', () => {
    const q = meyorChiqim({ smeta: K1.smeta, sklad: K1.sklad, davr: '2026-09', ishlar: [{ qator_id: 1, kod: null, nom: 'ИШ 1', birlik: 'М3', smeta_hajm: null, fakt_hajm: 5, qoldiq_hajm: null }] as never });
    expect(q[0]).toMatchObject({ norma: null, chiqim: 9, farq: null, ortiqcha: false });
    const s = materialSolishtir(solishtiruvKirishiQur({ norma: [{ nom: 'Qum', birlik: 'т', normaJami: 3 }, { nom: 'QUM', birlik: 'т', normaJami: null }], sklad: [], izi: [] }));
    expect(s[0].norma).toBeNull();
  });
});

describe('2. Excel jami: noma’lum qism bo‘lsa formula ham son chiqarmaydi', () => {
  // ЦЕМЕНТ: norma 10, chiqim 13, narx 100 → +300. ПЕСОК: norma 5 × 1 = 5, chiqim 8, narxi yo'q → summa noma'lum. ВОДА: chiqim yozilmagan (jamiga kerak emas).
  const smeta = [bl(1), mat(2, 1, 'ЦЕМЕНТ'), mat(3, 1, 'ПЕСОК', { norma: 1, narx: null }), mat(4, 1, 'ВОДА', { norma: 1 })];
  const F = [f2(1, '2026-09', 5)];
  const C = [sk('rasxod', '2026-09-10', 'ЦЕМЕНТ', 13), sk('rasxod', '2026-09-10', 'ПЕСОК', 8)];
  it('narxsiz og‘ish bor: guruh va ВСЕГО bo‘sh, izohda aytiladi', () => {
    const n = m29Hisobla({ smeta, f2: F, sklad: C }, '2026-09');
    expect(n.jami.farqSummaJami).toBeNull();
    const b = m29Hujjat(n, { obyektNom: 'Obj' }).bytes, { v, qator, ustun, kat } = oqi(b), c = ustun('Сумма отклонения, сум');
    expect(bosh(kat(c, qator('ИТОГО ПО ГРУППЕ')))).toBe(true); expect(bosh(kat(c, qator('ВСЕГО')))).toBe(true);
    expect(v.kataklar.some((x) => /Общая сумма отклонения не определена.*: 1/.test(x.matn ?? ''))).toBe(true);
    excelToza(b);
  });
  it('hammasi ma’lum (chiqimi yo‘q material xalaqit bermaydi): 300', () => {
    const n = m29Hisobla({ smeta, f2: F, sklad: C.slice(0, 1) }, '2026-09');
    const b = m29Hujjat(n, { obyektNom: 'Obj' }).bytes, { qator, ustun, kat } = oqi(b), c = ustun('Сумма отклонения, сум');
    expect(Number(kat(c, qator('ВСЕГО'))?.v)).toBe(300);
    excelToza(b);
  });
});

describe('9. F-2 tuzatish oyi — ortiqcha sarf emas', () => {
  // Avgust: ish 5 → norma 10, chiqim 6. Sentabr: ish −2 → norma −4, chiqim yo'q. Boshidan: 6 − 6 = 0.
  const k: M29Kirish = { smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ')], f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-09', -2, 8)], sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 6)], sabablar: [] };
  it('oy farqi — oldingi davr tuzatmasi; sabab so‘ralmaydi', () => {
    const n = m29Hisobla(k, '2026-09'), m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: -4, farqOy: null, farqSummaOy: null, tuzatishOy: 4, normaJami: 6, faktJami: 6, farqJami: 0 });
    expect(turlar(n)).not.toContain('SABAB_YOQ'); expect(turlar(n)).not.toContain('PERERASXOD');
    expect(n.jami).toMatchObject({ ortiqchaOy: 0, tejashOy: 0 });
  });
  it('kompaniya svodi shu qoidada', () => {
    expect(m29OyXulosa(m29Hisobla(k, '2026-09'), k, null)).toMatchObject({ ortiqchaOy: 0, ortiqchaSoni: 0, sababsizSoni: 0, faktYoqSoni: 0, narxsizSoni: 0, tuzatishSoni: 1 });
  });
  it('Excel: oy farqi bo‘sh, sabab ustunida «корректировка прошлых периодов»', () => {
    const b = m29Hujjat(m29Hisobla(k, '2026-09'), { obyektNom: 'Obj' }).bytes, { qator, ustun, kat } = oqi(b), r = qator('ЦЕМЕНТ');
    expect(bosh(kat(ustun('Отклонение (+ перерасход, − экономия)'), r))).toBe(true);
    expect(kat(ustun('Причина отклонения'), r)?.matn).toMatch(/корректировка прошлых периодов/i);
    excelToza(b);
  });
  it('tuzatish oyida chiqim yozilgan bo‘lsa — oddiy hisob (chiqim 1, norma −4 → 5)', () => {
    const m = topM(m29Hisobla({ ...k, sklad: [...k.sklad, sk('rasxod', '2026-09-05', 'ЦЕМЕНТ', 1)] }, '2026-09'), 'ЦЕМЕНТ');
    expect(m).toMatchObject({ farqOy: 5 }); expect(m.tuzatishOy ?? null).toBeNull();
  });
  it('tuzatishdan keyin boshidan beri ortiqcha qolsa — u ko‘rinadi va sabab so‘raladi', () => {
    const n = m29Hisobla({ ...k, sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 9)] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ farqOy: null, farqJami: 3 }); expect(turlar(n)).toEqual(expect.arrayContaining(['PERERASXOD', 'SABAB_YOQ']));
  });
});

describe('10. miqdorsiz chiqim yozuvi jim tashlanmaydi', () => {
  const asos = { smeta: [bl(1), mat(2, 1, 'ЦЕМЕНТ')], f2: [f2(1, '2026-09', 5)] };
  it('6 + miqdorsiz = noma’lum (6 emas), diqqatda; qoldiq ham noma’lum', () => {
    const n = m29Hisobla({ ...asos, sklad: [sk('prixod', '2026-09-01', 'ЦЕМЕНТ', 40), sk('rasxod', '2026-09-10', 'ЦЕМЕНТ', 6), sk('rasxod', '2026-09-12', 'ЦЕМЕНТ', null)] }, '2026-09');
    const m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ faktOy: null, faktJami: null, faktMalumJami: 6, farqJami: null, kirimJami: 40, skladQoldiq: null, balans: null });
    expect(turlar(n)).toContain('MIQDOR_YOQ'); expect(turlar(n)).not.toContain('SKLAD_KIRITILMAGAN');
    excelToza(m29Hujjat(n, { obyektNom: 'Obj' }).bytes);
  });
  it('miqdorsiz yozuv avgustda — sentabr fakti ma’lum, boshidan beri noma’lum; keyingi oydagisi ta’sir qilmaydi', () => {
    const b = (sana: string) => topM(m29Hisobla({ ...asos, sklad: [sk('rasxod', '2026-09-10', 'ЦЕМЕНТ', 6), sk('rasxod', sana, 'ЦЕМЕНТ', null)] }, '2026-09'), 'ЦЕМЕНТ');
    expect(b('2026-08-12')).toMatchObject({ faktOy: 6, faktJami: null }); expect(b('2026-10-12')).toMatchObject({ faktOy: 6, faktJami: 6 });
  });
  it('smetada yo‘q material miqdorsiz chiqarilgan — ro‘yxatda va diqqatda', () => {
    const n = m29Hisobla({ ...asos, sklad: [sk('rasxod', '2026-09-10', 'КРАСКА', null)] }, '2026-09');
    expect(n.smetadaYoq[0]).toMatchObject({ nomi: 'КРАСКА', chiqimJami: null }); expect(n.diqqat.find((d) => d.tur === 'MIQDOR_YOQ')?.nom).toMatch(/КРАСКА/);
  });
});
