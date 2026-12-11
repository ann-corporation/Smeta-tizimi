/**
 * Postgres ulanishi va tranzaksiya konteksti.
 *
 * Kontekst mavjud Cloudflare API (functions/api/sb-yoz.ts) bilan bir xil: RPC'lar service_role kaliti bilan chaqiriladi,
 * aktor esa parametr sifatida (p_actor_id / p_kim) uzatiladi — prod RPC'larning birortasi auth.uid() ishlatmaydi.
 * Shunga qaramay `request.jwt.claims` service_role bilan o'rnatiladi (auth.role() ga tayanadigan kod uchun), va
 * triggerlar «kim/qayerdan» ni bilishi uchun `t2.manba='baza'` (t2_ozgarish_manba_check ruxsat etgan qiymat — 'mcp' rad etiladi; to'g'ridan-to'g'ri baza yozuvi),
 * MCP ekanligi esa `t2.kim='mcp:actor:<id>'` da saqlanadi.
 */
import pg from 'pg';
import type { Sozlama } from './config';

export type SorovNatija<T = Record<string, unknown>> = { rows: T[]; rowCount: number | null; fields?: Array<{ name: string }> };

export interface Mijoz {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<SorovNatija<T>>;
  release(): void;
}

export interface Hovuz {
  connect(): Promise<Mijoz>;
  end(): Promise<void>;
}

export type Kontekst = { aktorId: number | null };

/** pg.Pool (ulanish satri faqat shu yerda ishlatiladi; hech qayerga yozilmaydi). */
export function pgHovuz(s: Sozlama): Hovuz {
  if (!s.dbUrl) throw new Error('SMETA_DB_URL muhit o\'zgaruvchisi o\'rnatilmagan (README: «Sozlash»).');
  const u = new URL(s.dbUrl);
  // sslmode URL'da bo'lsa pg ssl obyektini bosib ketadi — TLS sozlamasini o'zimiz beramiz.
  for (const k of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) u.searchParams.delete(k);
  const lokal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  const pool = new pg.Pool({
    connectionString: u.toString(),
    ssl: lokal ? false : s.sslVerify ? true : { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
    application_name: 'smeta-mcp',
  });
  // Pool xatosi jarayonni yiqitmasin (xabar maxfiy qiymatsiz — ulanish satri xatoga qo'shilmaydi).
  pool.on('error', () => undefined);
  return pool as unknown as Hovuz;
}

/** O'qish tranzaksiyasi himoyasi (prod DB IO-starved: 50–60 s diagnostik so'rovlar bazani yiqitgan). */
export const SQL_TIMEOUT_STANDART_MS = 15_000;
export const SQL_TIMEOUT_MAX_MS = 30_000;
export const LOCK_TIMEOUT_MS = 3_000;
/** Yozish tranzaksiyasida blokirovka kutish chegarasi: boshqa jarayon qulfni ushlab tursa, butun statement_timeout (25–120 s) emas, 10 s dan so'ng aniq xato. */
export const YOZISH_LOCK_TIMEOUT_MS = 10_000;
export const IDLE_TX_TIMEOUT_MS = 60_000;
/**
 * Har MCP tranzaksiyasi uchun work_mem. `postgres` roli standarti 2184kB — sort/hash/materialized CTE diskka to'kiladi
 * (2026-12-09..11: 17.5 GB temp / 41 soat). Prod'da o'lchandi (t2_f2_qoralama_yangila_v1, akt 7101 qator): 2184kB -> 85.7 MB temp,
 * 16MB -> 0 temp. 16MB: bir tugun uchun; hovuz max 4 ulanish, bir vaqtda 1-2 tranzaksiya — Free tarifda xavfsiz (authenticator: 8MB).
 * temp_file_limit qo'yilmaydi: `postgres` (superuser emas) uni SET qila olmaydi (42501, prod'da tekshirildi) — qo'yish har tranzaksiyani yiqitardi.
 */
export const MCP_WORK_MEM = '16MB';
/** sql_oqish: so'rov vaqt chegarasidan oshdi (57014) — agentga: so'rov juda og'ir, obyekt_id bo'yicha toraytiring. (sql_oqish allaqachon 15 s statement_timeout bilan — qattiqlashtirilmadi.) */
export function ogirSorovXabari(ms: number): string {
  return `VAQT_OSHDI: so'rov ${Math.round(ms / 1000)} s chegarasidan oshdi — u juda og'ir va bazani himoya qilish uchun to'xtatildi. `
    + 'Maslahat: so\'rovni `obyekt_id` bo\'yicha toraytiring (WHERE obyekt_id = …), faqat kerakli ustunlarni tanlang, LIMIT bering va butun jadvalni '
    + 'aylanib o\'tmang (ORDER BY/GROUP BY/DISTINCT katta jadvalda diskka to\'kiladi). Faqat zarur bo\'lsa `timeout_ms` (≤30000) bilan qayta urinib ko\'ring.';
}

/** O'qish so'rovi vaqt chegarasi (ms): berilmasa 15 s, eng ko'pi 30 s, eng kami 1 s. */
export function sqlTimeoutMs(v?: number | null): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return SQL_TIMEOUT_STANDART_MS;
  return Math.min(SQL_TIMEOUT_MAX_MS, Math.max(1000, Math.floor(n)));
}

