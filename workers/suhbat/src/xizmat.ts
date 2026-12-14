/**
 * Xizmat qatlami: DO o'ramlari (chat-do.ts, user-do.ts) shu klasslarga topshiradi. Klasslar runtime'dan mustaqil —
 * testlar ularni `node:sqlite` va xotiradagi "stub"lar bilan butun oqim bo'ylab tekshiradi (yaratish → yuborish →
 * fan-out → ro'yxat → o'qildi).
 *
 * RPC chegarasidan faqat oddiy obyekt o'tadi: xato `{ ok:false, kod, status }` shaklida qaytadi (Error klassi
 * DO RPC'dan o'tganda maydonlarini yo'qotadi).
 */
import {
  SuhbatXato, wsKlientOqi,
  type Aktor, type RoyxatElement, type SuhbatInfo, type WsServer, type Xabar, type XatoKod,
} from './kontrakt';
import { azoQosh, chatSxema, chatYarat, faolAzolar, infoOl, kirish, metaOl, oqildi, tarix, xabarYoz, type YaratKirish } from './chat-core';
import { oqildiQayd, oqilmaganXarita, royxatgaQosh, royxatOl, userSxema, xabarKeldi, type SuhbatKarta } from './user-core';
import type { Sql } from './sql';

export type Natija<T> = ({ ok: true } & T) | { ok: false; kod: XatoKod; status: number };

export function natija<T extends object>(fn: () => T): Natija<T> {
  try { return { ok: true, ...fn() }; } catch (e) { return xatoga(e); }
}
export async function natijaAsync<T extends object>(fn: () => Promise<T>): Promise<Natija<T>> {
  try { return { ok: true, ...(await fn()) }; } catch (e) { return xatoga(e); }
}
function xatoga(e: unknown): { ok: false; kod: XatoKod; status: number } {
  if (e instanceof SuhbatXato) return { ok: false, kod: e.kod, status: e.status };
  console.error('suhbat ichki xato', e instanceof Error ? e.message : 'nomalum');
  return { ok: false, kod: 'ICHKI_XATO', status: 500 };
}

/** SuhbatUser tomonidan SuhbatChat ga chaqiruvlar. */
export interface ChatPort {
  yubor(aktor: Aktor, k: { klient_id: string; matn: string; javob_seq?: number | null }): Promise<Natija<{ xabar: Xabar }>>;
  oqildi(aktor: Aktor, seq: number): Promise<Natija<{ oqilgan: number; oqilmagan: number }>>;
}
/** SuhbatChat tomonidan a'zolarning SuhbatUser iga fan-out. */
export interface UserPort {
  suhbatQoshildi(u: number, karta: SuhbatKarta): Promise<void>;
  xabarKeldi(u: number, karta: SuhbatKarta, xabar: Xabar): Promise<void>;
}

export class ChatXizmat {
  constructor(private sql: Sql, private users: (u: number) => UserPort, private hozir: () => number = Date.now) {
    chatSxema(sql);
  }

  private karta(): SuhbatKarta {
    const m = metaOl(this.sql)!;
    return { suhbat: m.id, turi: m.turi, nom: m.nom, kompaniya_id: m.kompaniya_id, azolar: faolAzolar(this.sql), yaratildi: m.yaratildi };
  }

  /** Fan-out xatosi xabarni bekor qilmaydi (xabar allaqachon saqlangan); ro'yxat keyingi xabarda tuzaladi. */
  private async tarqat(fn: (port: UserPort, u: number) => Promise<void>): Promise<void> {
    const azolar = faolAzolar(this.sql);
    const r = await Promise.allSettled(azolar.map(u => fn(this.users(u), u)));
    const xato = r.filter(x => x.status === 'rejected').length;
    if (xato) console.warn('suhbat fan-out', { xato, jami: azolar.length });
  }

  async yarat(k: Omit<YaratKirish, 'hozir'>): Promise<Natija<{ info: SuhbatInfo; yangi: boolean }>> {
    return natijaAsync(async () => {
      const r = chatYarat(this.sql, { ...k, hozir: this.hozir() });
      if (r.yangi) { const karta = this.karta(); await this.tarqat((p, u) => p.suhbatQoshildi(u, karta)); }
      return r;
    });
  }

  /** Taklif havolasi orqali kirish: aktorning o'zi a'zo bo'ladi (havolani BFF tekshirgan). */
  async qosh(aktor: Aktor): Promise<Natija<{ info: SuhbatInfo; yangi: boolean }>> {
    return natijaAsync(async () => {
      const r = azoQosh(this.sql, aktor.u, this.hozir());
      if (r.yangi) { const karta = this.karta(); await this.tarqat((p, u) => p.suhbatQoshildi(u, karta)); }
      return { info: infoOl(this.sql)!, yangi: r.yangi };
    });
  }

