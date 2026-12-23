/** Suhbat BFF klienti (/api/suhbat, /api/suhbat-ws). Odam qidiruvi — /api/suhbat 'qidir' (butun tizim bo'yicha, sozlamalar serverda). */
import type { Profil, RoyxatElement, Xabar } from './holat';
import type { KartaHavola, SuhbatInfo, SuhbatSozlama, WsKlient, WsServer } from '../../../workers/suhbat/src/kontrakt';

export type Odam = Profil & { umumiy_kompaniya: boolean };
export type Faollik = { k: 'aniq'; onlayn: boolean; oxirgi: string | null } | { k: 'taxminan'; b: 'yaqinda' | 'hafta' | 'oy' | 'uzoq' };
export type Rejim = 'hamma' | 'kontakt' | 'hech';
export type Qoida = { m: Rejim; doim?: number[]; hech?: number[] };
export type SozlamaKalit = 'yozish' | 'guruh' | 'telefon_topish' | 'telefon_korish' | 'faollik' | 'rasm';
export type Sozlama = Record<SozlamaKalit, Qoida>;

/** QURAI hujjati kartasi — ko'ruvchining o'z huquqi bo'yicha (server: t2_suhbat_hujjat_karta_v1). */
export type HujjatAmal = { kalit: string; id?: number | null; token?: string | null };
export type Karta = {
  jadval: string; id: number; ochiq: boolean; egasi?: boolean; kompaniya?: string | null; obyekt_id?: number | null; obyekt?: string | null;
  raqam?: string | null; nom?: string | null; oy?: string | null; sana?: string | null; holat?: string; ichki_holat?: string | null; amal?: HujjatAmal | null; ochish?: HujjatAmal | null;
};
export type Javob<T> = ({ ok: true } & T) | { ok: false; code: string };

