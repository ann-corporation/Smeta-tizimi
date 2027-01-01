/**
 * Usta oflayn navbati: kiritmalar IndexedDB'da saqlanadi (brauzer yopilsa ham yo'qolmaydi) va internet qaytganda
 * serverga yuboriladi. Har yozuv O'Z operation_id'siga ega — qayta yuborish xavfsiz (server idempotent: takror = bitta natija).
 * Pul ma'lumoti saqlanmaydi (faqat hajm, material nomi, izoh, foto). Xotira zaxirasi: IndexedDB yo'q bo'lsa (private rejim) RAM.
 */
import { urinishTugadi } from '../qayta-urinish';

export type NavbatTur = 'fakt' | 'zayavka' | 'naryad' | 'tabel' | 'darvoza' | 'geodez' | 'lab' | 'maydon';
export type NavbatYozuv = {
  /** operation_id (UUID) — yozuv kaliti va server idempotentlik kaliti. */
  id: string;
  tur: NavbatTur;
  kompaniyaId: number;
  obyektId: number;
  payload: Record<string, unknown>;
  /** Siqilgan foto (ixtiyoriy) — serverga avval yuklanadi, keyin hujjat id yozuvga qo'shiladi. */
  foto?: Blob | null;
  fotoOperationId?: string;
  fotoHujjatId?: number | null;
  /** Kim yozgan: bitta telefonda ikki odam navbatma-navbat kirsa, birining yozuvi boshqasi nomidan ketmasin. Eski yozuvlarda yo'q. */
  egasi?: number | null;
  yaratildi: number;
  urinish: number;
  /** Birinchi vaqtinchalik xato vaqti — umumiy muddat chegarasi shundan (oflayn yotgan vaqt hisobga kirmaydi). */
  birinchiXato?: number;
  /** Server qat'iy rad etdi (qayta urinish foydasiz) — foydalanuvchiga ko'rsatiladi. */
  xato?: string | null;
};

export interface NavbatOmbor {
  hammasi(): Promise<NavbatYozuv[]>;
  qosh(y: NavbatYozuv): Promise<void>;
  yangila(y: NavbatYozuv): Promise<void>;
  ochir(id: string): Promise<void>;
}

export function xotiraOmbor(): NavbatOmbor {
  const m = new Map<string, NavbatYozuv>();
  return {
    async hammasi() { return [...m.values()].sort((a, b) => a.yaratildi - b.yaratildi); },
    async qosh(y) { m.set(y.id, y); },
    async yangila(y) { m.set(y.id, y); },
    async ochir(id) { m.delete(id); },
  };
}

const DB_NOM = 'smeta-usta-navbat'; const JADVAL = 'navbat'; const KESH_JADVAL = 'kesh';

