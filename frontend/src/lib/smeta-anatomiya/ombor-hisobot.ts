/**
 * Ombor harakati hisoboti (1C «Отчет по складу» / «Оборотно-сальдовая ведомость»): ustun guruhlari
 * «boshlang'ich qoldiq | kirim | chiqim | oxirgi qoldiq», har birida «miqdor | summa».
 * Bu RESURS SMETASI emas: kirim miqdori/summasini smeta resursi deb o'qish mumkin emas (jim xato).
 * Faqat sarlavha so'zlariga qaraydi — ma'lumot qatorlari talab qilinmaydi.
 */
import { kalit } from './matn';
import type { Katak } from './turlar';

const BOSHLANGICH = /^(НАЧАЛЬНЫЙ ОСТАТОК|ОСТАТОК НА НАЧАЛО|САЛЬДО НА НАЧАЛО|БОШЛАНҒИЧ ҚОЛДИҚ|BOSHLANG.?ICH QOLDIQ|ОСТАТОК НА \d)/;
const OXIRGI = /^(КОНЕЧНЫЙ ОСТАТОК|ОСТАТОК НА КОНЕЦ|САЛЬДО НА КОНЕЦ|ОХИРГИ ҚОЛДИҚ|OXIRGI QOLDIQ)/;
const QOLDIQ = /^(ОСТАТОК|САЛЬДО|ҚОЛДИҚ|QOLDIQ)(\s|$)/;
const KIRIM = /^(ПРИХОД|ПОСТУПЛЕНИЕ|ПОСТУПЛЕНИЯ|КИРИМ|KIRIM)(\s|$)/;
const CHIQIM = /^(РАСХОД|ВЫБЫТИЕ|СПИСАНИЕ|ЧИҚИМ|ЧИКИМ|CHIQIM)(\s|$)/;
const SARLAVHA_QATORLARI = 14;

export interface OmborHarakat { qator: number; guruhlar: string[] }

/** Sarlavha qatorlaridan ombor harakati guruhlarini topadi; topilmasa null. */
export function omborHarakatiniTop(rows: readonly (readonly Katak[])[]): OmborHarakat | null {
  const chegara = Math.min(rows.length, SARLAVHA_QATORLARI);
  for (let r = 0; r < chegara; r++) {
    const katakllar = (rows[r] ?? []).map((v) => (typeof v === 'string' ? kalit(v) : '')).filter(Boolean);
    if (katakllar.length < 3) continue;
    const kirim = katakllar.some((k) => KIRIM.test(k));
    const chiqim = katakllar.some((k) => CHIQIM.test(k));
    const qoldiq = katakllar.filter((k) => QOLDIQ.test(k) || BOSHLANGICH.test(k) || OXIRGI.test(k)).length;
    if (!(kirim && chiqim && qoldiq >= 2)) continue;
    // Miqdor/summa kichik sarlavhalari shu qatorda yoki keyingi 2 qatorda: ombor hisoboti ularni har guruhga qaytaradi.
    const quyi = rows.slice(r, r + 3).flatMap((x) => (x ?? []).map((v) => (typeof v === 'string' ? kalit(v) : '')));
    const miqdor = quyi.filter((k) => /^(КОЛИ?-?\s?ЧЕСТВО|КОЛ-ВО|МИҚДОР|MIQDOR)/.test(k.replace(/\s+/g, ' '))).length;
    const summa = quyi.filter((k) => /^(СУММА|СУМ|SUMMA)$/.test(k)).length;
    if (miqdor < 2 && summa < 2) continue;
    return { qator: r + 1, guruhlar: katakllar.filter((k) => KIRIM.test(k) || CHIQIM.test(k) || QOLDIQ.test(k) || BOSHLANGICH.test(k) || OXIRGI.test(k)).map((k) => k.slice(0, 40)) };
  }
  return null;
}
