/**
 * Durable Object o'ramlari. Mantiq — xizmat.ts; bu yerda faqat runtime: SQLite, RPC, WebSocket hibernation.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Aktor, SuhbatInfo, WsServer, Xabar } from './kontrakt';
import type { YaratKirish } from './chat-core';
import type { SuhbatKarta } from './user-core';
import { doSql } from './sql';
import { ChatXizmat, UserXizmat, type ChatPort, type Natija, type Ulanish, type UserPort } from './xizmat';

export interface Env {
  SUHBAT_CHAT: DurableObjectNamespace<SuhbatChat>;
  SUHBAT_USER: DurableObjectNamespace<SuhbatUser>;
}

export const chatStub = (env: Env, id: string) => env.SUHBAT_CHAT.get(env.SUHBAT_CHAT.idFromName('c:' + id));
export const userStub = (env: Env, u: number) => env.SUHBAT_USER.get(env.SUHBAT_USER.idFromName('u:' + u));

export class SuhbatChat extends DurableObject<Env> {
  private x: ChatXizmat;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const users = (u: number): UserPort => {
      const s = userStub(env, u);
      return { suhbatQoshildi: (uu, k) => s.suhbatQoshildi(uu, k), xabarKeldi: (uu, k, m) => s.xabarKeldi(uu, k, m) };
    };
    this.x = new ChatXizmat(doSql(ctx.storage.sql), users);
  }
  yarat(k: Omit<YaratKirish, 'hozir'>): Promise<Natija<{ info: SuhbatInfo; yangi: boolean }>> { return this.x.yarat(k); }
  info(aktor: Aktor) { return this.x.info(aktor); }
  qosh(aktor: Aktor) { return this.x.qosh(aktor); }
  tarix(aktor: Aktor, q: { oldin?: number | null; limit?: number | null }) { return this.x.tarix(aktor, q); }
  yubor(aktor: Aktor, k: { klient_id: string; matn: string; javob_seq?: number | null }) { return this.x.yubor(aktor, k); }
  oqildi(aktor: Aktor, seq: number) { return this.x.oqildi(aktor, seq); }
}

type Biriktirma = { u: number; k: number[] };

export class SuhbatUser extends DurableObject<Env> {
  private x: UserXizmat;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const chats = (id: string): ChatPort => {
      const s = chatStub(env, id);
      return { yubor: (a, k) => s.yubor(a, k), oqildi: (a, seq) => s.oqildi(a, seq) };
    };
    this.x = new UserXizmat(doSql(ctx.storage.sql), chats, () => ctx.getWebSockets().map(ws => this.ulanish(ws)));
    // Ping DO ni uyg'otmasin (hibernation): javobni runtime o'zi beradi.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  private ulanish(ws: WebSocket): Ulanish {
    const b = ws.deserializeAttachment() as Biriktirma;
    return { u: b.u, k: b.k, yubor: (f: WsServer) => ws.send(JSON.stringify(f)) };
  }

  /** WebSocket ulanishi: aktor router tomonidan tekshirilgan (BFF sarlavhalari). */
  async fetch(req: Request): Promise<Response> {
    const b = JSON.parse(req.headers.get('x-suhbat-aktor') || 'null') as Biriktirma | null;
    if (!b) return new Response(null, { status: 400 });
    const [klient, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(b);
    const oq = this.x.oqilmaganlar({ u: b.u, kompaniyalar: b.k });
    server.send(JSON.stringify({ t: 'salom', v: 1, u: b.u, ...(Object.keys(oq).length ? { oq } : {}) } satisfies WsServer));
    return new Response(null, { status: 101, webSocket: klient });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    await this.x.freym(this.ulanish(ws), typeof data === 'string' ? data : null);
  }
  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try { ws.close(code === 1005 ? 1000 : code); } catch { /* allaqachon yopilgan */ }
  }

  royxat(aktor: Aktor) { return this.x.royxat(aktor); }
  suhbatQoshildi(u: number, k: SuhbatKarta): void { this.x.suhbatQoshildi(u, k); }
  signal(f: Extract<WsServer, { t: 'signal' }>): void { this.x.signal(f); }
  xabarKeldi(u: number, k: SuhbatKarta, m: Xabar): void { this.x.xabarKeldi(u, k, m); }
  oqildi(aktor: Aktor, suhbat: string, seq: number) { return this.x.oqildi(aktor, suhbat, seq); }
}
