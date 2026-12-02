/**
 * F-2 KENGAYTMA & FORMA 3 BOG'LASH — tasdiqlangan F-2 tuzatish akti, aktning o'z podvali, lifecycle tarixi va Forma 3 bog'lash.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { aktSummaServer, farqQur } from '../malumot';
import { tool } from '../tool';
import { aktOl, azoTekshir, dryRunT, opS, qisqa, quruq, rpcOk } from './ish-oqimi';

/** Friendly lotin kalitlar ↔ t2_nakrutka_default_v1 (t2_akt_podval.nk) kirill kalitlari. */
export const NK_KALITLAR: Record<string, string> = {
  ztr_soc: 'ЗТР_СОЦСТРАХ',
  tr_mat: 'ТРАНСПОРТ_МАТЕРИАЛ',
  skl_mat: 'СКЛАДСКИЕ_МАТЕРИАЛ',
  skl_mk: 'СКЛАДСКИЕ_МК',
  tr_kab: 'ТРАНСПОРТ_КАБЕЛЬ',
  prochie: 'ПРОЧИЕ_ПОДРЯДЧИК',
  tr_ob: 'ТРАНСПОРТ_ОБОРУД',
  zag_ob: 'ЗАГОТ_СКЛАД_ОБОРУД',
  strax: 'СТРАХОВАНИЕ',
  risk: 'РИСК',
  nds: 'НДС',
};

function nkKalitga(k: string): string {
  return NK_KALITLAR[k] ?? k;
}

// ───────────────────────────── 1. f2_tuzatish ─────────────────────────────

export const f2Tuzatish = tool({
  nom: 'f2_tuzatish',
  tavsif: 'Tasdiqlangan/yuborilgan F-2 bo\'yicha tuzatish (pereraschet / delta) akti yaratish (t2_akt_correction_create_v1): '
    + 'tasdiqlangan F-2 O\'ZGARTIRILMAYDI — faqat shu tool orqali qoralama tuzatish akti ochiladi. `reason` majburiy.',
  kirish: {
    source_akt_id: z.number().int().positive(),
    reason: z.string().min(3).max(1000).describe('Tuzatish sababi (majburiy)'),
    raqam: z.string().min(1).max(100).optional().describe('Ixtiyoriy yangi akt raqami'),
    expected_source_version: z.number().int().positive().optional().describe('Bo\'sh qolsa t2_akt.versiya avtomatik olinadi'),
    revision_id: z.number().int().positive().optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    return mu.yozish({ tool: 'f2_tuzatish', args: a, dryRun: dry, obyektId: async (m) => (await aktOl(m, a.source_akt_id)).obyekt_id, izoh: `akt #${a.source_akt_id}: ${qisqa(a.reason, 80)}` }, async (m) => {
      const akt = await aktOl(m, a.source_akt_id);
      if (akt.kompaniya_id == null) throw new Error(`Akt #${akt.id}: kompaniya_id aniqlanmadi`);
      await azoTekshir(m, akt.kompaniya_id, aktor);
      const res = await rpcOk(m, 't2_akt_correction_create_v1', {
        p_kompaniya_id: akt.kompaniya_id,
        p_actor_id: aktor,
        p_source_akt_id: akt.id,
        p_operation_id: a.operation_id ?? randomUUID(),
        p_expected_source_version: a.expected_source_version ?? akt.versiya,
        p_revision_id: a.revision_id ?? null,
        p_reason: a.reason,
        p_raqam: a.raqam ?? null,
      }, aktor);
      return {
        source_akt_id: akt.id,
        source_raqam: akt.raqam,
        source_holat: akt.holat,
        source_lifecycle: akt.lifecycle_status,
        natija: res,
      };
    });
  },
});

// ───────────────────────────── 2. f2_podval_korish + f2_podval ─────────────────────────────

async function podvalKorishOqish(m: Mijoz, aktId: number, aktor: number) {
  const akt = await aktOl(m, aktId);
  if (akt.kompaniya_id != null) await azoTekshir(m, akt.kompaniya_id, aktor);
  const rows = (await m.query('select akt_id, blok, manba, manba_akt_id, ishora, nk, qatorlar, itogo1, itogo2, itogo3, itogo4, nds_foiz, hujjat_pryamye, hujjat_itogo4, hujjat_nds, hujjat_vsego, masshtab, tekshiruv, versiya, yangilandi from public.t2_akt_podval where akt_id = $1 order by blok', [akt.id])).rows;
  const paket = (await m.query<{ r: unknown }>('select public.t2_akt_podval_ol_v1($1, $2) as r', [akt.obyekt_id, aktor])).rows[0]?.r ?? null;
  return { akt_id: akt.id, raqam: akt.raqam, obyekt_id: akt.obyekt_id, bloklar: rows, obyekt_podval_ol: paket };
}