async function post<T>(url: string, body: unknown): Promise<Javob<T>> {
  try {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => null);
    if (j && typeof j === 'object' && (j as { ok?: unknown }).ok === true) return j as Javob<T>;
    return { ok: false, code: String((j as { code?: unknown } | null)?.code ?? 'TARMOQ') };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

const s = <T>(body: Record<string, unknown>) => post<T>('/api/suhbat', body);

export const suhbatApi = {
  royxat: () => s<{ men: number; royxat: RoyxatElement[]; profillar: Record<string, Profil>; sozlamalar?: Record<string, SuhbatSozlama> }>({ amal: 'royxat' }),
  dm: (hamroh: number) => s<{ info: SuhbatInfo; profillar: Record<string, Profil> }>({ amal: 'dm', hamroh }),
  guruh: (klient_id: string, nom: string, azolar: number[], kompaniya_id: number | null) =>
    s<{ info: SuhbatInfo; profillar: Record<string, Profil> }>({ amal: 'guruh', klient_id, nom, azolar, kompaniya_id }),
  info: (suhbat: string) => s<{ info: SuhbatInfo; profillar: Record<string, Profil> }>({ amal: 'info', suhbat }),
  tarix: (suhbat: string, oldin: number | null, limit = 50) => s<{ xabarlar: Xabar[]; yana: boolean }>({ amal: 'tarix', suhbat, oldin, limit }),
  yubor: (suhbat: string, klient_id: string, matn: string, javob_seq: number | null) => s<{ xabar: Xabar }>({ amal: 'yubor', suhbat, klient_id, matn, javob_seq }),
  oqildi: (suhbat: string, seq: number) => s<{ element: RoyxatElement | null }>({ amal: 'oqildi', suhbat, seq }),
  /** Tizim bo'yicha odam qidiruvi (Telegramdagidek): aniq @username/telefon yoki ism prefiksi (>=3 belgi). */
  qidir: (soz: string) => s<{ royxat: Odam[] }>({ amal: 'qidir', soz }),
  sozlama: () => s<{ sozlama: Sozlama; bloklangan: Profil[]; kontaktlar: Profil[] }>({ amal: 'sozlama' }),
  sozlamaYoz: (sozlama: Partial<Sozlama>) => s<Record<string, never>>({ amal: 'sozlama_yoz', sozlama }),
  blok: (id: number, yoq: boolean) => s<Record<string, never>>({ amal: 'blok', id, yoq }),
  faollik: (idlar: number[]) => s<{ holat: Record<string, Faollik> }>({ amal: 'faollik', idlar }),
  havola: (suhbat: string, yaratish: boolean, soat: number | null) => s<{ kod: string | null; url: string | null; tugaydi: string | null }>({ amal: 'havola', suhbat, yaratish, soat }),
  havolaBekor: (suhbat: string) => s<Record<string, never>>({ amal: 'havola_bekor', suhbat }),
  taklifYubor: (suhbat: string, idlar: number[]) => s<{ url: string; yuborildi: number[]; nusxa: number[] }>({ amal: 'taklif_yubor', suhbat, idlar }),
  havolaKirish: (kod: string) => s<{ info: SuhbatInfo; profillar: Record<string, Profil> }>({ amal: 'havola_kirish', kod }),
  tahrir: (suhbat: string, seq: number, matn: string) => s<{ xabar: Xabar }>({ amal: 'tahrir', suhbat, seq, matn }),
  ochir: (suhbat: string, seq: number) => s<{ xabar: Xabar }>({ amal: 'ochir', suhbat, seq }),
  reaksiya: (suhbat: string, seq: number, e: string | null) => s<{ xabar: Xabar }>({ amal: 'reaksiya', suhbat, seq, e }),
  xabarQidir: (soz: string, suhbat: string | null = null, oldin: number | null = null) => s<{ xabarlar: Xabar[]; yana?: boolean; toliq?: boolean; profillar: Record<string, Profil> }>({ amal: 'xabar_qidir', soz, suhbat, oldin }),
  sozla: (suhbat: string, q: Partial<SuhbatSozlama>) => s<{ sozlama: SuhbatSozlama }>({ amal: 'sozla', suhbat, ...q }),
  uzat: (suhbat: string, seq: number, qayerga: string, klient_id: string) => s<{ xabar: Xabar }>({ amal: 'uzat', suhbat, seq, qayerga, klient_id }),
  kartaYubor: (suhbat: string, klient_id: string, karta: KartaHavola, matn: string | null, javob_seq: number | null) => s<{ xabar: Xabar }>({ amal: 'karta_yubor', suhbat, klient_id, karta, matn, javob_seq }),
  kartalar: (havolalar: KartaHavola[]) => s<{ kartalar: Karta[] }>({ amal: 'kartalar', havolalar }),
  hujjatTanla: (kompaniya_id: number, jadval: string, soz: string) => s<{ royxat: Karta[] }>({ amal: 'hujjat_tanla', kompaniya_id, jadval, soz }),
  kontakt: (id: number, yoq: boolean) => s<Record<string, never>>({ amal: 'kontakt', id, yoq }),
};

export type FaylXato = { ok: false; code: string; ishlatilgan?: number; limit?: number; kompaniya?: boolean };
/** Fayl/rasm yuborish (multipart). `foiz` — yuklanish ko'rsatkichi (0–100); fetch yuklash jarayonini bermaydi, shuning uchun XHR. */
export function faylYubor(p: { suhbat: string; klient_id: string; fayl: File; matn: string; javob_seq: number | null; eskiz: string | null }, foiz: (n: number) => void): Promise<{ ok: true; xabar: Xabar } | FaylXato> {
  const f = new FormData();
  f.set('fayl', p.fayl, p.fayl.name || 'rasm.png'); f.set('suhbat', p.suhbat); f.set('klient_id', p.klient_id);
  if (p.matn) f.set('matn', p.matn);
  if (p.javob_seq != null) f.set('javob_seq', String(p.javob_seq));
  if (p.eskiz) f.set('eskiz', p.eskiz);
  return new Promise(hal => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/suhbat-media'); x.timeout = 180_000;
    x.upload.onprogress = e => { if (e.lengthComputable) foiz(Math.round((e.loaded / e.total) * 100)); };
    x.onerror = x.ontimeout = () => hal({ ok: false, code: 'TARMOQ' });
    x.onload = () => {
      type JavobTana = { ok?: unknown; code?: unknown; xabar?: Xabar; ishlatilgan?: number; limit?: number; kompaniya?: boolean };
      const j = ((): JavobTana | null => { try { return JSON.parse(x.responseText) as JavobTana | null; } catch { return null; /* HTML xato sahifasi */ } })();
      if (j?.ok === true && j.xabar) hal({ ok: true, xabar: j.xabar });
      else hal({ ishlatilgan: j?.ishlatilgan, limit: j?.limit, kompaniya: j?.kompaniya, ok: false, code: String(j?.code ?? (x.status === 413 ? 'FILE_TOO_LARGE' : 'ICHKI_XATO')) });
    };
    x.send(f);
  });
}
export const faylManzil = (suhbat: string, seq: number, korish = false): string => `/api/suhbat-media?suhbat=${suhbat}&seq=${seq}${korish ? '&korish=1' : ''}`;

