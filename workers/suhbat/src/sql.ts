/**
 * Durable Object SQLite ustidan kichik moslagich. Yadro (chat-core, user-core) faqat shu interfeysni biladi —
 * shuning uchun testlarda xuddi shu SQL `node:sqlite` bilan tekshiriladi (DO runtime kerak emas).
 */
export type SqlQiymat = string | number | null;
export type Qator = Record<string, SqlQiymat>;

export interface Sql {
  /** Bitta so'rov; natija qatorlari (natija bo'lmasa — bo'sh massiv). */
  exec<T extends Qator = Qator>(sorov: string, ...qiymatlar: SqlQiymat[]): T[];
}

/** `ctx.storage.sql` → Sql. */
export function doSql(storage: { exec(q: string, ...b: unknown[]): { toArray(): unknown[] } }): Sql {
  return { exec: <T extends Qator>(q: string, ...b: SqlQiymat[]) => storage.exec(q, ...b).toArray() as T[] };
}

export function bitta<T extends Qator>(qatorlar: T[]): T | null {
  return qatorlar.length ? qatorlar[0] : null;
}
