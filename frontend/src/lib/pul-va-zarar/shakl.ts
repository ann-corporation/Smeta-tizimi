/** Server javobi shakli (chegara tekshiruvi): sahifa (api/) va yordamchi (lib/jarvis/nazorat) bitta qoidadan o‘qiydi. Ro‘yxat massiv bo‘lmasa - javob yaroqsiz. */
import type { QotganXom, ZararXom } from './turlar';

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

export function qotganShaklmi(x: unknown): x is QotganXom {
  if (!obyektmi(x) || x.ok !== true) return false;
  return ([['f2siz', 'top'], ['f3siz', 'top'], ['tolanmagan', 'shartnomalar'], ['material', 'top'], ['avans', 'top']] as const)
    .every(([k, r]) => { const b = x[k]; return obyektmi(b) && Array.isArray(b[r]); });
}

export function zararShaklmi(x: unknown): x is ZararXom {
  if (!obyektmi(x) || x.ok !== true || !Array.isArray(x.obyektlar)) return false;
  return x.obyektlar.every((o) => obyektmi(o) && obyektmi(o.xarajat) && obyektmi(o.xarajat.kesim) && Array.isArray(o.xarajat.yetishmaydi) && obyektmi(o.foyda)
    && Array.isArray(o.oylar) && obyektmi(o.narx_tasiri) && Array.isArray(o.narx_tasiri.top));
}