/**
 * WebSocket ulanishi: uzilsa o'sib boruvchi kutish bilan qayta ulanadi (1 s → 30 s), har 25 s ping.
 * `yubor` ulanish yo'q bo'lsa false qaytaradi — chaqiruvchi HTTP'ga o'tadi yoki navbatda qoldiradi.
 */
export class SuhbatUlanish {
  private ws: WebSocket | null = null;
  private kutish = 1000;
  private ping: ReturnType<typeof setInterval> | null = null;
  private taymer: ReturnType<typeof setTimeout> | null = null;
  private yopildi = false;

  private readonly onFreym: (f: WsServer) => void;
  private readonly onHolat: (ochiq: boolean) => void;
  private readonly url: string;
  private readonly maxKutish: number;

  /** maxKutish — qayta ulanish kutishining yuqori chegarasi (ms); ulanmaydigan holatda (503/401) so'rovlar kamayishi uchun push markazi uni oshiradi. */
  constructor(onFreym: (f: WsServer) => void, onHolat: (ochiq: boolean) => void, url = '/api/suhbat-ws', maxKutish = 30_000) {
    this.onFreym = onFreym;
    this.onHolat = onHolat;
    this.url = url;
    this.maxKutish = maxKutish;
  }

  ulan(): void {
    if (this.yopildi) return;
    const manzil = new URL(this.url, location.href);
    manzil.protocol = manzil.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(manzil.toString());
    this.ws = ws;
    ws.onopen = () => {
      this.kutish = 1000;
      this.onHolat(true);
      this.ping = setInterval(() => { try { ws.send('{"t":"ping"}'); } catch { /* yopilgan */ } }, 25_000);
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data === '{"t":"pong"}') return;
      try { this.onFreym(JSON.parse(e.data) as WsServer); } catch { /* noto'g'ri freym */ }
    };
    ws.onclose = () => {
      if (this.ping) clearInterval(this.ping);
      this.ping = null;
      this.ws = null;
      this.onHolat(false);
      if (this.yopildi) return;
      this.taymer = setTimeout(() => this.ulan(), this.kutish);
      this.kutish = Math.min(this.kutish * 2, this.maxKutish);
    };
  }

  /** Varaq qayta ko'ringanda/internet qaytganda: ulanish yo'q bo'lsa kutmasdan darhol urinadi. */
  qaytaUlan(): void {
    if (this.yopildi || this.ws) return;
    if (this.taymer) clearTimeout(this.taymer);
    this.taymer = null;
    this.ulan();
  }

  yubor(f: WsKlient): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try { this.ws.send(JSON.stringify(f)); return true; } catch { return false; }
  }

  yop(): void {
    this.yopildi = true;
    if (this.taymer) clearTimeout(this.taymer);
    if (this.ping) clearInterval(this.ping);
    this.ws?.close(1000);
  }
}