export const f2PodvalKorish = tool({
  nom: 'f2_podval_korish',
  tavsif: 'F-2 aktining O\'Z podval ustamasi (`t2_akt_podval` + `t2_akt_podval_ol_v1`) — faqat o\'qish (READ ONLY). O\'zgartirish uchun — `f2_podval`.',
  kirish: {
    akt_id: z.number().int().positive(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish((m) => podvalKorishOqish(m, a.akt_id, mu.aktorKerak())),
});

export const f2Podval = tool({
  nom: 'f2_podval',
  tavsif: 'F-2 aktining O\'Z podval ustamasini yozish (`t2_akt_podval_yoz_v1`): faqat ko\'rish uchun — `f2_podval_korish` dan foydalaning (`amal:"korish"` eskirgan — `f2_podval_korish` dan foydalaning). '
    + '`amal:"yoz"` — nk foizlari (`foizlar`: ztr_soc/tr_mat/skl_mat/skl_mk/tr_kab/prochie/tr_ob/zag_ob/strax/risk/nds yoki kirill kalitlar, mavjud/standart ustiga qo\'shiladi); '
    + '`amal:"storno"` — `manba_akt_id` ning import/akt podvalidan ishora-teskari nusxa.',
  kirish: {
    akt_id: z.number().int().positive(),
    amal: z.enum(['korish', 'yoz', 'storno']).optional().describe('standart: korish (eskirgan — f2_podval_korish dan foydalaning)'),
    blok: z.string().max(120).optional().describe('standart bo\'sh ("") — aktning o\'z qatorlari; storno uchun manba_akt_id'),
    manba: z.enum(['smeta', 'import', 'storno', 'backfill']).optional().describe('yozishda manba (standart smeta)'),
    manba_akt_id: z.number().int().positive().optional().describe('storno manba akt_id'),
    foizlar: z.record(z.string(), z.number().min(0).max(200)).optional().describe('nk foizlari (tr_mat, skl_mat, skl_mk, tr_kab, prochie, tr_ob, zag_ob, strax, risk, nds, ztr_soc)'),
    hujjat: z.object({ pryamye: z.number().optional(), itogo4: z.number().optional(), nds: z.number().optional(), vsego: z.number().optional() }).optional(),
    qatorlar: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const amal = a.amal ?? 'korish';
    if (amal === 'korish') {
      return mu.oqish((m) => podvalKorishOqish(m, a.akt_id, aktor));
    }
    const dry = quruq(a.dry_run);
    const blok = a.blok ?? '';
    return mu.yozish({ tool: 'f2_podval', args: a, dryRun: dry, obyektId: async (m) => (await aktOl(m, a.akt_id)).obyekt_id, izoh: `akt #${a.akt_id} podval (${amal})` }, async (m) => {
      const akt = await aktOl(m, a.akt_id);
      if (akt.kompaniya_id == null) throw new Error(`Akt #${akt.id}: kompaniya_id aniqlanmadi`);
      await azoTekshir(m, akt.kompaniya_id, aktor);
      const oldin = await aktSummaServer(m, akt.id, aktor);
      if (amal === 'storno') {
        if (!a.manba_akt_id) throw new Error('amal="storno" uchun `manba_akt_id` majburiy.');
        const res = await rpcOk(m, 't2_akt_podval_yoz_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: akt.kompaniya_id,
          p_akt_id: akt.id,
          p_blok: blok || String(a.manba_akt_id),
          p_manba: 'storno',
          p_podval: {},
          p_manba_akt_id: a.manba_akt_id,
        }, aktor);
        const keyin = await aktSummaServer(m, akt.id, aktor);
        return { akt_id: akt.id, amal, natija: res, f2_summa: farqQur(oldin, keyin) };
      }
      if (!a.foizlar || !Object.keys(a.foizlar).length) throw new Error('amal="yoz" uchun `foizlar` obyekti majburiy.');
      const mavjud = (await m.query<{ nk: Record<string, unknown> | null }>('select nk from public.t2_akt_podval where akt_id = $1 and blok = $2 limit 1', [akt.id, blok])).rows[0]?.nk;
      const def = (await m.query<{ nk: Record<string, unknown> | null }>('select public.t2_nakrutka_default_v1() as nk')).rows[0]?.nk ?? {};
      const nk: Record<string, number> = {};
      for (const [k, v] of Object.entries({ ...def, ...(mavjud ?? {}) })) {
        if (v != null && Number.isFinite(Number(v))) nk[k] = Number(v);
      }
      for (const [k, v] of Object.entries(a.foizlar)) nk[nkKalitga(k)] = v;
      const podval = {
        nk,
        ...(a.qatorlar ? { qatorlar: a.qatorlar } : {}),
        ...(a.hujjat ? { hujjat: a.hujjat } : {}),
      };
      const res = await rpcOk(m, 't2_akt_podval_yoz_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: akt.kompaniya_id,
        p_akt_id: akt.id,
        p_blok: blok,
        p_manba: a.manba ?? 'smeta',
        p_podval: podval,
        p_manba_akt_id: a.manba_akt_id ?? null,
      }, aktor);
      const keyin = await aktSummaServer(m, akt.id, aktor);
      return { akt_id: akt.id, amal, manba: a.manba ?? 'smeta', nk, natija: res, f2_summa: farqQur(oldin, keyin) };
    });
  },
});

