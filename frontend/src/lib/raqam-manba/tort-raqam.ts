/**
 * Rahbarning «4 raqami»: pul, menga qarz, men qarzman, shu oy natijasi. Buyurtmachi qarzi — `./index` (yagona tanlovchi);
 * qolganlari buxgalteriyaning mavjud o'qishlaridan. Toza TS; yig'indi/ayirma faqat hisob-yadro orqali. null = noma'lum (0 emas).
 */
import { ayirma2, yigindi2 } from '../hisob-yadro/yaxlit';
import { kontragentGuruhla } from '../buxgalteriya/hisob';
import type { BuxKontragentQator, BuxOsvQator, BuxProvodka } from '../../api/t2-bux-hisob';

const PUL = /^5[012]/;

/** Kassa va bank hisoblari qoldig'i; bunday hisobda provodka yo'q bo'lsa — null (0 emas). */
export function pulQoldigi(qatorlar: readonly BuxOsvQator[]): number | null {
  const pul = qatorlar.filter((q) => PUL.test(q.kod));
  return pul.length ? yigindi2(pul.map((q) => q.yopilish)) : null;
}

/** Yetkazib beruvchi va pudratchilar (6010) oldidagi qarz: kontragent bo'yicha Kt qoldiqlar (avans bilan netlanmaydi). */
export function yetkazuvchiQarzi(qatorlar: readonly BuxKontragentQator[]): { jami: number | null; royxat: Array<{ id: number | null; nom: string; summa: number }> } {
  const q = qatorlar.filter((x) => x.kod === '6010');
  if (!q.length) return { jami: null, royxat: [] };
  const royxat = kontragentGuruhla(q).filter((g) => g.kreditor > 0).map((g) => ({ id: g.kontragent_id, nom: g.nom, summa: g.kreditor }))
    .sort((a, b) => b.summa - a.summa);
  return { jami: yigindi2(royxat.map((x) => x.summa)), royxat };
}

/** Xodimlarga qarz: 6710 ning Kt qoldig'i (debet qoldiq — qarz yo'q). Hisobda provodka yo'q — null. */
export function ishHaqiQarzi(qatorlar: readonly BuxOsvQator[]): number | null {
  const r = qatorlar.find((x) => x.kod === '6710');
  return r ? (r.yopilish < 0 ? -r.yopilish : 0) : null;
}

/** Soliq va ajratmalar qarzi: 64xx/65xx hisoblarining Kt qoldig'i, hisob bo'yicha alohida. Hech birida yozuv yo'q — null. */
export function soliqQarzi(qatorlar: readonly BuxOsvQator[]): { jami: number | null; royxat: Array<{ kod: string; nom: string; summa: number }> } {
  const q = qatorlar.filter((x) => /^6[45]/.test(x.kod));
  if (!q.length) return { jami: null, royxat: [] };
  const royxat = q.filter((x) => x.yopilish < 0).map((x) => ({ kod: x.kod, nom: x.nom_uz ?? '', summa: -x.yopilish }));
  return { jami: yigindi2(royxat.map((x) => x.summa)), royxat };
}

/** «Men qarzman» sarlavhasi: hammasi noma'lum bo'lsa null; aks holda ma'lum qismi (qaysi biri yo'qligi ekranda aytiladi). */
export function menQarzman(yetkazuvchi: number | null, ishHaqi: number | null, soliq: number | null = null): number | null {
  return yetkazuvchi == null && ishHaqi == null && soliq == null ? null : yigindi2([yetkazuvchi, ishHaqi, soliq]);
}

/** Oxirgi `n` oy kaliti (YYYY-MM), eskidan yangiga; oxirgisi — bugungi oy. */
export function oxirgiOylar(bugun: string, n: number): string[] {
  const y = Number(bugun.slice(0, 4)), m = Number(bugun.slice(5, 7));
  return Array.from({ length: n }, (_, i) => {
    const jami = y * 12 + (m - 1) - (n - 1 - i);
    return `${Math.floor(jami / 12)}-${String((jami % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * Pul qoldig'ining oy oxiridagi trendi: bugungi qoldiqdan keyingi oylar harakati ayiriladi.
 * Jurnal to'liq o'qilmagan yoki bugungi qoldiq noma'lum — null (chizilmaydi).
 */
export function pulTrendi(bugungi: number | null, jurnal: { qatorlar: readonly BuxProvodka[]; jami: number } | null, oylar: readonly string[]): number[] | null {
  if (bugungi == null || !jurnal || jurnal.qatorlar.length < jurnal.jami) return null;
  return oylar.map((oy) => {
    const keyin = jurnal.qatorlar.filter((p) => p.sana.slice(0, 7) > oy);
    const kirdi = yigindi2(keyin.filter((p) => PUL.test(p.dt)).map((p) => p.summa));
    const chiqdi = yigindi2(keyin.filter((p) => PUL.test(p.kt)).map((p) => p.summa));
    return ayirma2(bugungi, ayirma2(kirdi, chiqdi)) as number;
  });
}

export type Xulosa = { holat: 'yetadi' | 'yetmaydi' | 'nomalum'; farq: number | null };
/** Kassadagi pul hozirgi qarzlarni yopadimi. Biri noma'lum — xulosa chiqarilmaydi. */
export function pulXulosasi(pul: number | null, qarzim: number | null): Xulosa {
  const farq = ayirma2(pul, qarzim);
  return farq == null ? { holat: 'nomalum', farq: null } : { holat: farq >= 0 ? 'yetadi' : 'yetmaydi', farq };
}
