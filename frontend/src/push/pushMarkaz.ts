/**
 * PUSH MARKAZI (F3, 2026-12): foydalanuvchining BITTA WebSocket'i (`/api/suhbat-ws` -> SuhbatUser DO, Hibernation). Server kichik hodisalarni itaradi:
 * `salom{oq}` (o'qilmaganlar), `royxat`/`xabar` (suhbat), `signal{k}` (bildirish | kutilmoqda | balans | versiya). Klient signalda tegishli so'rovni BIR marta
 * yangilaydi — polling yo'q. Ulanish sahifalar o'rtasida bo'lishiladi (abunachilar soni bilan), shuning uchun Suhbatlar sahifasi va qobiq nishonlari
 * bitta socket'dan foydalanadi. WS tushganda sekin zaxira (>=10 daqiqa, ko'rinib turgan varaqda) `usePush.ts` da.
 * React'siz — testlanadi (pushMarkaz.test.ts).
 */
import { SuhbatUlanish } from '../suhbat/api';
import type { SignalTuri, WsKlient, WsServer } from '../../../workers/suhbat/src/kontrakt';

export type Snap = { ochiq: boolean; oqilmagan: number };
type Ulanish = Pick<SuhbatUlanish, 'ulan' | 'yop' | 'yubor' | 'qaytaUlan'>;
export type UlanishYarat = (onFreym: (f: WsServer) => void, onHolat: (ochiq: boolean) => void) => Ulanish;

/** Ulanib bo'lmaydigan holatda (503/401) qayta urinish oralig'i yuqori chegarasi: 5 daqiqa. */
export const QAYTA_ULANISH_MAX_MS = 300_000;
/** Oxirgi abunachi ketgach ulanish shuncha kutib yopiladi (sahifa almashishda uzilib-ulanmasin). */
export const YOPISH_KECHIKISH_MS = 5_000;

const standart: UlanishYarat = (f, h) => new SuhbatUlanish(f, h, '/api/suhbat-ws?x=1', QAYTA_ULANISH_MAX_MS);

export class PushMarkaz {
  private u: Ulanish | null = null;
  private abunachi = 0;
  private yopTaymer: ReturnType<typeof setTimeout> | null = null;
  private oldinOchilgan = false;
  private oq = new Map<string, number>();
  /** Ovozsiz qilingan suhbatlar: nishon sanog'iga kirmaydi. */
  private ovozsiz = new Set<string>();
  private _snap: Snap = { ochiq: false, oqilmagan: 0 };
  private freymlar = new Set<(f: WsServer) => void>();
  private snapTinglovchilar = new Set<() => void>();
  private qaytaTinglovchilar = new Set<() => void>();
  private korinish: (() => void) | null = null;

  private readonly yarat: UlanishYarat;
  constructor(yarat: UlanishYarat = standart) { this.yarat = yarat; }

  snap = (): Snap => this._snap;

  /** Ulanishni so'raydi (sanagich). Qaytadi: bo'shatish funksiyasi. */
  abuna(): () => void {
    this.abunachi++;
    if (this.yopTaymer) { clearTimeout(this.yopTaymer); this.yopTaymer = null; }
    if (!this.u) this.ochish();
    let bosh = false;
    return () => {
      if (bosh) return;
      bosh = true;
      if (--this.abunachi > 0) return;
      this.yopTaymer = setTimeout(() => { this.yopTaymer = null; if (this.abunachi === 0) this.yopish(); }, YOPISH_KECHIKISH_MS);
    };
  }

  private ochish(): void {
    this.u = this.yarat(f => this.freym(f), o => this.holat(o));
    this.u.ulan();
    if (typeof document !== 'undefined') {
      this.korinish = () => { if (document.visibilityState !== 'hidden') this.u?.qaytaUlan(); };
      document.addEventListener('visibilitychange', this.korinish);
      window.addEventListener('online', this.korinish);
    }
  }

  private yopish(): void {
    this.u?.yop();
    this.u = null;
    if (this.korinish && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.korinish);
      window.removeEventListener('online', this.korinish);
    }
    this.korinish = null;
    this.oldinOchilgan = false;
    this.oq.clear();
    this.yangila({ ochiq: false, oqilmagan: 0 });
  }

  private yangila(s: Snap): void {
    if (s.ochiq === this._snap.ochiq && s.oqilmagan === this._snap.oqilmagan) return;
    this._snap = s;
    for (const f of this.snapTinglovchilar) f();
  }

  private yigindi = (): number => { let n = 0; for (const [s, v] of this.oq) if (!this.ovozsiz.has(s)) n += v; return n; };

  private holat(ochiq: boolean): void {
    // Uzilib qayta ulanganda o'tkazib yuborilgan hodisalarni bir marta qaytadan o'qish (birinchi ulanishda emas — sahifa o'zi yuklaydi).
    if (ochiq && this.oldinOchilgan) for (const f of [...this.qaytaTinglovchilar]) f();
    if (ochiq) this.oldinOchilgan = true;
    this.yangila({ ...this._snap, ochiq });
  }

  private freym(f: WsServer): void {
    if (f.t === 'salom') { this.oq = new Map(Object.entries(f.oq ?? {}).filter(([, n]) => n > 0)); this.ovozsiz = new Set(Array.isArray(f.ov) ? f.ov : []); }
    else if (f.t === 'sozlama') { if (f.sozlama.ovozsiz) this.ovozsiz.add(f.suhbat); else this.ovozsiz.delete(f.suhbat); }
    else if (f.t === 'royxat') { if (f.element.oqilmagan > 0) this.oq.set(f.element.suhbat, f.element.oqilmagan); else this.oq.delete(f.element.suhbat); }
    if (f.t === 'salom' || f.t === 'royxat' || f.t === 'sozlama') this.yangila({ ...this._snap, oqilmagan: this.yigindi() });
    for (const t of [...this.freymlar]) t(f);
  }

  yubor(f: WsKlient): boolean { return this.u?.yubor(f) ?? false; }

  /** Barcha server freymlari (suhbat sahifasi uchun). */
  tingla(cb: (f: WsServer) => void): () => void { this.freymlar.add(cb); return () => { this.freymlar.delete(cb); }; }
  /** Faqat bitta signal turi. */
  signalTingla(k: SignalTuri, cb: (kompaniya: number | null, v?: string) => void): () => void {
    return this.tingla(f => { if (f.t === 'signal' && f.k === k) cb(f.kompaniya_id ?? null, f.v); });
  }
  /** Snapshot o'zgarishi (useSyncExternalStore). */
  snapTingla = (cb: () => void): (() => void) => { this.snapTinglovchilar.add(cb); return () => { this.snapTinglovchilar.delete(cb); }; };
  /** Uzilib QAYTA ulanganda chaqiriladi. */
  qaytaTingla(cb: () => void): () => void { this.qaytaTinglovchilar.add(cb); return () => { this.qaytaTinglovchilar.delete(cb); }; }
}

export const pushMarkaz = new PushMarkaz();