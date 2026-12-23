/**
 * Bosh («mening ishim») ro'yxati — sof mantiq (React yo'q). Obyektlar va suhbatlar BITTA ro'yxatda, oxirgi faollik bo'yicha
 * (alifbo emas); qadalganlar tepada; SINOV obyektlar yashirin (ish joylari uchun qilingan qoida bilan bir xil: sinovNomiMi).
 * Ma'lumot mavjud obyekt ro'yxatidan (`t2_obyekt_jami`) — yangi jadval yo'q (egasi 08.12, 05_FABLE_QOBIQ_BAHO.md PR-A).
 */
import type { T2Obyekt } from '../api/supabase';
import type { Karta } from '../lib/kutilmoqda/kutilmoqda';
import { sinovNomiMi } from '../umumiy/kontekst/sinovFiltr';
import type { BoshChipKod } from './reestr';

export type BoshObyekt = {
  id: number; nom: string; loyihaId: number | null;
  /** Oxirgi o'zgarish (ms); noma'lum bo'lsa 0 (ro'yxat oxirida). */
  vaqt: number;
  /** Joriy holat (smeta bo'yicha): kod + son; matn komponentda t() bilan. */
  holat: { kod: 'narxsiz' | 'qator' | 'bosh'; son: number };
  /** Shu obyekt bo'yicha sizdan kutilayotgan ishlar soni. */
  kutilmoqda: number;
};

export type AralashQator<C> =
  | { tur: 'chat'; kalit: string; vaqt: number; chat: C }
  | { tur: 'obyekt'; kalit: string; vaqt: number; obyekt: BoshObyekt };

export const obyektKaliti = (id: number) => `o:${id}`;
export const chatKaliti = (id: string) => `c:${id}`;

/** Obyekt ma'lumotidan Bosh qatori. `yangilandi` — ISO sana; yo'q/yaroqsiz — 0. */
export function boshObyekti(o: Pick<T2Obyekt, 'id' | 'nom' | 'loyiha_id' | 'yangilandi' | 'narxsiz' | 'qator_soni'>, kutilgan: ReadonlyMap<number, number> = new Map()): BoshObyekt {
  const ms = o.yangilandi ? Date.parse(o.yangilandi) : 0;
  const holat: BoshObyekt['holat'] = (o.narxsiz ?? 0) > 0 ? { kod: 'narxsiz', son: o.narxsiz as number }
    : (o.qator_soni ?? 0) > 0 ? { kod: 'qator', son: o.qator_soni as number } : { kod: 'bosh', son: 0 };
  return { id: o.id, nom: o.nom, loyihaId: o.loyiha_id ?? null, vaqt: Number.isFinite(ms) ? ms : 0, holat, kutilmoqda: kutilgan.get(o.id) ?? 0 };
}

/** Kutilayotgan kartalar obyekt bo'yicha sanaladi (obyektsiz kartalar hisobga kirmaydi). */
export function kutilganObyektBoyicha(kartalar: readonly Pick<Karta, 'obyekt_id'>[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const k of kartalar) if (k.obyekt_id != null) m.set(k.obyekt_id, (m.get(k.obyekt_id) ?? 0) + 1);
  return m;
}

export type NisbiVaqt = { kod: 'bosh' | 'bugun' | 'kecha' | 'kun'; n: number };
/** Faollik vaqti qanchalik oldin (kun hisobida, mahalliy sana bo'yicha). */
export function nisbiVaqt(ms: number, hozir: number): NisbiVaqt {
  if (!ms) return { kod: 'bosh', n: 0 };
  const kun = (x: number) => { const d = new Date(x); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const farq = Math.round((kun(hozir) - kun(ms)) / 86_400_000);
  if (farq <= 0) return { kod: 'bugun', n: 0 };
  if (farq === 1) return { kod: 'kecha', n: 1 };
  return { kod: 'kun', n: farq };
}

export type AralashOpt = { chip: BoshChipKod; qidiruv: string; pinlar: readonly string[]; sinovKorsat?: boolean };

/**
 * Obyektlar + suhbatlar bitta ro'yxat. Tartib: qadalganlar (faollik bo'yicha), keyin qolganlar faollik bo'yicha (yangi tepada);
 * teng bo'lsa nom bo'yicha. Chat nomi bo'yicha qidiruv chaqiruvchida (royxatFiltr) bajariladi — bu yerda faqat obyektlar.
 */
export function aralashRoyxat<C extends { id: string; vaqt: number; nom: string }>(
  chatlar: readonly C[], obyektlar: readonly BoshObyekt[], opt: AralashOpt,
): AralashQator<C>[] {
  const q = opt.qidiruv.trim().toLocaleLowerCase();
  const qatorlar: AralashQator<C>[] = [];
  if (opt.chip !== 'odamlar') {
    for (const o of obyektlar) {
      if (!opt.sinovKorsat && sinovNomiMi(o.nom)) continue;
      if (q && !o.nom.toLocaleLowerCase().includes(q)) continue;
      qatorlar.push({ tur: 'obyekt', kalit: obyektKaliti(o.id), vaqt: o.vaqt, obyekt: o });
    }
  }
  if (opt.chip !== 'obyektlar') for (const c of chatlar) qatorlar.push({ tur: 'chat', kalit: chatKaliti(c.id), vaqt: c.vaqt, chat: c });
  const nomi = (x: AralashQator<C>) => (x.tur === 'obyekt' ? x.obyekt.nom : x.chat.nom);
  const pin = new Set(opt.pinlar);
  return qatorlar.sort((a, b) => {
    const pa = pin.has(a.kalit) ? 1 : 0, pb = pin.has(b.kalit) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    if (a.vaqt !== b.vaqt) return b.vaqt - a.vaqt;
    return nomi(a).localeCompare(nomi(b));
  });
}

/** Bosh ro'yxati bo'limlari: qadalganlar (obyekt ham, suhbat ham) va qolgan suhbatlar. Qolgan obyektlar — daraxtda (lib/obyekt-ierarxiya.ts). */
export function boshQismlari<C>(qatorlar: readonly AralashQator<C>[], pinlar: readonly string[]): { qadalgan: AralashQator<C>[]; suhbatlar: AralashQator<C>[] } {
  const pin = new Set(pinlar);
  return { qadalgan: qatorlar.filter((q) => pin.has(q.kalit)), suhbatlar: qatorlar.filter((q) => q.tur === 'chat' && !pin.has(q.kalit)) };
}

export type BoshChipSoni = { kod: BoshChipKod; nom: string; soni: number };
/** Chip faqat ichida narsa bo'lsa chiqadi (Hammasi — ro'yxat bo'sh bo'lmasa). */
export function boshChiplari(chiplar: readonly { kod: BoshChipKod; nom: string }[], obyektSoni: number, chatSoni: number): BoshChipSoni[] {
  const son: Record<BoshChipKod, number> = { hammasi: obyektSoni + chatSoni, obyektlar: obyektSoni, odamlar: chatSoni };
  return chiplar.map((c) => ({ ...c, soni: son[c.kod] })).filter((c) => c.soni > 0);
}

/** Obyekt sinov obyektlari ko'rsatilmagandan keyin nechta qoldi (bo'sh holatni aniqlash uchun). */
export const korinadiganObyektlar = (obyektlar: readonly BoshObyekt[], sinovKorsat = false): BoshObyekt[] =>
  sinovKorsat ? [...obyektlar] : obyektlar.filter((o) => !sinovNomiMi(o.nom));
