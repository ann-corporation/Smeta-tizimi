/**
 * qurai-suhbat Worker — QURAI ichki messenger yadrosi (ADR: docs/architecture/SUHBAT_ADR_2026-12.md).
 *
 * KIRISH FAQAT BFF ORQALI: Worker'da ochiq marshrut yo'q (wrangler.toml: workers_dev=false, preview_urls=false,
 * routes yo'q), u faqat sayt Pages Functions'dan service binding bilan chaqiriladi. BFF (`/api/suhbat*`) sessiyani
 * va yangi DB vakolatini tekshiradi va aktorni sarlavhada uzatadi:
 *   x-suhbat-u: foydalanuvchi id;  x-suhbat-k: faol kompaniya id'lari (vergul bilan, bo'sh bo'lishi mumkin).
 * 1:1 suhbat ochishga ruxsatni (umumiy kompaniya yoki tomon aloqasi) ham BFF tekshiradi.
 */
import {
  dmId, guruhId, kartaTekshir, klientIdmi, matnTekshir, mediaTekshir, musbat, nomTekshir, suhbatIdmi, GURUH_AZO_MAX, SuhbatXato,
  SIGNAL_TURLARI, uzatilganTekshir, type Aktor, type SuhbatSozlama, type WsServer, type XatoKod,
} from './kontrakt';
import type { ChatXizmat, Natija, UserXizmat } from './xizmat';

/** Marshrut uchun kerakli porti (testda xotiradagi xizmatlar bilan almashtiriladi). */
export interface Bogliqlik {
  chat(id: string): Pick<ChatXizmat, 'yarat' | 'info' | 'tarix' | 'yubor' | 'qosh' | 'tahrir' | 'ochir' | 'reaksiya' | 'xabar' | 'qidir' | 'blok'>;
  user(u: number): Pick<UserXizmat, 'royxat' | 'oqildi' | 'sozla' | 'qidir'>;
  ws(u: number, req: Request): Promise<Response>;
  /** Ichki signal: foydalanuvchi(lar)ning SuhbatUser DO'siga (faqat BFF /api/push-ichki dan, service binding). */
  signal(users: number[], f: SignalFreym): Promise<void>;
}

/** Bitta chaqiruvdagi qabul qiluvchilar (Workers Free: 50 subrequest/so'rov). */
export const SIGNAL_USER_MAX = 40;
export type SignalFreym = Extract<WsServer, { t: 'signal' }>;

const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const xato = (kod: XatoKod, status: number) => javob({ ok: false, kod }, status);
const chiqar = (r: Natija<object>) => (r.ok ? javob(r) : xato(r.kod, r.status));

export function aktorOl(h: Headers): Aktor | null {
  const u = musbat(h.get('x-suhbat-u'));
  const kRaw = h.get('x-suhbat-k');
  if (u === null || kRaw === null) return null;
  const k = kRaw === '' ? [] : kRaw.split(',').map(musbat);
  if (k.some(x => x === null) || k.length > 200) return null;
  return { u, kompaniyalar: [...new Set(k as number[])] };
}

async function tana(req: Request): Promise<Record<string, unknown>> {
  try {
    const d = await req.json();
    if (d && typeof d === 'object' && !Array.isArray(d)) return d as Record<string, unknown>;
  } catch { /* pastda */ }
  throw new SuhbatXato('NOTOGRI_SOROV');
}

/** POST /v1/signal { users: number[], k, kompaniya_id?, v? } — aktorsiz ichki yo'l (Worker'da ochiq marshrut yo'q: faqat service binding). */
async function signalYol(req: Request, d: Bogliqlik): Promise<Response> {
  try {
    const t = await tana(req);
    const k = SIGNAL_TURLARI.find(x => x === t.k);
    const users = Array.isArray(t.users) ? t.users.map(musbat) : null;
    if (!k || !users || users.length === 0 || users.length > SIGNAL_USER_MAX || users.some(x => x === null)) return xato('NOTOGRI_SOROV', 400);
    const kompaniya = t.kompaniya_id == null ? null : musbat(t.kompaniya_id);
    if (t.kompaniya_id != null && kompaniya === null) return xato('NOTOGRI_SOROV', 400);
    if (t.v != null && (typeof t.v !== 'string' || t.v.length > 80)) return xato('NOTOGRI_SOROV', 400);
    const f: SignalFreym = { t: 'signal', k, ...(kompaniya !== null ? { kompaniya_id: kompaniya } : {}), ...(typeof t.v === 'string' ? { v: t.v } : {}) };
    await d.signal([...new Set(users as number[])], f);
    return javob({ ok: true });
  } catch (e) {
    if (e instanceof SuhbatXato) return xato(e.kod, e.status);
    return xato('ICHKI_XATO', 500);
  }
}

