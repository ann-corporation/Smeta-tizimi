/**
 * AOSR akt hayoti (20270214021000): avtomatik qoralama, halol holat zanjiri (matn → sana → imzo belgisi → skan) va
 * obyektlar bo'yicha svod. Faqat HOSILA — bazadagi holat o'zgartirilmaydi.
 */
import type { AosrV2 } from '../api/t2-ijro';

export type QoralamaSabab = NonNullable<AosrV2['qoralama_sabab']>;

type QAkt = Pick<AosrV2, 'holat' | 'izoh' | 'raqam'> & { qoralama_sabab?: AosrV2['qoralama_sabab']; qoralama_belgi?: boolean | null };

/** Sabab serverdan; maydon yo'q (eski server) bo'lsa — faqat ko'rinib turgan ikki belgi: 'avto:' izohi va avtomatik raqam. */
export function qoralamaSababi(a: QAkt): QoralamaSabab | null {
  if (a.qoralama_sabab !== undefined) return a.qoralama_sabab;
  if (a.holat !== 'yangi' || a.qoralama_belgi === false) return null;
  if (/^\s*avto\s*:/i.test(String(a.izoh ?? ''))) return 'avto_izoh';
  return /^(A|AU|S|OQ)-\d{4,}$/.test(String(a.raqam ?? '')) ? 'avto_raqam' : null;
}

/** Haqiqiy akt: bekor emas va avtomatik qoralama emas. Ro'yxat, jurnal va yordamchi javoblari faqat shularni sanaydi. */
export const haqiqiyAkt = (a: QAkt): boolean => a.holat !== 'bekor' && qoralamaSababi(a) === null;

export const QORALAMA_SABAB_NOM: Record<QoralamaSabab, string> = {
  belgilangan: 'qo‘lda qoralama deb belgilangan',
  avto_izoh: 'tizim izohida «avto»',
  avto_raqam: 'avtomatik raqam',
  smeta_sarlavha: 'nomi smeta bo‘lim sarlavhasi, matni yo‘q',
};

export type ImzoHolati = 'imzolangan' | 'skan_yoq' | 'tekshirilmagan' | 'belgisiz';

/** «Imzolangan» — faqat skan fayl bor bo'lsa. Server skan haqida aytmasa, imzolangan deb faraz qilinmaydi. */
export function imzoHolati(a: Pick<AosrV2, 'holat' | 'skan_bor'>): ImzoHolati {
  if (a.holat !== 'qogoz' && a.holat !== 'tasdiqlangan') return 'belgisiz';
  if (a.skan_bor === true) return 'imzolangan';
  return a.skan_bor === false ? 'skan_yoq' : 'tekshirilmagan';
}

export const IMZO_HOLAT_NOM: Record<Exclude<ImzoHolati, 'belgisiz'>, string> = {
  imzolangan: 'Imzolangan (skan bor)',
  skan_yoq: 'Imzo belgisi bor, skan yo‘q',
  tekshirilmagan: 'Imzo belgisi bor, skan tekshirilmagan',
};

export type AktZanjir = { matn: boolean; sana: boolean; belgi: boolean; skan: boolean | null };

export function aktZanjiri(a: Pick<AosrV2, 'holat' | 'skan_bor' | 'sana' | 'ish_tavsifi'>): AktZanjir {
  return {
    matn: !!String(a.ish_tavsifi ?? '').trim(), sana: !!a.sana,
    belgi: a.holat === 'qogoz' || a.holat === 'tasdiqlangan', skan: a.skan_bor ?? null,
  };
}

export type AktSon = { haqiqiy: number; qoralama: number; matnsiz: number; sanasiz: number; imzolangan: number; skanYoq: number };

const bosh = (): AktSon => ({ haqiqiy: 0, qoralama: 0, matnsiz: 0, sanasiz: 0, imzolangan: 0, skanYoq: 0 });

/** Bekor qilingan akt hisobga kirmaydi; qoralama ALOHIDA sanaladi va boshqa hech bir songa qo'shilmaydi. */
export function aktSoni(aktlar: readonly AosrV2[]): AktSon {
  const s = bosh();
  for (const a of aktlar) {
    if (a.holat === 'bekor') continue;
    if (qoralamaSababi(a)) { s.qoralama++; continue; }
    s.haqiqiy++;
    const z = aktZanjiri(a);
    if (!z.matn) s.matnsiz++;
    if (!z.sana) s.sanasiz++;
    const i = imzoHolati(a);
    if (i === 'imzolangan') s.imzolangan++;
    else if (i !== 'belgisiz') s.skanYoq++;
  }
  return s;
}

export type ObyektSvod = AktSon & { obyektId: number; obyekt: string };

export function aktSvodi(aktlar: readonly AosrV2[]): { obyektlar: ObyektSvod[]; jami: AktSon } {
  const guruh = new Map<number, AosrV2[]>();
  for (const a of aktlar) guruh.set(a.obyekt_id, [...(guruh.get(a.obyekt_id) ?? []), a]);
  const obyektlar = [...guruh.entries()]
    .map(([obyektId, q]) => ({ obyektId, obyekt: q[0].obyekt ?? String(obyektId), ...aktSoni(q) }))
    .filter((o) => o.haqiqiy + o.qoralama > 0)
    .sort((a, b) => a.obyekt.localeCompare(b.obyekt));
  return { obyektlar, jami: aktSoni(aktlar) };
}
