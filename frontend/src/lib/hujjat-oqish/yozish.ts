/**
 * Tasdiqdan keyin kirimni yozish rejasi (sof mantiq). Yozuv MAVJUD `omborYoz` (`/api/ombor-buyruq` amal «yoz») orqali, qator-qator:
 * ikkinchi kirim mexanizmi yo'q. Har qator operation_id si hujjat+qator mazmunidan deterministik hisoblanadi —
 * tarmoq uzilib qayta urinilsa (yoki tugma ikki marta bosilsa) bir xil id ketadi va server takror yozmaydi.
 */
import type { YozInput } from '../../api/t2-ombor';
import { miqdorMatni } from '../ombor-prixod/yozish';
import { farqMi } from './nazorat';
import { yozuvBirligi, type Tanlov } from './moslash';
import type { OqilganHujjat, OqilganQator } from './turlar';

async function sha256Hex(matn: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(matn));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Mazmundan UUID (v4 ko'rinishida). */
export async function mazmundanId(...qismlar: (string | number | null)[]): Promise<string> {
  const h = await sha256Hex(JSON.stringify(['hujjat-oqish-kirim-v1', ...qismlar]));
  const v = '89ab'[parseInt(h[16], 16) % 4];
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${v}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** DD.MM.YYYY / YYYY-MM-DD -> YYYY-MM-DD; boshqasi null. */
export function sanaIso(s: string | null | undefined): string | null {
  const x = String(s ?? '').trim();
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(x); if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = /^(\d{2})[./-](\d{2})[./-](\d{4})/.exec(x); if (b) return `${b[3]}-${b[2]}-${b[1]}`;
  return null;
}

export type YozQator = { q: OqilganQator; tanlov: Tanlov };

/** Hujjat belgisi: raqam + sana + yetkazuvchi; yo'q bo'lsa fayl xeshi. */
export function hujjatBelgisi(h: OqilganHujjat, faylXesh: string | null): string {
  const b = [h.raqam ?? '', sanaIso(h.sana) ?? '', (h.yetkazuvchi ?? '').trim().toLowerCase()].join('|');
  return b === '||' ? `fayl:${faylXesh ?? ''}` : b;
}

export async function kirimYuklari(p: { kompaniyaId: number; skladId: number; hujjat: OqilganHujjat; faylXesh: string | null; qatorlar: readonly YozQator[]; obyektId: number | null; bugun: string }): Promise<YozInput[]> {
  const belgi = hujjatBelgisi(p.hujjat, p.faylXesh);
  const sana = sanaIso(p.hujjat.sana) ?? p.bugun;
  const out: YozInput[] = [];
  for (let i = 0; i < p.qatorlar.length; i++) {
    const { q, tanlov } = p.qatorlar[i];
    const miqdor = q.miqdori != null ? miqdorMatni(q.miqdori) : null;
    if (!miqdor) continue;
    const birligi = yozuvBirligi(q, tanlov);
    const narxOk = q.narxi != null && q.narxi > 0;
    // Narx QQS siz deb FAQAT hujjatning o'z summasi (miqdor × narx = qator jami QQS siz) tasdiqlasa; aks holda QQS holati noma'lum (taxmin yo'q).
    const ndsSiz = narxOk && q.miqdori != null && q.jamiNdsSiz != null && !farqMi(q.miqdori * q.narxi!, q.jamiNdsSiz);
    out.push({
      operatsiya: 'prixod', nomi: tanlov.nomi, birligi, miqdor,
      ...(narxOk ? { narx: String(q.narxi), nds_holati: ndsSiz ? ('nds_siz' as const) : ('nomalum' as const) } : {}),
      sana, kontragent: p.hujjat.yetkazuvchi?.trim() || undefined,
      izoh: `Hujjat${p.hujjat.raqam ? ' №' + p.hujjat.raqam : ''}${p.hujjat.sana ? ' ' + p.hujjat.sana : ''}`.slice(0, 200),
      ...(p.hujjat.raqam?.trim() ? { sf: p.hujjat.raqam.trim() } : {}),
      obyekt_id: p.obyektId,
      operation_id: await mazmundanId(p.kompaniyaId, p.skladId, belgi, i, tanlov.nomi, birligi, miqdor),
    });
  }
  return out;
}
