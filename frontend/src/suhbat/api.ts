/** Suhbat BFF klienti (/api/suhbat, /api/suhbat-ws). Odam qidiruvi — /api/suhbat 'qidir' (butun tizim bo'yicha, sozlamalar serverda). */
import type { Profil, RoyxatElement, Xabar } from './holat';
import type { SuhbatInfo, WsKlient, WsServer } from '../../../workers/suhbat/src/kontrakt';

export type Odam = Profil & { umumiy_kompaniya: boolean };
export type Faollik = { k: 'aniq'; onlayn: boolean; oxirgi: string | null } | { k: 'taxminan'; b: 'yaqinda' | 'hafta' | 'oy' | 'uzoq' };
export type Rejim = 'hamma' | 'kontakt' | 'hech';
export type Qoida = { m: Rejim; doim?: number[]; hech?: number[] };
export type SozlamaKalit = 'yozish' | 'guruh' | 'telefon_topish' | 'telefon_korish' | 'faollik' | 'rasm';
export type Sozlama = Record<SozlamaKalit, Qoida>;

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
  royxat: () => s<{ men: number; royxat: RoyxatElement[]; profillar: Record<string, Profil> }>({ amal: 'royxat' }),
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
  kontakt: (id: number, yoq: boolean) => s<Record<string, never>>({ amal: 'kontakt', id, yoq }),
};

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
