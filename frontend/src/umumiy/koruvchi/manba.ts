/** Fayl baytlarini MAVJUD yuklab olish endpointidan olish (sessiya cookie; ruxsat va to'lov tekshiruvi serverda). */
import { t } from '../../i18n/til';
import { keshOl, keshQoy, type KeshYozuv } from './kesh';
import { CHEGARA, ENG_KATTA, formatAniqla, type KoruvFayl } from './turlar';

export type ManbaXatoKodi = 'RUXSAT' | 'TOPILMADI' | 'TOLOV' | 'KATTA' | 'TARMOQ';
export class ManbaXato extends Error {
  kod: ManbaXatoKodi; server?: string;
  constructor(kod: ManbaXatoKodi, server?: string) { super(kod); this.kod = kod; this.server = server; }
}

/** Foydalanuvchiga tushunarli sabab (ko'ruvchi va revizya solishtirish oynasi uchun bitta matn). */
export const manbaXatoMatni = (x: unknown): string => {
  if (!(x instanceof ManbaXato)) return t('Faylni ochib bo‘lmadi.');
  if (x.kod === 'KATTA') return t('Fayl juda katta — ichida ochilmaydi. Yuklab oling.');
  if (x.kod === 'RUXSAT') return t('Bu faylga ruxsatingiz yo‘q.');
  if (x.kod === 'TOPILMADI') return t('Fayl topilmadi.');
  if (x.kod === 'TOLOV') return x.server ?? t('Bu hujjat uchun token to‘lovi kerak.');
  return t('Aloqa xatosi. Internetni tekshirib, qayta urinib ko‘ring.');
};

const sarlavhaNomi = (cd: string | null) => {
  const x = /filename\*=UTF-8''([^;]+)/i.exec(cd ?? '')?.[1];
  if (!x) return undefined;
  try { return decodeURIComponent(x); } catch { return undefined; }
};

export async function faylOl(f: KoruvFayl, signal: AbortSignal, onFoiz?: (olingan: number, jami: number | null) => void): Promise<KeshYozuv> {
  const bor = f.kalit ? keshOl(f.kalit) : undefined;
  if (bor) return bor;
  const taxmin = formatAniqla(f.nom, f.mime).format;
  const chegara = taxmin === 'yoq' ? ENG_KATTA : CHEGARA[taxmin];
  if (f.bayt != null && f.bayt > chegara) throw new ManbaXato('KATTA');

  let r: Response;
  try { r = await fetch(f.url, { credentials: 'same-origin', signal }); } catch (e) {
    if (signal.aborted) throw e;
    throw new ManbaXato('TARMOQ');
  }
  if (!r.ok) {
    const j = await r.json().catch(() => null) as { xato?: unknown; xabar?: unknown; code?: unknown } | null;
    const matn = [j?.xabar, j?.xato, j?.code].find((x) => typeof x === 'string') as string | undefined;
    throw new ManbaXato(r.status === 402 ? 'TOLOV' : r.status === 401 || r.status === 403 ? 'RUXSAT' : r.status === 404 ? 'TOPILMADI' : 'TARMOQ', matn);
  }
  const jami = Number(r.headers.get('Content-Length')) || null;
  if (jami != null && jami > chegara) throw new ManbaXato('KATTA');

  let bayt: Uint8Array;
  const oquvchi = r.body?.getReader();
  if (oquvchi) {
    const bolaklar: Uint8Array[] = []; let olingan = 0;
    for (;;) {
      const { done, value } = await oquvchi.read();
      if (done) break;
      olingan += value.length;
      if (olingan > chegara) { await oquvchi.cancel(); throw new ManbaXato('KATTA'); }
      bolaklar.push(value); onFoiz?.(olingan, jami);
    }
    bayt = new Uint8Array(olingan);
    let o = 0; for (const b of bolaklar) { bayt.set(b, o); o += b.length; }
  } else {
    bayt = new Uint8Array(await r.arrayBuffer());
    if (bayt.length > chegara) throw new ManbaXato('KATTA');
  }
  const y: KeshYozuv = { bayt, mime: r.headers.get('Content-Type') || f.mime || '', nom: sarlavhaNomi(r.headers.get('Content-Disposition')) };
  if (f.kalit) keshQoy(f.kalit, y);
  return y;
}
