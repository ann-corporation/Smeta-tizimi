/**
 * Haqiqiy-baza smoke test (QURAI_LIVE_DB=1 va SMETA_DB_URL kerak; aks holda `describe.skipIf` bilan tashlanadi va vitest.config sukut bo'yicha chiqaradi).
 *
 * Kafolatlar (prod jadvallarida count/max(id) solishtirilmaydi):
 *  - Har o'qish tooli (va yozuvchi toollarning o'qish amali) haqiqiy `BEGIN TRANSACTION READ ONLY` ichida ishlaydi;
 *    tranzaksiya ichida `select current_setting('transaction_read_only')` = `'on'` bo'lishi to'g'ridan-to'g'ri tasdiqlanadi.
 *  - Birorta chaqiruv `COMMIT` qilsa hovuz proksisi darhol xato beradi.
 *  - Har tool alohida `it(...)` da; oxirida `tool | ms | ok` jadvali chop etiladi (20s dan sekinlari belgilanadi).
 *  - `42703` (ustun yo'q), `42P01` (jadval yo'q), `25P02` (tranzaksiya abort) bo'lsa test darhol yiqiladi.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sozlamaOqi } from '../src/config';
import { pgHovuz, type Hovuz, type Mijoz } from '../src/db';
import { Muhit, pgTurlariniOrnat } from '../src/muhit';
import { TOOLLAR } from '../src/server';
import { toolChaqir } from '../src/tool';

const DB_URL = process.env.SMETA_DB_URL?.trim();
// Jonli baza faqat aniq ruxsat bilan: QURAI_LIVE_DB=1 (SMETA_DB_URL muhitda turgani yetarli emas — 2026-12-03 agent oddiy
// `vitest run` bilan IO tanqis prod pool'ga ulanib ketgan). vitest.config.mjs ham bu faylni sukut bo'yicha chiqarib tashlaydi.
const JONLI = process.env.QURAI_LIVE_DB === '1' && !!DB_URL;

const SQL_XATO_RE = /\b(42703|42P01|25P02)\b|column .* does not exist|relation .* does not exist|current transaction is aborted/i;

type Fixture = {
  aktorId: number;
  superadminId: number | null;
  kompaniyaId: number;
  obyektId: number;
  aktId: number | null;
  qatorId: number | null;
  bolimId: number | null;
  skladId: number | null;
  aosrId: number | null;
  shartnomaId: number | null;
};

type TxHolat = {
  roTasdiqSoni: number;
  rollbackSoni: number;
  commitSoni: number;
};

type NatijaSatr = {
  tool: string;
  ms: number;
  ok: boolean;
  sekin: boolean;
  izoh: string;
};

function tekshiruvchiHovuz(asosiy: Hovuz, holat: TxHolat): Hovuz {
  return {
    async connect() {
      const m = await asosiy.connect();
      let ro = false;
      const proksi: Mijoz = {
        async query(sql: string, params?: unknown[]) {
          if (sql === 'BEGIN TRANSACTION READ ONLY') ro = true;
          else if (sql === 'BEGIN') ro = false;
          if (sql === 'ROLLBACK' || sql === 'COMMIT') {
            if (sql === 'COMMIT') {
              holat.commitSoni += 1;
              await m.query('ROLLBACK').catch(() => undefined);
              throw new Error('SMOKE_XAVFSIZLIK: smoke test ichida COMMIT taqiqlangan!');
            }
            const c = await m.query<{ r: string }>("select current_setting('transaction_read_only') as r");
            const pgRo = c.rows[0]?.r === 'on';
            expect(ro, 'Tranzaksiya BEGIN TRANSACTION READ ONLY bilan ochilmagan').toBe(true);
            expect(pgRo, "Postgres transaction_read_only <> 'on'").toBe(true);
            holat.roTasdiqSoni += 1;
            holat.rollbackSoni += 1;
          }
          return m.query(sql, params);
        },
        release() {
          m.release();
        },
      };
      return proksi;
    },
    async end() {
      await asosiy.end();
    },
  };
}

describe.skipIf(!JONLI)('Haqiqiy-baza READ ONLY smoke test', () => {
  let mu: Muhit;
  let fix: Fixture;
  const txHolat: TxHolat = { roTasdiqSoni: 0, rollbackSoni: 0, commitSoni: 0 };
  const jadval: NatijaSatr[] = [];

  beforeAll(async () => {
    const s = { ...sozlamaOqi(process.env), auditFayl: null, timeoutMs: 180_000 };
    mu = new Muhit(s, (cfg) => {
      pgTurlariniOrnat();
      return tekshiruvchiHovuz(pgHovuz(cfg), txHolat);
    });
    fix = await mu.oqish(async (m) => {
      const aRow = (await m.query<{ kompaniya_id: number; foydalanuvchi_id: number }>(
        "select z.kompaniya_id, z.foydalanuvchi_id from public.t2_azolik z join public.t2_obyekt o on o.kompaniya_id = z.kompaniya_id where z.holat = 'faol' and z.rol in ('owner', 'admin', 'boss', 'director', 'pto') order by z.kompaniya_id, z.foydalanuvchi_id limit 1",
      )).rows[0];
      if (!aRow) throw new Error('Smoke fixture topilmadi: faol kompaniya/aktor yo\'q');
      const kompaniyaId = Number(aRow.kompaniya_id);
      const envAktor = s.aktorId;
      let aktorId = Number(aRow.foydalanuvchi_id);
      if (envAktor) {
        const bor = (await m.query<{ foydalanuvchi_id: number }>("select foydalanuvchi_id from public.t2_azolik where kompaniya_id = $1 and foydalanuvchi_id = $2 and holat = 'faol' limit 1", [kompaniyaId, envAktor])).rows[0];
        if (bor) aktorId = Number(bor.foydalanuvchi_id);
      }
      const obRow = (await m.query<{ id: number }>(
        "select o.id from public.t2_obyekt o where o.kompaniya_id = $1 order by exists(select 1 from public.t2_akt a where a.obyekt_id = o.id and a.tur = 'f2') desc, exists(select 1 from public.t2_qator q where q.obyekt_id = o.id and coalesce(q.versiya_holat, 'faol') = 'faol') desc, o.id limit 1",
        [kompaniyaId],
      )).rows[0];
      if (!obRow) throw new Error(`Kompaniya #${kompaniyaId} da obyekt topilmadi`);
      const obyektId = Number(obRow.id);
      const aktRow = (await m.query<{ id: number }>("select id from public.t2_akt where obyekt_id = $1 and tur = 'f2' order by id desc limit 1", [obyektId])).rows[0];
      const qRow = (await m.query<{ id: number }>("select id from public.t2_qator where obyekt_id = $1 and coalesce(versiya_holat, 'faol') = 'faol' order by id limit 1", [obyektId])).rows[0];
      const bolRow = (await m.query<{ id: number }>("select id from public.t2_qator where obyekt_id = $1 and tur = 'rz' and coalesce(versiya_holat, 'faol') = 'faol' order by id limit 1", [obyektId])).rows[0];
      const skRow = (await m.query<{ id: number }>("select id from public.t2_sklad_mustaqil where kompaniya_id = $1 and holat = 'faol' order by id limit 1", [kompaniyaId])).rows[0];
      const aosrRow = (await m.query<{ id: number }>('select id from public.t2_aosr where obyekt_id = $1 order by id desc limit 1', [obyektId])).rows[0];
      const shRow = (await m.query<{ id: number }>('select id from public.t2_shartnoma where kompaniya_id = $1 order by id desc limit 1', [kompaniyaId])).rows[0];
      const saRow = (await m.query<{ foydalanuvchi_id: number }>(
        "select a.foydalanuvchi_id from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id where a.holat = 'faol' and a.rol = 'superadmin' and u.holat = 'faol' order by a.foydalanuvchi_id limit 1",
      )).rows[0];
      return {
        aktorId,
        superadminId: saRow ? Number(saRow.foydalanuvchi_id) : null,
        kompaniyaId,
        obyektId,
        aktId: aktRow ? Number(aktRow.id) : null,
        qatorId: qRow ? Number(qRow.id) : null,
        bolimId: bolRow ? Number(bolRow.id) : null,
        skladId: skRow ? Number(skRow.id) : null,
        aosrId: aosrRow ? Number(aosrRow.id) : null,
        shartnomaId: shRow ? Number(shRow.id) : null,
      };
    });
    mu.aktorId = fix.aktorId;
  }, 60_000);

  afterAll(async () => {
    if (jadval.length) {
      const sekinlar = jadval.filter((x) => x.sekin);
      console.log('\n=== SMOKE TEST VAQT JADVALI ===');
      console.log('tool | ms | ok | izoh');
      for (const x of jadval) {
        console.log(`${x.tool} | ${x.ms} | ${x.ok ? 'OK' : 'FAIL'} | ${x.izoh}`);
      }
      console.log(`Jami chaqiruv: ${jadval.length}, noyob toollar: ${new Set(jadval.map((x) => x.tool.split(' ')[0])).size}, >20s: ${sekinlar.map((x) => `${x.tool}(${x.ms}ms)`).join(', ') || 'yo\'q'}, COMMIT soni: ${txHolat.commitSoni}`);
    }
    if (mu) await Promise.race([mu.yop(), new Promise<void>((r) => setTimeout(r, 5000))]);
  }, 30_000);

  async function tekshir(label: string, nom: string, args: unknown) {
    const t = TOOLLAR.find((x) => x.nom === nom);
    if (!t) throw new Error(`Tool ro'yxatda yo'q: ${nom}`);
    const roOldin = txHolat.roTasdiqSoni;
    const rbOldin = txHolat.rollbackSoni;
    const t0 = Date.now();
    let ok = false;
    let izoh = '';
    try {
      const j = await toolChaqir(t, mu, args);
      const matn = j.content.map((c) => c.text).join('\n');
      expect(matn, `${label}: SQL xatosi chiqdi:\n${matn}`).not.toMatch(SQL_XATO_RE);
      expect(Boolean(j.isError), `${label} isError=true:\n${matn}`).toBe(false);
      expect(txHolat.roTasdiqSoni, `${label}: transaction_read_only <> 'on'`).toBeGreaterThan(roOldin);
      expect(txHolat.rollbackSoni, `${label}: ROLLBACK qilinmadi`).toBeGreaterThan(rbOldin);
      expect(txHolat.commitSoni).toBe(0);
      ok = true;
      return j;
    } catch (e) {
      izoh = e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120);
      throw e;
    } finally {
      const ms = Date.now() - t0;
      const sekin = ms > 20_000;
      jadval.push({ tool: label, ms, ok, sekin, izoh: izoh || (sekin ? 'SEKIN (>20s)' : 'READ_ONLY') });
    }
  }

  it('sxema', () => tekshir('sxema', 'sxema', {}), 60_000);
  it('aktor', () => tekshir('aktor', 'aktor', {}), 60_000);
  it('obyektlar', () => tekshir('obyektlar', 'obyektlar', { limit: 10 }), 60_000);
  it('obyekt_holat', () => tekshir('obyekt_holat', 'obyekt_holat', { obyekt_id: fix.obyektId }), 180_000);
  it('qator_qidir', () => tekshir('qator_qidir', 'qator_qidir', { obyekt_id: fix.obyektId, limit: 10 }), 60_000);
  it('qator', async () => {
    if (fix.qatorId == null) return;
    await tekshir('qator', 'qator', { id: fix.qatorId });
  }, 60_000);
  it('ish_top', () => tekshir('ish_top', 'ish_top', { obyekt_id: fix.obyektId, matn: 'бетон', ...(fix.bolimId ? { bolim_id: fix.bolimId } : {}), limit: 5 }), 120_000);

  it('f2_royxat', () => tekshir('f2_royxat', 'f2_royxat', { obyekt_id: fix.obyektId, limit: 10 }), 60_000);
  it('f2', async () => {
    if (fix.aktId == null) return;
    await tekshir('f2', 'f2', { akt_id: fix.aktId, limit: 50 });
  }, 90_000);
  it('f2_jami', () => tekshir('f2_jami', 'f2_jami', { kompaniya_id: fix.kompaniyaId, ...(fix.shartnomaId ? { shartnoma_id: fix.shartnomaId } : {}) }), 60_000);
  it('f2_tarix', async () => {
    if (fix.aktId == null) return;
    await tekshir('f2_tarix', 'f2_tarix', { akt_id: fix.aktId });
  }, 60_000);
  it('f2_podval_korish', async () => {
    if (fix.aktId == null) return;
    await tekshir('f2_podval_korish', 'f2_podval_korish', { akt_id: fix.aktId });
  }, 60_000);
  it('f2_podval (korish)', async () => {
    if (fix.aktId == null) return;
    await tekshir('f2_podval (korish)', 'f2_podval', { akt_id: fix.aktId, amal: 'korish' });
  }, 60_000);

  it('pereraschet', () => tekshir('pereraschet', 'pereraschet', { obyekt_id: fix.obyektId, limit: 20 }), 120_000);
  it('nakopitelniy', () => tekshir('nakopitelniy', 'nakopitelniy', { obyekt_id: fix.obyektId, korsat: 20 }), 180_000);
  it('ostatka', () => tekshir('ostatka', 'ostatka', { obyekt_id: fix.obyektId, korsat: 20 }), 90_000);
  it('shartnoma_moslash', () => tekshir('shartnoma_moslash', 'shartnoma_moslash', { obyekt_idlar: [fix.obyektId], pozitsiyalar: [{ nom: 'Beton', birlik: 'm3', soni: 10 }] }), 60_000);
  it('fakt_jurnal', () => tekshir('fakt_jurnal', 'fakt_jurnal', { obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('normativ_qidir', () => tekshir('normativ_qidir', 'normativ_qidir', { matn: 'бетон', obyekt_id: fix.obyektId, limit: 4 }), 60_000);
  it('slichitelniy', () => tekshir('slichitelniy', 'slichitelniy', { obyekt_id: fix.obyektId, limit: 10 }), 90_000);
  it('yoyilma', () => tekshir('yoyilma', 'yoyilma', { obyekt_idlar: [fix.obyektId] }), 120_000);
  it('snapshot_royxat', () => tekshir('snapshot_royxat', 'snapshot_royxat', { obyekt_id: fix.obyektId }), 60_000);
  it('transport_tekshir', () => tekshir('transport_tekshir', 'transport_tekshir', { obyekt_id: fix.obyektId }), 60_000);

  it('smeta_versiyalar', () => tekshir('smeta_versiyalar', 'smeta_versiyalar', { obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('rahbar_panel', () => tekshir('rahbar_panel', 'rahbar_panel', { kompaniya_id: fix.kompaniyaId, obyekt_id: fix.obyektId }), 60_000);
  it('shartnoma_svod', () => tekshir('shartnoma_svod', 'shartnoma_svod', { kompaniya_id: fix.kompaniyaId, limit: 20 }), 60_000);
  it('obyekt_moliya', () => tekshir('obyekt_moliya', 'obyekt_moliya', { kompaniya_id: fix.kompaniyaId, obyekt_ids: [fix.obyektId] }), 90_000);

  it('ombor_qoldiq (omborlar_royxati)', () => tekshir('ombor_qoldiq (royxat)', 'ombor_qoldiq', { kompaniya_id: fix.kompaniyaId }), 60_000);
  it('ombor_qoldiq (obyekt)', () => tekshir('ombor_qoldiq (obyekt)', 'ombor_qoldiq', { kompaniya_id: fix.kompaniyaId, obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('ombor_tarix (obyekt)', () => tekshir('ombor_tarix (obyekt)', 'ombor_tarix', { kompaniya_id: fix.kompaniyaId, obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('ombor_qoldiq (markaziy)', async () => {
    if (fix.skladId == null) return;
    await tekshir('ombor_qoldiq (markaziy)', 'ombor_qoldiq', { kompaniya_id: fix.kompaniyaId, sklad_id: fix.skladId, limit: 20 });
  }, 60_000);
  it('ombor_tarix (markaziy)', async () => {
    if (fix.skladId == null) return;
    await tekshir('ombor_tarix (markaziy)', 'ombor_tarix', { kompaniya_id: fix.kompaniyaId, sklad_id: fix.skladId, limit: 20 });
  }, 60_000);

  it('m29_royxat', () => tekshir('m29_royxat', 'm29_royxat', { obyekt_id: fix.obyektId }), 60_000);
  it('m29 (royxat)', () => tekshir('m29 (royxat)', 'm29', { amal: 'royxat', obyekt_id: fix.obyektId }), 60_000);

  it('aosr_royxat (obyekt)', () => tekshir('aosr_royxat (obyekt)', 'aosr_royxat', { obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('aosr (royxat)', () => tekshir('aosr (royxat)', 'aosr', { amal: 'royxat', obyekt_id: fix.obyektId, limit: 20 }), 60_000);
  it('aosr_royxat (aosr_id)', async () => {
    if (fix.aosrId == null) return;
    await tekshir('aosr_royxat (aosr_id)', 'aosr_royxat', { aosr_id: fix.aosrId });
  }, 60_000);

  it('topshiriq_royxat', () => tekshir('topshiriq_royxat', 'topshiriq_royxat', { kompaniya_id: fix.kompaniyaId, limit: 20 }), 60_000);
  it('topshiriq (royxat)', () => tekshir('topshiriq (royxat)', 'topshiriq', { amal: 'royxat', kompaniya_id: fix.kompaniyaId, limit: 20 }), 60_000);

  it('kompaniya_holat', () => tekshir('kompaniya_holat', 'kompaniya_holat', { kompaniya_id: fix.kompaniyaId, ruxsat_katalog: true, rol: 'pto' }), 60_000);
  it('shartnoma_royxat', () => tekshir('shartnoma_royxat', 'shartnoma_royxat', { kompaniya_id: fix.kompaniyaId, tolov_limit: 20 }), 60_000);
  it('narx_manba_royxat', () => tekshir('narx_manba_royxat', 'narx_manba_royxat', { kompaniya_id: fix.kompaniyaId, limit: 20 }), 60_000);
  it('kadr_holat (xodimlar)', () => tekshir('kadr_holat (xodimlar)', 'kadr_holat', { kompaniya_id: fix.kompaniyaId, bolim: 'xodimlar', limit: 20 }), 60_000);
  it('kadr_holat (oylik)', () => tekshir('kadr_holat (oylik)', 'kadr_holat', { kompaniya_id: fix.kompaniyaId, bolim: 'oylik', oy: '2026-11', limit: 20 }), 60_000);
  it('kadr_holat (naryadlar)', () => tekshir('kadr_holat (naryadlar)', 'kadr_holat', { kompaniya_id: fix.kompaniyaId, bolim: 'naryadlar', limit: 20 }), 60_000);
  it('taminot_royxat (zayavkalar)', () => tekshir('taminot_royxat (zayavkalar)', 'taminot_royxat', { kompaniya_id: fix.kompaniyaId, turi: 'zayavkalar', limit: 20 }), 60_000);
  it('taminot_royxat (buyurtmalar)', () => tekshir('taminot_royxat (buyurtmalar)', 'taminot_royxat', { kompaniya_id: fix.kompaniyaId, turi: 'buyurtmalar', limit: 20 }), 60_000);

  async function tekshirSuperadmin(label: string, nom: string, args: unknown) {
    if (!fix.superadminId) return;
    const old = mu.aktorId;
    mu.aktorId = fix.superadminId;
    try { await tekshir(label, nom, args); } finally { mu.aktorId = old; }
  }
  it('tizim_holat (umumiy)', () => tekshirSuperadmin('tizim_holat (umumiy)', 'tizim_holat', { bolim: 'umumiy' }), 60_000);
  it('tizim_holat (kompaniyalar)', () => tekshirSuperadmin('tizim_holat (kompaniyalar)', 'tizim_holat', { bolim: 'kompaniyalar', limit: 10 }), 60_000);
  it('tizim_holat (ai_telemetriya)', () => tekshirSuperadmin('tizim_holat (ai_telemetriya)', 'tizim_holat', { bolim: 'ai_telemetriya', kun: 7, limit: 10 }), 60_000);
  it('audit_va_navbat (audit)', () => tekshirSuperadmin('audit_va_navbat (audit)', 'audit_va_navbat', { turi: 'audit', limit: 10 }), 60_000);
  it('audit_va_navbat (import_navbat)', () => tekshirSuperadmin('audit_va_navbat (import_navbat)', 'audit_va_navbat', { turi: 'import_navbat', limit: 10 }), 60_000);
});