/** Foydalanuvchiga: so'rov vaqt chegarasidan oshdi (57014) — nima bo'ldi, chegara qancha, nima qilish kerak. */
export function timeoutXabari(ms: number, yozish = false): string {
  const s = Math.round(ms / 1000);
  return yozish
    ? `VAQT_OSHDI: yozish amali ${s} s ichida tugamadi va ROLLBACK qilindi (bazaga hech narsa yozilmadi). Maslahat: avval dry_run bilan tekshiring, qatorlar sonini kamaytiring yoki bo'laklab yuboring; bir necha daqiqadan so'ng qayta urinib ko'ring (baza band bo'lishi mumkin).`
    : `VAQT_OSHDI: so'rov ${s} s chegarasidan oshdi — bazani himoya qilish uchun to'xtatildi. Maslahat: torroq filtr (obyekt_id, bo'lim, davr) yoki LIMIT bering; \`timeout_ms\` (eng ko'pi ${SQL_TIMEOUT_MAX_MS / 1000} s) bilan qayta urinib ko'ring; bir marta sovuq keshda sekin bo'lsa, ikkinchi urinish tezroq bo'ladi.`;
}

/** pg xatosi vaqt chegarasi/blokirovka bo'lsa — do'stona (Uzbekcha, maslahatli) xabar bilan almashtiradi (aks holda o'zgarishsiz). */
export function himoyaXatosi(e: unknown, ms: number, yozish = false): unknown {
  const kod = e && typeof e === 'object' ? String((e as { code?: unknown }).code ?? '') : '';
  if (kod === '57014') return Object.assign(new Error(timeoutXabari(ms, yozish)), { code: kod });
  if (kod === '55P03') {
    const lt = yozish ? YOZISH_LOCK_TIMEOUT_MS : LOCK_TIMEOUT_MS;
    return Object.assign(new Error(`BLOKIROVKA: boshqa jarayon shu yozuvni ushlab turibdi — ${lt / 1000} s ichida qulf olinmadi${yozish ? ' (hech narsa yozilmadi)' : ''}. Maslahat: 10–30 s kutib qayta urinib ko'ring; takrorlansa, saytda shu obyekt ochiq/hisoblanayotganini tekshiring.`), { code: kod });
  }
  if (kod === '25P03') return Object.assign(new Error('TRANZAKSIYA_UZOQ_KUTDI: tranzaksiya so\'rovlar orasida juda uzoq kutdi va yopildi. Maslahat: amalni qayta chaqiring.'), { code: kod });
  return e;
}

export type TxOpsiya = {
  /** READ ONLY tranzaksiya (o'qish toollari). */
  readOnly?: boolean;
  /** Faqat readOnly: statement_timeout (ms); standart 15 s, eng ko'pi 30 s. */
  sqlTimeoutMs?: number;
  /** Oxirida ROLLBACK (dry_run). */
  rollback?: boolean;
  kontekst: Kontekst;
  timeoutMs: number;
  dbRol?: string | null;
};

