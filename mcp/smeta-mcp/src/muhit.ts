/**
 * Muhit: sozlama + (dangasa) ulanish hovuzi + sessiya aktori; o'qish/yozish ishchilari.
 *
 * YOZISH (har yozuvchi tool shu yerdan o'tadi): bitta tranzaksiya →
 *   1) obyekt aniqlanadi (berilgan yoki argumentlardan) → 2) `snapshot.ol(obyekt,'mcp_oldi',…)` (mavjud bo'lsa; dry_run'da
 *   olinmaydi) → 3) amal → 4) bazadagi audit (dry_run'da yo'q) → COMMIT; dry_run — preview + ROLLBACK.
 * Himoya = snapshot va audit, rad etish emas.
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { bazaAudit } from './audit';
import type { Sozlama } from './config';
import { pgHovuz, sqlTimeoutMs, tranzaksiya, type Hovuz, type Mijoz } from './db';
import { snapshotOl } from './snapshot';

let turlarOrnatildi = false;
/** bigint/numeric → number (xavfsiz chegarada), aks holda matn qoladi. */
export function pgTurlariniOrnat(): void {
  if (turlarOrnatildi) return;
  turlarOrnatildi = true;
  const raqam = (v: string) => { const n = Number(v); return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? n : v; };
  pg.types.setTypeParser(20, raqam); // int8
  pg.types.setTypeParser(1700, raqam); // numeric
  // date — matn holida (JS Date vaqt mintaqasi bilan oyni siljitib yubormasin: «2025-09-01» → «2025-08-31T19:00Z»).
  pg.types.setTypeParser(1082, (v: string) => v);
}

/**
 * Bir obyekt uchun MCP snapshot oralig'i — 26 soat (egasi 2026-12-03: zaxira FAQAT kechasi; tungi nusxa butun kunni qoplaydi).
 * Bazadagi snapshot.ol(mcp_oldi) dedupe oynasi bilan bir xil.
 */
export const SNAPSHOT_KESH_MS = 26 * 60 * 60 * 1000;

/**
 * Audit «nima uchun»: ommaviy o'zgartiruvchi toollar uchun majburiy sabab (kamida 3 belgi, bo'sh joysiz).
 * Bo'sh/juda qisqa bo'lsa xato (SABAB_MAJBURIY) — tool hech narsa yozmaydi (dry_run ham).
 */
export function sababTekshir(sabab: string | null | undefined, tool: string): string {
  const s = (sabab ?? '').replace(/\s+/g, ' ').trim();
  if (s.length < 3) throw new Error(`SABAB_MAJBURIY — ${tool}: \`sabab\` (nima uchun o'zgartirilyapti, kamida 3 belgi) majburiy; u audit jurnaliga yoziladi.`);
  return s.slice(0, 1000);
}

export class Muhit {
  private _hovuz: Hovuz | null = null;
  aktorId: number | null;
  /** Audit uchun: MCP mijoz yorlig'i (initialize.clientInfo: «nom/versiya») — server.ts o'rnatadi. */
  mijoz: string | null = null;
  /** Audit uchun: shu Muhit (sessiya) ning qisqa identifikatori. */
  readonly sessiya: string = randomUUID().slice(0, 8);
  /**
   * Tenant doirasi: null — cheklovsiz (lokal stdio, egasining o'z kaliti). Masofaviy (Worker) serverda — OAuth bilan kirgan
   * foydalanuvchining kompaniyalari; ro'yxat beruvchi toollar (obyektlar) shu bilan filtrlanadi.
   */
  kompaniyaDoira: number[] | null = null;
  /** Remote MCP reuses the site's authoritative R2 normative reader, when supplied by its host. */
  normativQidir?: (company: number, query: string, limit: number, edition?: string) => Promise<Record<string, unknown>>;
  /** Sessiya ichida obyekt → oxirgi MCP snapshot (26 soatda bir martadan ko'p olinmaydi). */
  /** operation_id takrori (shu sessiya): `tool:operation_id` → imzo + avvalgi javob matni (tool_chaqir ishlatadi). */
  readonly amalKesh = new Map<string, { imzo: string; matn: string }>();
  private readonly snapshotKesh =new Map<number, { id: number; vaqt: number }>();
  constructor(readonly sozlama: Sozlama, private readonly hovuzYasa: (s: Sozlama) => Hovuz = (s) => { pgTurlariniOrnat(); return pgHovuz(s); }) {
    this.aktorId = sozlama.aktorId;
  }
  hovuz(): Hovuz {
    if (!this._hovuz) this._hovuz = this.hovuzYasa(this.sozlama);
    return this._hovuz;
  }
  async yop(): Promise<void> { if (this._hovuz) await this._hovuz.end(); this._hovuz = null; }

  /** Aktor talab qilinadigan joyda: yo'q bo'lsa — aniq ko'rsatma. */
  aktorKerak(): number {
    if (this.aktorId == null) throw new Error('Aktor (t2_foydalanuvchi.id) o\'rnatilmagan. `aktor` tooli bilan foydalanuvchini toping va `aktor_tanla(id)` ni chaqiring, yoki SMETA_AKTOR_ID muhit o\'zgaruvchisini o\'rnating.');
    return this.aktorId;
  }

