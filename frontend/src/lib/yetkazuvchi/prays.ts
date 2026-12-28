/**
 * Excel'dan qo'yilgan prays-list matnini qatorlarga ajratish. Ustunlar tartibi:
 * nomi · birlik · narx (QQS siz) · QQS % · zaxira · yetkazish sharti. Ajratgich — Tab (Excel) yoki «;».
 * Bo'sh katak — noma'lum (null), 0 emas. Manfiy yoki raqam bo'lmagan qiymat — qator xatosi, saqlanmaydi.
 */
import type { PraysKirim } from '../../api/t2-yetkazuvchi';

export type PraysSatr = { satr: number; qator: PraysKirim | null; xato: string | null };

/** «1 150 000,50» → 1150000.5; bo'sh → null; boshqa hamma narsa → NaN. */
export function sonOqi(s: string | undefined): number | null {
  const x = String(s ?? '').replace(/[\s\u00a0\u202f%]/g, '').replace(',', '.');
  if (!x) return null;
  return /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : NaN;
}

export function praysAjrat(matn: string): PraysSatr[] {
  const natija: PraysSatr[] = [];
  matn.split(/\r?\n/).forEach((qator, i) => {
    if (!qator.trim()) return;
    const k = qator.split(qator.includes('\t') ? '\t' : ';').map((s) => s.trim());
    const [nom = '', birlik = ''] = k;
    const narx = sonOqi(k[2]); const qqs = sonOqi(k[3]); const zaxira = sonOqi(k[4]);
    /* Sarlavha qatori (Excel'dan birga ko'chirilgan) o'tkazib yuboriladi. */
    if (i === 0 && Number.isNaN(narx) && /^(nom|наимен|name)/i.test(nom)) return;
    const sonlar = [narx, qqs, zaxira];
    const xato = nom.length < 2 ? 'Nomi yozilmagan' : !birlik ? 'Birlik yozilmagan'
      : sonlar.some((v) => Number.isNaN(v)) ? 'Raqam noto‘g‘ri'
        : sonlar.some((v) => v != null && v < 0) ? 'Manfiy son bo‘lmaydi'
          : qqs != null && qqs > 100 ? 'QQS foizi 100 dan katta' : null;
    natija.push({ satr: i + 1, xato, qator: xato ? null : { nom, birlik, narx, qqs_foiz: qqs, zaxira, yetkazish: k[5] || null } });
  });
  return natija;
}