// ───────────────────────────── 3. f2_tarix ─────────────────────────────

export const f2Tarix = tool({
  nom: 'f2_tarix',
  tavsif: 'F-2 aktining to\'liq lifecycle tarixi (`t2_akt_lifecycle_history_v1`), tuzatish (correction) zanjiri va o\'z podvali (faqat o\'qish).',
  kirish: {
    akt_id: z.number().int().positive(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    const akt = await aktOl(m, a.akt_id);
    if (akt.kompaniya_id == null) throw new Error(`Akt #${akt.id}: kompaniya_id aniqlanmadi`);
    await azoTekshir(m, akt.kompaniya_id, aktor);
    const tarix = await m.query('select * from public.t2_akt_lifecycle_history_v1($1, $2, $3)', [akt.kompaniya_id, akt.id, aktor]);
    const tuzatishlar = await m.query('select id, raqam, oy, holat, lifecycle_status, hujjat_jami, yaratildi from public.t2_akt where correction_of_akt_id = $1 order by id', [akt.id]);
    const podval = await m.query('select blok, manba, manba_akt_id, itogo1, itogo2, itogo3, itogo4, nds_foiz, hujjat_vsego, yangilandi from public.t2_akt_podval where akt_id = $1 order by blok', [akt.id]);
    const manba = await m.query('select m.id, m.raqam, m.oy, m.holat, m.lifecycle_status, m.hujjat_jami from public.t2_akt a join public.t2_akt m on m.id = a.correction_of_akt_id where a.id = $1', [akt.id]);
    return {
      akt_id: akt.id,
      raqam: akt.raqam,
      oy: akt.oy,
      holat: akt.holat,
      lifecycle_status: akt.lifecycle_status,
      versiya: akt.versiya,
      manba_akt: manba.rows[0] ?? null,
      tuzatish_aktlari: tuzatishlar.rows,
      podval: podval.rows,
      lifecycle_tarix: tarix.rows,
    };
  }),
});

// ───────────────────────────── 4. forma3_bog ─────────────────────────────

export const forma3Bog = tool({
  nom: 'forma3_bog',
  tavsif: 'Forma 3 (Sotuv / КС-3) ↔ F-2 aktlar/reestr to\'plamini bog\'lash (`t2_forma3_f2_bog_v1`): operator F3 ga qaysi F-2 lar kirishini qo\'lda belgilaydi.',
  kirish: {
    forma3_id: z.number().int().positive(),
    akt_ids: z.array(z.number().int().positive()).max(200).optional().describe('F-2 akt ID lari'),
    reestr_ids: z.array(z.number().int().positive()).max(200).optional().describe('F-2 reestr ID lari'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    if (!a.akt_ids && !a.reestr_ids) throw new Error('`akt_ids` yoki `reestr_ids` dan kamida bittasini bering.');
    return mu.yozish({ tool: 'forma3_bog', args: a, dryRun: dry, izoh: `forma3 #${a.forma3_id} bog'lash` }, async (m) => {
      const f3 = (await m.query<{ id: number; kompaniya_id: number; obyekt_id: number | null; shartnoma_id: number | null; raqam: string | null; holat: string; sotuv_summa: number | null }>(
        'select id, kompaniya_id, obyekt_id, shartnoma_id, raqam, holat, sotuv_summa from public.t2_forma3 where id = $1', [a.forma3_id])).rows[0];
      if (!f3) throw new Error(`Forma 3 #${a.forma3_id} topilmadi.`);
      const kid = Number(f3.kompaniya_id);
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);
      const res = await rpcOk(m, 't2_forma3_f2_bog_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_forma3_id: Number(f3.id),
        p_akt_ids: a.akt_ids ?? [],
        p_reestr_ids: a.reestr_ids ?? [],
        p_operation_id: a.operation_id ?? randomUUID(),
      }, aktor);
      return {
        forma3_id: Number(f3.id),
        raqam: f3.raqam,
        holat: f3.holat,
        shartnoma_id: f3.shartnoma_id == null ? null : Number(f3.shartnoma_id),
        sotuv_summa: f3.sotuv_summa == null ? null : Number(f3.sotuv_summa),
        natija: res,
      };
    });
  },
});

export const F2_KENGAYTMA_TOOLLAR = [f2PodvalKorish, f2Tuzatish, f2Podval, f2Tarix, forma3Bog];
