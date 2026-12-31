/**
 * Obyekt skladi yozuvlarini M-29 uchun tayyorlash. TOZA modul.
 *
 * Eski Fakt-trigger (manba = 'trigger') ombordan avtomatik yechgan, fakt kamaytirilsa yoki o'chirilsa — TESKARISINI kirim qilib yozgan. Server
 * qoidasi (`t2_m29_bajar_v1`): bu yozuvlarning ta'siri oy ichida SOF — chiqim − kirim. Shuning uchun teskari yozuv «поступило» emas, minus chiqim;
 * shu oyning o'zida to'liq qaytarilgani (sof 0) hech narsa yechmagan — tashlanadi. Boshqa oyda qaytarilgani o'z oyida qoladi (oy qoldig'i to'g'ri
 * bo'lishi uchun); jami 0 bo'lsa haqiqiy sarf noma'lum — buni `m29Hisobla` hal qiladi.
 * Qoldiq o'zgarmaydi: +kirim o'rniga −(−kirim).
 */
import { qosh } from '../hisob-yadro/yaxlit';
import type { M29SkladQator } from './index';
import { matKalit } from './moslash';

const kalit = (s: M29SkladQator) => `${String(s.sana).slice(0, 7)}|${matKalit(s.nomi, s.birligi)}`;

export function skladToza<T extends M29SkladQator>(qatorlar: readonly T[]): T[] {
  const sof = new Map<string, number | null>();
  for (const s of qatorlar) {
    if (s.manba !== 'trigger') continue;
    const k = kalit(s), x = sof.has(k) ? sof.get(k)! : 0;
    sof.set(k, x == null || s.obyomi == null ? null : qosh(x, s.operatsiya === 'rasxod' ? s.obyomi : -s.obyomi));
  }
  if (!sof.size) return [...qatorlar];
  return qatorlar.flatMap((s) => {
    if (s.manba !== 'trigger') return [s];
    const j = sof.get(kalit(s));
    if (j != null && Math.abs(j) <= 1e-9) return [];
    return [s.operatsiya === 'prixod' ? { ...s, operatsiya: 'rasxod', obyomi: s.obyomi == null ? null : -s.obyomi } : s];
  });
}