/** Tranzaksiya boshidagi kontekst so'rovlari (testda tekshiriladi). */
export function kontekstSorovlari(o: TxOpsiya): Array<{ sql: string; params: unknown[] }> {
  const aktor = o.kontekst.aktorId;
  const claims = JSON.stringify({ role: 'service_role', ...(aktor ? { t2_actor_id: aktor } : {}) });
  const kim = aktor ? `mcp:actor:${aktor}` : 'mcp';
  const out: Array<{ sql: string; params: unknown[] }> = o.readOnly
    ? [
      { sql: 'BEGIN TRANSACTION READ ONLY', params: [] },
      // Server tomondagi himoya: foydalanuvchi SQL'iga bog'liq emas — har o'qish tranzaksiyasining birinchi buyruqlari.
      { sql: `SET LOCAL statement_timeout = '${sqlTimeoutMs(o.sqlTimeoutMs)}ms'`, params: [] },
      { sql: `SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`, params: [] },
      { sql: `SET LOCAL idle_in_transaction_session_timeout = '${IDLE_TX_TIMEOUT_MS}ms'`, params: [] },
      { sql: "select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.role', 'service_role', true), set_config('t2.manba', 'baza', true), set_config('t2.kim', $2, true)",
        params: [claims, kim] },
      { sql: `SET LOCAL work_mem = '${MCP_WORK_MEM}'`, params: [] },
    ]
    : [
      { sql: 'BEGIN', params: [] },
      { sql: "select set_config('statement_timeout', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.jwt.claim.role', 'service_role', true), set_config('t2.manba', 'baza', true), set_config('t2.kim', $3, true)",
        params: [String(Math.max(1000, Math.floor(o.timeoutMs))), claims, kim] },
      { sql: `SET LOCAL lock_timeout = '${YOZISH_LOCK_TIMEOUT_MS}ms'`, params: [] },
      // Mijoz (MCP tool chaqiruvi) uzilsa tranzaksiya bazada ochiq qolib advisory qulfni ushlab turmasin (2026-12-09 №40 hodisasi).
      { sql: `SET LOCAL idle_in_transaction_session_timeout = '${IDLE_TX_TIMEOUT_MS}ms'`, params: [] },
      { sql: `SET LOCAL work_mem = '${MCP_WORK_MEM}'`, params: [] },
    ];
  if (o.dbRol) out.push({ sql: `set local role "${o.dbRol.replace(/"/g, '')}"`, params: [] });
  return out;
}

/**
 * Kirish SQL'ini BITTA buyruq sifatida bajaradi (MCP-QA-01): haqiqiy pg ulanishida extended protocol — Postgres
 * ko'p buyruqli matnni o'zi rad etadi («cannot insert multiple commands into a prepared statement»), shuning uchun
 * `…; COMMIT; UPDATE …` bilan tranzaksiyadan chiqib bo'lmaydi. Tranzaksiya buyrug'i (COMMIT/BEGIN/…) ham rad etiladi.
 */
export async function bittaSorov<T = Record<string, unknown>>(m: Mijoz, sql: string, params: unknown[] | undefined, tbuyruq: (s: string) => string | null): Promise<SorovNatija<T>> {
  const t = tbuyruq(sql);
  if (t) throw new Error(`Tranzaksiya buyrug'i (${t.toUpperCase()}) ruxsat etilmaydi: MCP har amalni o'zi ochgan tranzaksiyada bajaradi (dry_run/READ ONLY kafolati).`);
  if (m instanceof pg.Client) {
    return (m as unknown as { query: (c: unknown) => Promise<SorovNatija<T>> }).query({ text: sql, values: params ?? [], queryMode: 'extended' });
  }
  return m.query<T>(sql, params ?? []);
}