  /**
   * O'qish tranzaksiyasi. `sqlTimeoutMs` — shu chaqiruv uchun statement_timeout (1–30 s): og'ir toollar (obyekt_holat) yoki
   * foydalanuvchi `timeout_ms` bergan holat. Berilmasa — sozlama (SMETA_SQL_TIMEOUT_MS, standart 15 s).
   */
  oqish<T>(fn: (m: Mijoz) => Promise<T>, opsiya: { sqlTimeoutMs?: number | null } = {}): Promise<T> {
    const ms = opsiya.sqlTimeoutMs != null ? sqlTimeoutMs(opsiya.sqlTimeoutMs) : this.sozlama.sqlTimeoutMs;
    return tranzaksiya(this.hovuz(), { readOnly: true, sqlTimeoutMs: ms, kontekst: { aktorId: this.aktorId }, timeoutMs: this.sozlama.timeoutMs, dbRol: this.sozlama.dbRol }, fn);
  }

  async yozish<T>(p: YozishParam, fn: (m: Mijoz, ogoh: string[]) => Promise<T>): Promise<YozishNatija<T>> {
    const ogoh: string[] = [];
    const dryRun = p.dryRun === true;
    const sabab = p.sababMajburiy ? sababTekshir(p.sabab, p.tool) : (p.sabab?.trim() || null);
    let yangiSnapshot: { obyektId: number; id: number } | null = null;
    const natija = await tranzaksiya(this.hovuz(), { rollback: dryRun, kontekst: { aktorId: this.aktorId }, timeoutMs: this.sozlama.timeoutMs, dbRol: this.sozlama.dbRol }, async (m) => {
      const obyektId = typeof p.obyektId === 'function' ? await p.obyektId(m) : p.obyektId ?? null;
      let snapshotId: number | null = null;
      const kesh = obyektId != null ? this.snapshotKesh.get(obyektId) : undefined;
      if (obyektId != null && !dryRun && p.snapshot !== false && kesh && Date.now() - kesh.vaqt < SNAPSHOT_KESH_MS) {
        // Sessiyada shu obyektga 26 soat ichida snapshot olingan — qaytish nuqtasi o'sha (prodni bo'g'maslik uchun).
        snapshotId = kesh.id;
      } else if (obyektId != null && !dryRun && p.snapshot !== false) {
        const s = await snapshotOl(m, obyektId, 'mcp_oldi', `${p.tool}${p.izoh ? ': ' + p.izoh : ''}`.slice(0, 500), this.aktorId ? `mcp:actor:${this.aktorId}` : 'mcp');
        snapshotId = s.id;
        if (s.id != null) yangiSnapshot = { obyektId, id: s.id };
        if (s.ogohlantirish) ogoh.push(s.ogohlantirish);
      } else if (obyektId == null && !dryRun && p.snapshot !== false) {
        ogoh.push('obyekt aniqlanmadi — snapshot olinmadi (obyekt_id bering).');
      }
      const natija = await fn(m, ogoh);
      let auditBaza = false;
      if (!dryRun) auditBaza = await bazaAudit(m, { obyektId, tool: p.tool, args: p.args, natija: JSON.stringify(natija ?? null).slice(0, 1000), aktorId: this.aktorId, sabab, mijoz: this.mijoz, sessiya: this.sessiya });
      return {
        dry_run: dryRun,
        ...(dryRun ? { izoh: 'dry_run: o\'zgarishlar ROLLBACK qilindi (bazaga yozilmadi), snapshot olinmadi.' } : {}),
        obyekt_id: obyektId, snapshot_id: snapshotId, audit_baza: auditBaza, ogohlantirishlar: ogoh, natija,
      };
    });
    // Faqat COMMIT bo'lgach keshlanadi (ROLLBACK bo'lgan snapshot id qaytish nuqtasi bo'la olmaydi).
    const ys = yangiSnapshot as { obyektId: number; id: number } | null; // closure ichida o'rnatiladi
    if (ys) this.snapshotKesh.set(ys.obyektId, { id: ys.id, vaqt: Date.now() });
    return natija;
  }
}

export type YozishParam = {
  tool: string;
  args: unknown;
  dryRun?: boolean;
  /** Snapshot uchun obyekt (yoki uni tranzaksiya ichida aniqlovchi funksiya). */
  obyektId?: number | null | ((m: Mijoz) => Promise<number | null>);
  izoh?: string;
  /** false — snapshot so'ralmaydi (masalan snapshot_qaytar o'zi). */
  snapshot?: boolean;
  /** «Nima uchun» (audit jurnaliga birinchi darajali maydon bo'lib yoziladi). */
  sabab?: string | null;
  /** true — bo'sh sabab rad etiladi (ommaviy o'zgartiruvchi toollar). */
  sababMajburiy?: boolean;
};

export type YozishNatija<T> = {
  dry_run: boolean; izoh?: string; obyekt_id: number | null; snapshot_id: number | null; audit_baza: boolean;
  ogohlantirishlar: string[]; natija: T;
};
