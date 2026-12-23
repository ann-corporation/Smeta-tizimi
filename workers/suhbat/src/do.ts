/**
 * Durable Object o'ramlari. Mantiq — xizmat.ts; bu yerda faqat runtime: SQLite, RPC, WebSocket hibernation.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Aktor, SuhbatInfo, SuhbatSozlama, WsServer, Xabar } from './kontrakt';
import type { YaratKirish } from './chat-core';
import type { SuhbatKarta } from './user-core';
import { doSql } from './sql';
import { ChatXizmat, UserXizmat, type ChatPort, type Natija, type QidirKirish, type Ulanish, type UserPort, type YuborKirish } from './xizmat';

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
      return {
        suhbatQoshildi: (uu, k) => s.suhbatQoshildi(uu, k), xabarKeldi: (uu, k, m) => s.xabarKeldi(uu, k, m),
        xabarOzgardi: (uu, k, m) => s.xabarOzgardi(uu, k, m), kursor: (uu, k, kim, seq) => s.kursor(uu, k, kim, seq),
      };
    };
    this.x = new ChatXizmat(doSql(ctx.storage.sql), users);
  }
  yarat(k: Omit<YaratKirish, 'hozir'>): Promise<Natija<{ info: SuhbatInfo; yangi: boolean }>> { return this.x.yarat(k); }
  info(aktor: Aktor) { return this.x.info(aktor); }
  qosh(aktor: Aktor) { return this.x.qosh(aktor); }
  tarix(aktor: Aktor, q: { oldin?: number | null; limit?: number | null }) { return this.x.tarix(aktor, q); }
  yubor(aktor: Aktor, k: YuborKirish) { return this.x.yubor(aktor, k); }
  oqildi(aktor: Aktor, seq: number) { return this.x.oqildi(aktor, seq); }
  tahrir(aktor: Aktor, k: { seq: number; matn: string }) { return this.x.tahrir(aktor, k); }
  ochir(aktor: Aktor, seq: number) { return this.x.ochir(aktor, seq); }
  reaksiya(aktor: Aktor, k: { seq: number; e: string | null }) { return this.x.reaksiya(aktor, k); }
  xabar(aktor: Aktor, seq: number) { return this.x.xabar(aktor, seq); }
  qidir(aktor: Aktor, q: QidirKirish) { return this.x.qidir(aktor, q); }
  blok(aktor: Aktor, yoq: boolean) { return this.x.blok(aktor, yoq); }
}

type Biriktirma = { u: number; k: number[]; x?: boolean };

export class SuhbatUser extends DurableObject<Env> {
  private x: UserXizmat;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const chats = (id: string): ChatPort => {
      const s = chatStub(env, id);
      return { yubor: (a, k) => s.yubor(a, k), oqildi: (a, seq) => s.oqildi(a, seq), qidir: (a, q) => s.qidir(a, q) };
    };
    this.x = new UserXizmat(doSql(ctx.storage.sql), chats, () => ctx.getWebSockets().map(ws => this.ulanish(ws)));
    // Ping DO ni uyg'otmasin (hibernation): javobni runtime o'zi beradi.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  private ulanish(ws: WebSocket): Ulanish {
    const b = ws.deserializeAttachment() as Biriktirma;
    return { u: b.u, k: b.k, x: b.x === true, yubor: (f: WsServer) => ws.send(JSON.stringify(f)) };
  }

  /** WebSocket ulanishi: aktor router tomonidan tekshirilgan (BFF sarlavhalari). */
  async fetch(req: Request): Promise<Response> {
    const b = JSON.parse(req.headers.get('x-suhbat-aktor') || 'null') as Biriktirma | null;
    if (!b) return new Response(null, { status: 400 });
    const [klient, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const x = new URL(req.url).searchParams.get('x') === '1';
    server.serializeAttachment({ ...b, x } satisfies Biriktirma);
    const oq = this.x.oqilmaganlar({ u: b.u, kompaniyalar: b.k });
    const ov = x ? this.x.ovozsizlar() : [];
    server.send(JSON.stringify({ t: 'salom', v: 1, u: b.u, ...(Object.keys(oq).length ? { oq } : {}), ...(ov.length ? { ov } : {}) } satisfies WsServer));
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
  xabarOzgardi(u: number, k: SuhbatKarta, m: Xabar): void { this.x.xabarOzgardi(u, k, m); }
  kursor(u: number, k: SuhbatKarta, kim: number, seq: number): void { this.x.kursor(u, k, kim, seq); }
  sozla(aktor: Aktor, suhbat: string, q: Partial<SuhbatSozlama>) { return this.x.sozla(aktor, suhbat, q); }
  qidir(aktor: Aktor, soz: string) { return this.x.qidir(aktor, soz); }
  oqildi(aktor: Aktor, suhbat: string, seq: number) { return this.x.oqildi(aktor, suhbat, seq); }
}