function idbOmbor(dbNom: string): NavbatOmbor | null {
  if (typeof indexedDB === 'undefined') return null;
  const ochish = () => new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(dbNom, 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(JADVAL)) r.result.createObjectStore(JADVAL, { keyPath: 'id' });
      if (!r.result.objectStoreNames.contains(KESH_JADVAL)) r.result.createObjectStore(KESH_JADVAL, { keyPath: 'kalit' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const amal = async <T,>(rejim: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await ochish();
    return new Promise<T>((res, rej) => {
      const tx = db.transaction(JADVAL, rejim); const rq = f(tx.objectStore(JADVAL));
      tx.oncomplete = () => { db.close(); res(rq.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
      tx.onabort = () => { db.close(); rej(tx.error); };
    });
  };
  return {
    async hammasi() { return ((await amal('readonly', (s) => s.getAll())) as NavbatYozuv[]).sort((a, b) => a.yaratildi - b.yaratildi); },
    async qosh(y) { await amal('readwrite', (s) => s.put(y)); },
    async yangila(y) { await amal('readwrite', (s) => s.put(y)); },
    async ochir(id) { await amal('readwrite', (s) => s.delete(id)); },
  };
}

/** IndexedDB, ishlamasa (private rejim, kvota) — RAM zaxirasi (sahifa yopilguncha). `dbNom` — boshqa ekranning o'z navbati (darvoza): yozuvlar aralashmaydi. */
export function navbatOmbori(dbNom: string = DB_NOM): NavbatOmbor {
  const idb = idbOmbor(dbNom); const ram = xotiraOmbor();
  if (!idb) return ram;
  const xavfsiz = async <T,>(f: () => Promise<T>, zaxira: () => Promise<T>): Promise<T> => { try { return await f(); } catch { return zaxira(); } };
  return {
    // Bitta yozuv bir marta: RAM dagi nusxa (IndexedDB yozolmagan payt) bazadagini almashtiradi.
    hammasi: async () => xavfsiz(async () => [...new Map([...await idb.hammasi(), ...await ram.hammasi()].map((y) => [y.id, y])).values()], () => ram.hammasi()),
    qosh: (y) => xavfsiz(() => idb.qosh(y), () => ram.qosh(y)),
    // RAM ga faqat o'zi RAM da turgan (yoki bazaga yozilmagan) yozuv kiradi — aks holda har qator ikkilanadi.
    yangila: async (y) => {
      if ((await ram.hammasi()).some((x) => x.id === y.id)) await ram.yangila(y);
      await xavfsiz(() => idb.yangila(y), () => ram.yangila(y));
    },
    ochir: async (id) => { await ram.ochir(id).catch(() => undefined); await xavfsiz(() => idb.ochir(id), async () => undefined); },
  };
}

/** Shu odamning navbati: o'z yozuvlari (va egasi yozilmagan eskilari); boshqa odamniki telefonda uning o'zini kutadi. */
export function ozNavbati(ombor: NavbatOmbor, foydalanuvchiId: number | null): NavbatOmbor {
  /* Prorab ekrani shu omborga egasini payload.aktorId da yozadi (lib/quruvchi/maydon-navbat.ts). */
  const egasi = (y: NavbatYozuv) => y.egasi ?? (y.payload.aktorId as number | null | undefined) ?? null;
  return { ...ombor, hammasi: async () => (await ombor.hammasi()).filter((y) => egasi(y) == null || egasi(y) === foydalanuvchiId), qosh: (y) => ombor.qosh({ ...y, egasi: foydalanuvchiId }) };
}

export type YuborNatija =
  | { ok: true }
  /** Vaqtinchalik (tarmoq/server) — navbatda qoladi, keyinroq qayta uriniladi. */
  | { ok: false; qayta: true; xato: string }
  /** Qat'iy rad (ruxsat yo'q, noto'g'ri qator) — qayta urinish foydasiz, foydalanuvchiga ko'rsatiladi. */
  | { ok: false; qayta: false; xato: string };

export type SyncHisobot = { yuborildi: number; qoldi: number; rad: number };

/** Navbatni ketma-ket yuboradi. Birinchi vaqtinchalik xatoda to'xtaydi (tartib va tarmoq tejaladi). Bir vaqtda bitta sync. */
const ishda = new Map<string, Promise<SyncHisobot>>();
export function navbatniYubor(ombor: NavbatOmbor, yubor: (y: NavbatYozuv) => Promise<YuborNatija>, onlayn: () => boolean = () => (typeof navigator === 'undefined' ? true : navigator.onLine), qulf = 'usta'): Promise<SyncHisobot> {
  const joriy = ishda.get(qulf);
  if (joriy) return joriy;
  const yangi = (async () => {
    const h: SyncHisobot = { yuborildi: 0, qoldi: 0, rad: 0 };
    const royxat = (await ombor.hammasi()).filter((y) => !y.xato);
    for (const y of royxat) {
      if (!onlayn()) break;
      const r = await yubor(y).catch((e): YuborNatija => ({ ok: false, qayta: true, xato: e instanceof Error ? e.message : String(e) }));
      if (r.ok) { await ombor.ochir(y.id); h.yuborildi++; continue; }
      if (!r.qayta) { await ombor.yangila({ ...y, xato: r.xato, urinish: y.urinish + 1 }); h.rad++; continue; }
      /* Chegara: cheksiz qayta urinilmaydi - yozuv sababi bilan rad ro'yxatiga o'tadi (qo'lda qayta yuboriladi). */
      const birinchiXato = y.birinchiXato ?? Date.now();
      if (urinishTugadi(y.urinish + 1, birinchiXato)) { await ombor.yangila({ ...y, xato: r.xato, urinish: y.urinish + 1, birinchiXato }); h.rad++; continue; }
      await ombor.yangila({ ...y, urinish: y.urinish + 1, birinchiXato });
      break;
    }
    h.qoldi = (await ombor.hammasi()).filter((y) => !y.xato).length;
    return h;
  })().finally(() => { ishda.delete(qulf); });
  ishda.set(qulf, yangi);
  return yangi;
}

/**
 * Oflayn ko'rinish keshi (navbat bilan BIR IndexedDB): oxirgi yuklangan ro'yxat. Faqat ko'rsatish uchun; pul YO'Q (chaqiruvchi yozishdan oldin
 * summani olib tashlaydi). IndexedDB bo'lmasa — RAM. Xato jim.
 */
const keshRam = new Map<string, unknown>();
async function keshAmal<T>(rejim: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB_NOM, 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(JADVAL)) r.result.createObjectStore(JADVAL, { keyPath: 'id' });
      if (!r.result.objectStoreNames.contains(KESH_JADVAL)) r.result.createObjectStore(KESH_JADVAL, { keyPath: 'kalit' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return new Promise<T>((res, rej) => {
    const tx = db.transaction(KESH_JADVAL, rejim); const rq = f(tx.objectStore(KESH_JADVAL));
    tx.oncomplete = () => { db.close(); res(rq.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; tx.onabort = () => { db.close(); rej(tx.error); };
  });
}
export async function keshYoz(kalit: string, qiymat: unknown): Promise<void> {
  keshRam.set(kalit, qiymat);
  if (typeof indexedDB === 'undefined') return;
  try { await keshAmal('readwrite', (s) => s.put({ kalit, qiymat, vaqt: Date.now() })); } catch { /* RAM da qoldi */ }
}
export async function keshOqi<T>(kalit: string): Promise<T | null> {
  if (typeof indexedDB !== 'undefined') {
    try { const r = await keshAmal<{ qiymat: T } | undefined>('readonly', (s) => s.get(kalit)); if (r) return r.qiymat; } catch { /* RAM ga tushamiz */ }
  }
  return (keshRam.get(kalit) as T | undefined) ?? null;
}