  info(aktor: Aktor): Natija<{ info: SuhbatInfo }> {
    return natija(() => { kirish(this.sql, aktor); return { info: infoOl(this.sql)! }; });
  }

  tarix(aktor: Aktor, q: { oldin?: number | null; limit?: number | null }): Natija<{ xabarlar: Xabar[]; yana: boolean }> {
    return natija(() => tarix(this.sql, aktor, q));
  }

  async yubor(aktor: Aktor, k: { klient_id: string; matn: string; javob_seq?: number | null }): Promise<Natija<{ xabar: Xabar }>> {
    return natijaAsync(async () => {
      const r = xabarYoz(this.sql, aktor, { ...k, hozir: this.hozir() });
      if (r.yangi) { const karta = this.karta(); await this.tarqat((p, u) => p.xabarKeldi(u, karta, r.xabar)); }
      return { xabar: r.xabar };
    });
  }

  oqildi(aktor: Aktor, seq: number): Natija<{ oqilgan: number; oqilmagan: number }> {
    return natija(() => { const r = oqildi(this.sql, aktor, seq); return { oqilgan: r.oqilgan, oqilmagan: r.oqilmagan }; });
  }
}

/** WebSocket ulanishi (har qurilma). `k` — ulanish paytidagi faol kompaniyalar. */
export interface Ulanish { u: number; k: number[]; yubor(f: WsServer): void }

export class UserXizmat {
  constructor(private sql: Sql, private chats: (id: string) => ChatPort, private ulanishlar: () => Ulanish[]) {
    userSxema(sql);
  }

  private tarqat(f: WsServer, kompaniya: number | null): void {
    for (const w of this.ulanishlar()) {
      if (kompaniya != null && !w.k.includes(kompaniya)) continue; // chiqqan kompaniya guruhi ko'rsatilmaydi
      try { w.yubor(f); } catch { /* yopilgan ulanish — e'tiborsiz */ }
    }
  }

  royxat(aktor: Aktor): Natija<{ royxat: RoyxatElement[] }> {
    return natija(() => ({ royxat: royxatOl(this.sql, aktor) }));
  }

  /** salom uchun: ulanayotgan qurilmaning o'qilmaganlar xaritasi (DO'ning o'z SQLite'idan; baza so'rovi yo'q). */
  oqilmaganlar(aktor: Aktor): Record<string, number> { return oqilmaganXarita(this.sql, aktor); }

  /** Tashqi signal (DB hodisasi, BFF orqali): foydalanuvchining barcha qurilmalariga ma'lumotsiz «yangila» freymi. */
  signal(f: Extract<WsServer, { t: 'signal' }>): void { this.tarqat(f, null); }

  suhbatQoshildi(u: number, karta: SuhbatKarta): void {
    const element = royxatgaQosh(this.sql, u, karta);
    this.tarqat({ t: 'royxat', element }, karta.kompaniya_id);
  }

  xabarKeldi(u: number, karta: SuhbatKarta, xabar: Xabar): void {
    const r = xabarKeldi(this.sql, u, karta, xabar);
    if (!r.ozgardi) return;
    this.tarqat({ t: 'xabar', xabar }, karta.kompaniya_id);
    this.tarqat({ t: 'royxat', element: r.element }, karta.kompaniya_id);
  }

  async oqildi(aktor: Aktor, suhbat: string, seq: number): Promise<Natija<{ element: RoyxatElement | null }>> {
    const r = await this.chats(suhbat).oqildi(aktor, seq);
    if (!r.ok) return r;
    const element = oqildiQayd(this.sql, suhbat, r.oqilgan, r.oqilmagan);
    if (element) this.tarqat({ t: 'royxat', element }, element.kompaniya_id);
    return { ok: true, element };
  }

  /** WebSocket freymi: `yubor` → ack (xabarning o'zi fan-out bilan keladi), `oqildi` → ro'yxat yangilanadi. */
  async freym(w: Ulanish, raw: unknown): Promise<void> {
    let f;
    try { f = wsKlientOqi(raw); } catch (e) {
      w.yubor({ t: 'xato', kod: e instanceof SuhbatXato ? e.kod : 'NOTOGRI_SOROV' }); return;
    }
    const aktor: Aktor = { u: w.u, kompaniyalar: w.k };
    if (f.t === 'yubor') {
      const r = await this.chats(f.suhbat).yubor(aktor, { klient_id: f.klient_id, matn: f.matn, javob_seq: f.javob_seq });
      w.yubor(r.ok ? { t: 'ack', klient_id: f.klient_id, suhbat: f.suhbat, seq: r.xabar.seq } : { t: 'xato', kod: r.kod, klient_id: f.klient_id });
      return;
    }
    const r = await this.oqildi(aktor, f.suhbat, f.seq);
    if (!r.ok) w.yubor({ t: 'xato', kod: r.kod });
  }
}
