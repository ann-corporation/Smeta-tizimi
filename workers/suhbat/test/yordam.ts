/**
 * Test yordamchilari: DO SQLite o'rniga `node:sqlite` (xuddi shu SQL dialekti) va xotiradagi "tarmoq" —
 * har suhbat/foydalanuvchi uchun alohida baza, DO stub'lari kabi chaqiriladi.
 */
import { DatabaseSync } from 'node:sqlite';
import type { Sql, SqlQiymat, Qator } from '../src/sql';
import { ChatXizmat, UserXizmat, type ChatPort, type Ulanish, type UserPort } from '../src/xizmat';
import type { WsServer } from '../src/kontrakt';
import type { Bogliqlik } from '../src/marshrut';

export function nodeSql(): Sql & { yozildi: () => number } {
  const db = new DatabaseSync(':memory:');
  let yozildi = 0;
  return {
    exec<T extends Qator>(q: string, ...b: SqlQiymat[]): T[] {
      const st = db.prepare(q);
      if (/^\s*(insert|update|delete)/i.test(q)) { const r = st.run(...b); yozildi += Number(r.changes); return []; }
      return st.all(...b) as T[];
    },
    yozildi: () => yozildi,
  };
}

export class Tarmoq {
  soat = 1_000;
  chatlar = new Map<string, ChatXizmat>();
  userlar = new Map<number, UserXizmat>();
  soketlar = new Map<number, { k: number[]; x?: boolean; kelgan: WsServer[] }[]>();
  /** Fan-out'ni sinash uchun: shu foydalanuvchilarga yetkazish xato bilan tugaydi. */
  buzuq = new Set<number>();

  chat(id: string): ChatXizmat {
    let c = this.chatlar.get(id);
    if (!c) {
      c = new ChatXizmat(nodeSql(), (u): UserPort => ({
        suhbatQoshildi: async (uu, k) => { if (this.buzuq.has(uu)) throw new Error('tarmoq'); this.user(uu).suhbatQoshildi(uu, k); },
        xabarKeldi: async (uu, k, m) => { if (this.buzuq.has(uu)) throw new Error('tarmoq'); this.user(uu).xabarKeldi(uu, k, m); },
        xabarOzgardi: async (uu, k, m) => { this.user(uu).xabarOzgardi(uu, k, m); },
        kursor: async (uu, k, kim, seq) => { this.user(uu).kursor(uu, k, kim, seq); },
      }), () => ++this.soat);
      this.chatlar.set(id, c);
    }
    return c;
  }

  user(u: number): UserXizmat {
    let x = this.userlar.get(u);
    if (!x) {
      const port = (id: string): ChatPort => ({ yubor: (a, k) => this.chat(id).yubor(a, k), oqildi: async (a, s) => this.chat(id).oqildi(a, s), qidir: async (a, q) => this.chat(id).qidir(a, q) });
      x = new UserXizmat(nodeSql(), port, () => (this.soketlar.get(u) ?? []).map(s => this.ulanish(u, s)));
      this.userlar.set(u, x);
    }
    return x;
  }

  private ulanish(u: number, s: { k: number[]; x?: boolean; kelgan: WsServer[] }): Ulanish {
    return { u, k: s.k, x: s.x, yubor: f => { s.kelgan.push(f); } };
  }

  /** Qurilma ulanadi; qaytgan obyektda kelgan freymlar. */
  ulan(u: number, k: number[] = [], x = false): { k: number[]; kelgan: WsServer[]; ulanish: Ulanish } {
    const s = { k, x, kelgan: [] as WsServer[] };
    this.soketlar.set(u, [...(this.soketlar.get(u) ?? []), s]);
    this.user(u);
    return { ...s, get kelgan() { return s.kelgan; }, ulanish: this.ulanish(u, s) };
  }

  bogliqlik(): Bogliqlik {
    return {
      chat: id => this.chat(id),
      user: u => this.user(u),
      ws: async () => new Response('ws', { status: 200 }),
      signal: async (users, f) => { for (const u of users) this.user(u).signal(f); },
    };
  }
}

let n = 0;
/** Deterministik uuid (v4 shaklida). */
export const uuid = (): string => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