/** Tranzaksiya belgisi: now() tranzaksiya boshlangan vaqt + backend pid — chegara buzilsa (COMMIT/BEGIN) o'zgaradi. */
const BELGI_SQL = "select now()::text || ':' || pg_backend_pid()::text as b";

/** fn ni bitta tranzaksiyada bajaradi: COMMIT (yoki rollback=true bo'lsa ROLLBACK); xatoda ROLLBACK. */
export async function tranzaksiya<T>(hovuz: Hovuz, o: TxOpsiya, fn: (m: Mijoz) => Promise<T>): Promise<T> {
  const m = await hovuz.connect();
  let ochiq = false;
  try {
    for (const s of kontekstSorovlari(o)) { await m.query(s.sql, s.params); ochiq = true; }
    const oldin = (await m.query<{ b: string }>(BELGI_SQL)).rows?.[0]?.b;
    const natija = await fn(m);
    const keyin = (await m.query<{ b: string }>(BELGI_SQL)).rows?.[0]?.b;
    if (oldin != null && keyin != null && oldin !== keyin) {
      throw new Error('Tranzaksiya chegarasi buzildi: so\'rov ichida COMMIT/ROLLBACK/BEGIN bajarilgan — ba\'zi o\'zgarishlar allaqachon '
        + 'yozilgan bo\'lishi mumkin (snapshot/audit/dry_run kafolati amal qilmaydi). Snapshot ro\'yxatini tekshiring.');
    }
    await m.query(o.rollback || o.readOnly ? 'ROLLBACK' : 'COMMIT');
    ochiq = false;
    return natija;
  } catch (e) {
    if (ochiq) await m.query('ROLLBACK').catch(() => undefined);
    throw o.readOnly ? himoyaXatosi(e, sqlTimeoutMs(o.sqlTimeoutMs)) : himoyaXatosi(e, o.timeoutMs, true);
  } finally {
    m.release();
  }
}

/** Ichki SAVEPOINT: muvaffaqiyatsiz bo'lsa faqat shu qism qaytariladi (masalan ixtiyoriy audit yozuvi). */
export async function savepoint<T>(m: Mijoz, nom: string, fn: () => Promise<T>): Promise<{ ok: true; natija: T } | { ok: false; xato: unknown }> {
  await m.query(`SAVEPOINT ${nom}`);
  try {
    const natija = await fn();
    await m.query(`RELEASE SAVEPOINT ${nom}`);
    return { ok: true, natija };
  } catch (xato) {
    await m.query(`ROLLBACK TO SAVEPOINT ${nom}`);
    return { ok: false, xato };
  }
}

/**
 * Qismiy vaqt byudjeti: `fn` ni SAVEPOINT ichida, alohida statement_timeout (ms) bilan bajaradi. Chegaradan oshsa — butun tranzaksiya
 * yiqilmaydi: `{ ok:false, vaqtOshdi:true }` qaytadi (asosiy natijaning ixtiyoriy qismi uchun, masalan obyekt_holat dagi nakopitelniy).
 * Muvaffaqiyatda tashqi statement_timeout qayta tiklanadi.
 */
export async function byudjetBilan<T>(m: Mijoz, nom: string, ms: number, tashqiMs: number, fn: () => Promise<T>): Promise<{ ok: true; natija: T } | { ok: false; vaqtOshdi: boolean; xato: unknown }> {
  const r = await savepoint(m, nom, async () => {
    await m.query("select set_config('statement_timeout', $1, true)", [`${Math.max(1000, Math.floor(ms))}ms`]);
    return fn();
  });
  // ROLLBACK TO SAVEPOINT SET LOCAL ni ham qaytaradi; muvaffaqiyatda esa qo'lda tiklaymiz.
  if (r.ok) await m.query("select set_config('statement_timeout', $1, true)", [`${Math.max(1000, Math.floor(tashqiMs))}ms`]);
  if (r.ok) return r;
  const kod = r.xato && typeof r.xato === 'object' ? String((r.xato as { code?: unknown }).code ?? '') : '';
  return { ok: false, vaqtOshdi: kod === '57014', xato: r.xato };
}