export async function marshrut(req: Request, d: Bogliqlik): Promise<Response> {
  if (req.method === 'POST' && new URL(req.url).pathname === '/v1/signal') return signalYol(req, d);
  const aktor = aktorOl(req.headers);
  if (!aktor) return xato('AKTOR_YOQ', 401);
  const url = new URL(req.url);
  const yol = url.pathname.split('/').filter(Boolean);
  const M = req.method;
  try {
    if (yol[0] !== 'v1') return xato('NOTOGRI_SOROV', 404);
    const [, a, id, b] = yol;

    if (a === 'ws' && yol.length === 2 && M === 'GET') {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return xato('NOTOGRI_SOROV', 426);
      return d.ws(aktor.u, req);
    }
    if (a === 'royxat' && yol.length === 2 && M === 'GET') return chiqar(await d.user(aktor.u).royxat(aktor));

    // Barcha suhbatlar bo'yicha xabar qidirish (soz POST tanasida: manzil jurnaliga tushmaydi)
    if (a === 'qidir' && yol.length === 2 && M === 'POST') {
      const soz = (await tana(req)).soz;
      return typeof soz === 'string' ? chiqar(await d.user(aktor.u).qidir(aktor, soz)) : xato('NOTOGRI_SOROV', 400);
    }

    if (a === 'dm' && yol.length === 2 && M === 'POST') {
      const hamroh = musbat((await tana(req)).hamroh);
      if (hamroh === null || hamroh === aktor.u) return xato('NOTOGRI_SOROV', 400);
      const sid = dmId(aktor.u, hamroh);
      return chiqar(await d.chat(sid).yarat({ id: sid, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: aktor.u, azolar: [hamroh] }));
    }

    if (a === 'guruh' && yol.length === 2 && M === 'POST') {
      const t = await tana(req);
      if (!klientIdmi(t.klient_id) || !Array.isArray(t.azolar) || t.azolar.length > GURUH_AZO_MAX) return xato('NOTOGRI_SOROV', 400);
      const azolar = t.azolar.map(musbat);
      if (azolar.some(x => x === null)) return xato('NOTOGRI_SOROV', 400);
      const kompaniya = t.kompaniya_id == null ? null : musbat(t.kompaniya_id);
      if (t.kompaniya_id != null && kompaniya === null) return xato('NOTOGRI_SOROV', 400);
      if (kompaniya !== null && !aktor.kompaniyalar.includes(kompaniya)) return xato('KOMPANIYA_YOPIQ', 403);
      const sid = guruhId(t.klient_id);
      return chiqar(await d.chat(sid).yarat({
        id: sid, turi: 'guruh', nom: nomTekshir(t.nom), kompaniya_id: kompaniya, yaratuvchi: aktor.u, azolar: azolar as number[],
      }));
    }

    if (a === 'suhbat' && suhbatIdmi(id)) {
      if (yol.length === 3 && M === 'GET') return chiqar(await d.chat(id).info(aktor));
      if (b === 'xabarlar' && yol.length === 4 && M === 'GET') {
        const oldin = url.searchParams.has('oldin') ? musbat(url.searchParams.get('oldin')) : null;
        const limit = url.searchParams.has('limit') ? musbat(url.searchParams.get('limit')) : null;
        if ((url.searchParams.has('oldin') && oldin === null) || (url.searchParams.has('limit') && limit === null)) return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.chat(id).tarix(aktor, { oldin, limit }));
      }
      if (b === 'xabar' && yol.length === 4 && M === 'POST') {
        const t = await tana(req);
        if (!klientIdmi(t.klient_id)) return xato('NOTOGRI_SOROV', 400);
        const javobSeq = t.javob_seq == null ? null : musbat(t.javob_seq);
        if (t.javob_seq != null && javobSeq === null) return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.chat(id).yubor(aktor, { klient_id: t.klient_id, matn: matnTekshir(t.matn), javob_seq: javobSeq }));
      }
      // Bitta xabar (a'zolik tekshiruvi bilan): BFF media berish va uzatish uchun
      if (b === 'xabar' && yol.length === 5 && M === 'GET') {
        const seq = musbat(yol[4]);
        return seq === null ? xato('NOTOGRI_SOROV', 400) : chiqar(await d.chat(id).xabar(aktor, seq));
      }
      // Media / hujjat kartasi / uzatilgan xabar: faqat BFF tuzadi (WS va oddiy 'xabar' yo'li bu maydonlarni qabul qilmaydi)
      if (b === 'maxsus' && yol.length === 4 && M === 'POST') {
        const t = await tana(req);
        const javobSeq = t.javob_seq == null ? null : musbat(t.javob_seq);
        if (!klientIdmi(t.klient_id) || (t.javob_seq != null && javobSeq === null) || (t.media != null && t.karta != null) || (t.matn != null && typeof t.matn !== 'string')) return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.chat(id).yubor(aktor, {
          klient_id: t.klient_id, matn: (t.matn as string | null | undefined) ?? null, javob_seq: javobSeq,
          media: t.media == null ? null : mediaTekshir(t.media), karta: t.karta == null ? null : kartaTekshir(t.karta), forward: t.forward == null ? null : uzatilganTekshir(t.forward),
        }));
      }
      if ((b === 'tahrir' || b === 'ochir' || b === 'reaksiya') && yol.length === 4 && M === 'POST') {
        const t = await tana(req);
        const seq = musbat(t.seq);
        if (seq === null) return xato('NOTOGRI_SOROV', 400);
        if (b === 'ochir') return chiqar(await d.chat(id).ochir(aktor, seq));
        if (b === 'tahrir') return chiqar(await d.chat(id).tahrir(aktor, { seq, matn: matnTekshir(t.matn) }));
        if (t.e != null && typeof t.e !== 'string') return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.chat(id).reaksiya(aktor, { seq, e: (t.e as string | null | undefined) ?? null }));
      }
      if (b === 'qidir' && yol.length === 4 && M === 'POST') {
        const t = await tana(req);
        const oldin = t.oldin == null ? null : musbat(t.oldin);
        if (typeof t.soz !== 'string' || (t.oldin != null && oldin === null)) return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.chat(id).qidir(aktor, { soz: t.soz, oldin }));
      }
      if (b === 'blok' && yol.length === 4 && M === 'POST') {
        const yoq = (await tana(req)).yoq;
        return typeof yoq === 'boolean' ? chiqar(await d.chat(id).blok(aktor, yoq)) : xato('NOTOGRI_SOROV', 400);
      }
      if (b === 'sozla' && yol.length === 4 && M === 'POST') {
        const t = await tana(req);
        const q: Partial<SuhbatSozlama> = {};
        for (const k of ['qadalgan', 'ovozsiz', 'arxiv'] as const) {
          const v = t[k];
          if (v === undefined) continue;
          if (typeof v !== 'boolean') return xato('NOTOGRI_SOROV', 400);
          q[k] = v;
        }
        return Object.keys(q).length ? chiqar(await d.user(aktor.u).sozla(aktor, id, q)) : xato('NOTOGRI_SOROV', 400);
      }
      // Taklif havolasi orqali kirish: BFF havolani (muddat/bekor/blok) tekshirgan; Worker faqat a'zolik beradi
      if (b === 'qosh' && yol.length === 4 && M === 'POST') return chiqar(await d.chat(id).qosh(aktor));
      if (b === 'oqildi' && yol.length === 4 && M === 'POST') {
        const seq = musbat((await tana(req)).seq);
        if (seq === null) return xato('NOTOGRI_SOROV', 400);
        return chiqar(await d.user(aktor.u).oqildi(aktor, id, seq));
      }
    }
    return xato('NOTOGRI_SOROV', 404);
  } catch (e) {
    if (e instanceof SuhbatXato) return xato(e.kod, e.status);
    console.error('suhbat marshrut xato', e instanceof Error ? e.message : 'nomalum');
    return xato('ICHKI_XATO', 500);
  }
}
