/**
 * SHARTNOMA VA MOLIYA MCP TOOLLARI:
 * - `shartnoma_royxat`: shartnomalar, loyihalar, obyekt bog'lari, qarzdorlik va to'lovlar (faqat o'qish).
 * - `shartnoma_boshqar`: shartnoma saqlash, obyekt bog'lash, qamrov, hujjat bog'lash/ajratish (`dry_run` standart).
 * - `moliya_yoz`: to'lov yozish/tahrir/bekor, to'lov taqsimoti, qarzdorlik, F-2 reestr va sverka (`dry_run` standart).
 * - `narx_manba_royxat` / `narx_manba`: narx manbalari ro'yxati va yozish (`t2_narx_manba_yoz_v1`).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, oyS, qisqa, quruq, rpcOk, ruxsatTekshir, sanaS } from './ish-oqimi';

// ───────────────────────────── 1. shartnoma_royxat ─────────────────────────────

export const shartnomaRoyxat = tool({
  nom: 'shartnoma_royxat',
  tavsif: 'Kompaniya shartnomalari liniyasi (`t2_shartnoma_liniya_v1`), qarzdorlik (`t2_qarzdorlik_royxat_v1`) va to\'lovlar (`t2_tolov`) — faqat o\'qish.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    shartnoma_id: z.number().int().positive().optional(),
    tolov_limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    await ruxsatTekshir(m, a.kompaniya_id, aktor, ['document.read', 'financial.read', 'f2.read']);

    const liniya = (await m.query<{ r: unknown }>('select public.t2_shartnoma_liniya_v1($1, $2) as r', [a.kompaniya_id, aktor])).rows[0]?.r ?? null;
    const qarzdorlik = (await m.query<{ r: unknown }>('select public.t2_qarzdorlik_royxat_v1($1, $2) as r', [a.kompaniya_id, aktor])).rows[0]?.r ?? null;
    const tolovlar = (await m.query(
      `select id, shartnoma_id, obyekt_id, sana::text as sana, summa, tur, izoh, holat, versiya, hujjat_raqam, manba, yaratildi
         from public.t2_tolov
        where kompaniya_id = $1 and coalesce(holat, 'faol') <> 'bekor' and ($2::bigint is null or shartnoma_id = $2)
        order by sana desc nulls last, id desc limit $3`,
      [a.kompaniya_id, a.shartnoma_id ?? null, a.tolov_limit ?? 50])).rows;

    // NARX-DINAMIKA-F3: bitta shartnoma so'ralganda — uning narx-o'zgarish sharti (qator yo'q bo'lsa rejim 'nomalum', saqlangan:false).
    const narxShart = a.shartnoma_id != null
      ? await rpcOk(m, 't2_shartnoma_narx_shart_royxat_v1', { p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_shartnoma_id: a.shartnoma_id }, aktor)
      : undefined;

    return { kompaniya_id: a.kompaniya_id, liniya, qarzdorlik, tolovlar, ...(narxShart ? { narx_shart: narxShart.shart } : {}) };
  }),
});

// ───────────────────────────── 2. shartnoma_boshqar ─────────────────────────────

export const shartnomaBoshqar = tool({
  nom: 'shartnoma_boshqar',
  tavsif: 'Shartnoma boshqaruvi (`dry_run:true` standart + ROLLBACK): '
    + '`saqla` (`t2_shartnoma_saqla_v2`) | `obyekt_bogla` (`obyekt_id`, `shartnoma_id`) | '
    + '`qamrov` (`shartnoma_id`, `obyekt_id`, `qator_id`, `holat`: kiritilgan|chiqarilgan, `sabab`) | '
    + '`hujjat_bogla` / `hujjat_ajrat` | `narx_shart` (`shartnoma_id`, `narx_shart`: {rejim: qatiy|indeksli|haqiqiy_xarajat|nomalum, baza_sana?, chegara_foiz?, izoh?, hujjat_ref?}, `kutilgan_versiya`; `financial.write`; rejim hujjatdan olinadi, taxmin qilinmaydi) | '
    + '`tolov_param` (`t2_shartnoma_tolov_param_v1`: `shartnoma_id`, `tolov_param` {retention_foiz 0..100, retention_baza f3_qqs|f2_ustamali, avans_zachet_foiz 0..100, kafolat_oy 0..240; kalit yo\'q = o\'zgarmaydi, null = noma\'lum}, `manba` qolda|ai_taklif; ai_taklif `tasdiq:true`siz YOZILMAYDI).',
  kirish: {
    amal: z.enum(['saqla', 'obyekt_bogla', 'qamrov', 'hujjat_bogla', 'hujjat_ajrat', 'narx_shart', 'tolov_param']),
    kompaniya_id: z.number().int().positive(),
    shartnoma_id: z.number().int().positive().optional(),
    obyekt_id: obyektIdS.optional(),
    qator_id: z.number().int().positive().optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    malumot: z.record(z.string(), z.any()).optional().describe('saqla: {raqam, loyiha_id, nom?, turi?, asosiy?, taraf?, summa_bez_nds?, nds?, jami_nds_bilan?, izoh?, holat?}'),
    tomonlar: z.array(z.object({
      rol: z.string().min(1).max(60),
      nom: z.string().min(1).max(300),
      inn: z.string().max(40).optional(),
      kontragent_id: z.number().int().positive().optional(),
      tomon_kompaniya_id: z.number().int().positive().optional(),
      rekvizit: z.record(z.string(), z.any()).optional(),
    })).max(30).optional(),
    obyektlar: z.array(obyektIdS).max(200).optional(),
    qamrov_holat: z.enum(['kiritilgan', 'chiqarilgan']).optional(),
    hajm_override: z.number().min(0).nullable().optional(),
    sabab: z.string().max(500).optional(),
    dalil_hujjat_id: z.number().int().positive().nullable().optional(),
    ds_id: z.number().int().positive().optional(),
    document_id: z.number().int().positive().optional(),
    hujjat_tur: z.string().max(60).optional(),
    izoh: z.string().max(500).optional(),
    bog_id: z.number().int().positive().optional().describe('hujjat_ajrat uchun bog yozuvi id'),
    narx_shart: z.object({
      rejim: z.enum(['qatiy', 'indeksli', 'haqiqiy_xarajat', 'nomalum']),
      baza_sana: sanaS.optional(),
      chegara_foiz: z.number().min(0).max(1000).optional(),
      izoh: z.string().max(1000).optional(),
      hujjat_ref: z.string().max(300).optional(),
    }).optional().describe('narx_shart: shartnomadagi narx ozgarishi sharti'),
    tolov_param: z.object({
      retention_foiz: z.number().min(0).max(100).nullable().optional(),
      retention_baza: z.enum(['f3_qqs', 'f2_ustamali']).nullable().optional(),
      avans_zachet_foiz: z.number().min(0).max(100).nullable().optional(),
      kafolat_oy: z.number().int().min(0).max(240).nullable().optional(),
    }).strict().optional().describe('tolov_param: shartnoma to\'lov parametrlari (yakuniy_qabul_sana bu yerda YOZILMAYDI)'),
    manba: z.enum(['qolda', 'ai_taklif']).optional().describe('tolov_param: qolda (standart) | ai_taklif (AI fayldan taklif)'),
    tasdiq: z.boolean().optional().describe('tolov_param + ai_taklif: foydalanuvchi tasdiqladi (usiz hech narsa yozilmaydi)'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'shartnoma_boshqar', args: a, dryRun: dry, obyektId: a.obyekt_id ?? null, izoh: a.amal }, async (m) => {
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, a.kompaniya_id, aktor);

      await ruxsatTekshir(m, a.kompaniya_id, aktor, a.amal === 'narx_shart' ? 'financial.write' : 'document.write');

      if (a.amal === 'narx_shart') {
        if (!a.shartnoma_id || !a.narx_shart) throw new Error('narx_shart: `shartnoma_id` va `narx_shart` ({rejim, ...}) majburiy.');
        const sh = (await m.query<{ id: number }>('select id from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!sh) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        let ver = a.kutilgan_versiya ?? null;
        if (ver == null) {
          const bor = (await m.query<{ versiya: number }>('select versiya from public.t2_shartnoma_narx_shart where shartnoma_id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
          ver = bor ? Number(bor.versiya) : 0;
        }
        const res = await rpcOk(m, 't2_shartnoma_narx_shart_saqla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_shartnoma_id: a.shartnoma_id,
          p_malumot: a.narx_shart,
          p_kutilgan_versiya: ver,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (a.amal === 'saqla') {
        if (!a.malumot) throw new Error('saqla: `malumot` ({raqam, loyiha_id, ...}) majburiy.');
        let ver = a.kutilgan_versiya ?? null;
        if (a.shartnoma_id != null && ver == null) {
          const s = (await m.query<{ versiya: number }>('select versiya from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
          if (!s) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
          ver = Number(s.versiya);
        }
        const res = await rpcOk(m, 't2_shartnoma_saqla_v2', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_id: a.shartnoma_id ?? null,
          p_kutilgan_versiya: ver,
          p_malumot: a.malumot,
          p_tomonlar: a.tomonlar ?? null,
          p_obyektlar: a.obyektlar ?? null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (a.amal === 'tolov_param') {
        if (!a.shartnoma_id || !a.tolov_param || Object.keys(a.tolov_param).length === 0) throw new Error('tolov_param: `shartnoma_id` va bo\'sh bo\'lmagan `tolov_param` majburiy.');
        const sh = (await m.query<{ versiya: number }>('select versiya from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!sh) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_shartnoma_tolov_param_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_shartnoma_id: a.shartnoma_id,
          p_kutilgan_versiya: a.kutilgan_versiya ?? Number(sh.versiya),
          p_param: a.tolov_param,
          p_manba: a.manba ?? 'qolda',
          p_tasdiq: a.tasdiq ?? false,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (a.amal === 'obyekt_bogla') {
        if (!a.obyekt_id || !a.shartnoma_id) throw new Error('obyekt_bogla: `obyekt_id` va `shartnoma_id` majburiy.');
        const ob = await obyektBormi(m, a.obyekt_id);
        if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
        const sh = (await m.query<{ id: number }>('select id from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!sh) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_shartnoma_bog_saqla', { p_obyekt_id: a.obyekt_id, p_shartnoma_id: a.shartnoma_id }, aktor);
        return { amal: a.amal, obyekt_id: a.obyekt_id, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (a.amal === 'qamrov') {
        if (!a.shartnoma_id || !a.obyekt_id || !a.qator_id || !a.qamrov_holat || !a.sabab?.trim()) {
          throw new Error('qamrov: `shartnoma_id`, `obyekt_id`, `qator_id`, `qamrov_holat`, `sabab` majburiy.');
        }
        const obQ = await obyektBormi(m, a.obyekt_id);
        if (Number(obQ.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
        const shQ = (await m.query<{ id: number }>('select id from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!shQ) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        const q = (await m.query<{ versiya: number }>('select versiya from public.t2_qator where id = $1 and obyekt_id = $2', [a.qator_id, a.obyekt_id])).rows[0];
        if (!q) throw new Error(`Qator #${a.qator_id} obyekt #${a.obyekt_id} da topilmadi.`);
        const res = await rpcOk(m, 't2_shartnoma_qamrov_saqla_v1', {
          p_kompaniya_id: a.kompaniya_id,
          p_actor_id: aktor,
          p_shartnoma_id: a.shartnoma_id,
          p_obyekt_id: a.obyekt_id,
          p_qator_id: a.qator_id,
          p_holat: a.qamrov_holat,
          p_hajm_override: a.hajm_override ?? null,
          p_sabab: a.sabab.trim(),
          p_dalil_hujjat_id: a.dalil_hujjat_id ?? null,
          p_operation_id: op,
          p_kutilgan_versiya: a.kutilgan_versiya ?? Number(q.versiya),
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, obyekt_id: a.obyekt_id, natija: res };
      }

      if (a.amal === 'hujjat_bogla') {
        if (!a.shartnoma_id || !a.document_id) throw new Error('hujjat_bogla: `shartnoma_id` va `document_id` majburiy.');
        const shH = (await m.query<{ id: number }>('select id from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!shH) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_shartnoma_hujjat_bogla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_shartnoma_id: a.shartnoma_id,
          p_ds_id: a.ds_id ?? null,
          p_document_id: a.document_id,
          p_tur: a.hujjat_tur ?? 'shartnoma',
          p_izoh: a.izoh ?? null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (!a.bog_id) throw new Error('hujjat_ajrat: `bog_id` majburiy.');
      const res = await rpcOk(m, 't2_shartnoma_hujjat_ajrat_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: a.kompaniya_id,
        p_id: a.bog_id,
        p_operation_id: op,
      }, aktor);
      return { amal: a.amal, bog_id: a.bog_id, natija: res };
    });
  },
});

// ───────────────────────────── 3. moliya_yoz ─────────────────────────────

export const moliyaYoz = tool({
  nom: 'moliya_yoz',
  tavsif: 'Moliya amallari (`dry_run:true` standart + ROLLBACK, `financial.write` ruxsati bilan): '
    + '`tolov_yoz` | `tolov_tahrir` | `tolov_bekor` | `tolov_taqsimot` | `qarzdorlik_saqla` | `f2_reestr` | `sverka_yozuv`.',
  kirish: {
    amal: z.enum(['tolov_yoz', 'tolov_tahrir', 'tolov_bekor', 'tolov_taqsimot', 'qarzdorlik_saqla', 'f2_reestr', 'sverka_yozuv']),
    kompaniya_id: z.number().int().positive(),
    shartnoma_id: z.number().int().positive().optional(),
    obyekt_id: obyektIdS.optional(),
    tolov_id: z.number().int().positive().optional(),
    summa: z.number().optional(),
    tolov_tur: z.enum(['avans', 'tolov', 'qaytarim']).optional(),
    sana: sanaS.optional(),
    izoh: z.string().max(1000).optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    qatorlar: z.array(z.record(z.string(), z.any())).max(200).optional(),
    ochirilgan: z.array(z.any()).max(200).optional(),
    spravka: z.record(z.string(), z.any()).optional(),
    sverka_tur: z.enum(['ds', 'f3_sotuv']).optional(),
    yozuv_id: z.number().int().positive().optional(),
    malumot: z.record(z.string(), z.any()).optional(),
    takror_tasdiq: z.boolean().optional().describe('tolov_yoz: shunday to\'lov borligini ko\'rib, ikkinchisini ongli yozish'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'moliya_yoz', args: a, dryRun: dry, obyektId: a.obyekt_id ?? null, izoh: a.amal }, async (m) => {
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, a.kompaniya_id, aktor);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, 'financial.write');

      if (a.amal === 'tolov_yoz') {
        if (!a.shartnoma_id || a.summa == null || a.summa === 0) throw new Error('tolov_yoz: `shartnoma_id` va `summa≠0` majburiy.');
        const sh = (await m.query<{ id: number }>('select id from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!sh) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        /* Qo'lda kiritishdagi bilan bitta dublikat tekshiruvi; ayni operation_id qayta yuborilsa — dublikat emas. */
        if (!a.takror_tasdiq) {
          const bor = (await m.query<{ id: number }>('select id from public.t2_tolov where operation_id = $1 and kompaniya_id = $2', [op, a.kompaniya_id])).rows[0];
          if (!bor) {
            const d = (await m.query<{ n: { dublikatlar?: unknown } | null }>(
              'select public.t2_tolov_dublikat_tekshir_v1(p_actor_id => $1, p_kompaniya_id => $2, p_shartnoma_id => $3, p_summa => $4, p_sana => $5, p_tur => $6) as n',
              [aktor, a.kompaniya_id, a.shartnoma_id, a.summa, a.sana ?? null, a.tolov_tur ?? 'tolov'])).rows[0]?.n;
            if (Array.isArray(d?.dublikatlar) && d.dublikatlar.length) {
              throw new Error(`DUBLIKAT_OGOH: shu shartnomada shunday to'lov bor (${JSON.stringify(d.dublikatlar).slice(0, 400)}). Ikkinchisi kerak bo'lsa takror_tasdiq:true bilan yuboring.`);
            }
          }
        }
        const res = await rpcOk(m, 't2_tolov_yoz', {
          p_shartnoma_id: a.shartnoma_id,
          p_summa: a.summa,
          p_tur: a.tolov_tur ?? 'tolov',
          p_sana: a.sana ?? null,
          p_obyekt_id: a.obyekt_id ?? null,
          p_izoh: a.izoh ?? null,
          p_operation_id: op,
          p_kompaniya_id: a.kompaniya_id,
          p_manba: 'mcp',
          p_kim: `mcp:actor:${aktor}`,
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (a.amal === 'tolov_tahrir' || a.amal === 'tolov_bekor') {
        if (!a.tolov_id) throw new Error(`${a.amal}: \`tolov_id\` majburiy.`);
        const tv = (await m.query<{ id: number; versiya: number }>('select id, versiya from public.t2_tolov where id = $1 and kompaniya_id = $2', [a.tolov_id, a.kompaniya_id])).rows[0];
        if (!tv) throw new Error(`To'lov #${a.tolov_id} topilmadi.`);
        const ver = a.kutilgan_versiya ?? Number(tv.versiya);
        const res = a.amal === 'tolov_tahrir'
          ? await rpcOk(m, 't2_tolov_tahrir', { p_tolov_id: a.tolov_id, p_summa: a.summa ?? null, p_sana: a.sana ?? null, p_tur: a.tolov_tur ?? null, p_izoh: a.izoh ?? null, p_kutilgan_versiya: ver }, aktor)
          : await rpcOk(m, 't2_tolov_ochir', { p_tolov_id: a.tolov_id, p_kutilgan_versiya: ver }, aktor);
        return { amal: a.amal, tolov_id: a.tolov_id, natija: res };
      }

      if (a.amal === 'tolov_taqsimot') {
        if (!a.tolov_id || !a.qatorlar) throw new Error('tolov_taqsimot: `tolov_id` va `qatorlar` majburiy.');
        const res = await rpcOk(m, 't2_tolov_taqsimot_saqla_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_tolov_id: a.tolov_id, p_qatorlar: a.qatorlar, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, tolov_id: a.tolov_id, natija: res };
      }

      if (a.amal === 'qarzdorlik_saqla') {
        if (!a.shartnoma_id) throw new Error('qarzdorlik_saqla: `shartnoma_id` majburiy.');
        const sh = (await m.query<{ versiya: number }>('select versiya from public.t2_shartnoma where id = $1 and kompaniya_id = $2', [a.shartnoma_id, a.kompaniya_id])).rows[0];
        if (!sh) throw new Error(`Shartnoma #${a.shartnoma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_qarzdorlik_saqla_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_shartnoma_id: a.shartnoma_id,
          p_kutilgan_versiya: a.kutilgan_versiya ?? Number(sh.versiya),
          p_qatorlar: a.qatorlar ?? [], p_ochirilgan: a.ochirilgan ?? [], p_spravka: a.spravka ?? null, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
      }

      if (a.amal === 'f2_reestr') {
        if (!a.qatorlar?.length) throw new Error('f2_reestr: `qatorlar` (1..200) majburiy.');
        const res = await rpcOk(m, 't2_f2_reestr_yoz_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_qatorlar: a.qatorlar, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (!a.shartnoma_id || !a.sverka_tur || !a.malumot) throw new Error('sverka_yozuv: `shartnoma_id`, `sverka_tur`, `malumot` majburiy.');
      const res = await rpcOk(m, 't2_sverka_yozuv_v1', {
        p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_shartnoma_id: a.shartnoma_id, p_tur: a.sverka_tur,
        p_yozuv_id: a.yozuv_id ?? null, p_kutilgan_versiya: a.kutilgan_versiya ?? null, p_malumot: a.malumot, p_operation_id: op,
      }, aktor);
      return { amal: a.amal, shartnoma_id: a.shartnoma_id, natija: res };
    });
  },
});

// ───────────────────────────── 4. narx_manba_royxat + narx_manba ─────────────────────────────

export const narxManbaRoyxat = tool({
  nom: 'narx_manba_royxat',
  tavsif: 'Kompaniya narx manbalari (shartnoma/kp/invoice/prays, `t2_narx_manba`) ro\'yxati — faqat o\'qish.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    qidir: z.string().max(120).optional(),
    holat: z.string().max(40).optional(),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    await ruxsatTekshir(m, a.kompaniya_id, aktor, ['narx.read', 'smeta.read']);
    const params: unknown[] = [a.kompaniya_id];
    const shart = ['kompaniya_id = $1'];
    if (a.holat) { params.push(a.holat); shart.push(`holat = $${params.length}`); }
    if (a.qidir) { params.push(`%${a.qidir}%`); shart.push(`(nom ilike $${params.length} or yetkazuvchi ilike $${params.length} or raqam ilike $${params.length})`); }
    const rows = (await m.query(
      `select id, tur, nom, raqam, sana::text as sana, yetkazuvchi, yetkazuvchi_inn, region, yil, kvartal, nds_holati, holat, versiya, yangilandi
         from public.t2_narx_manba where ${shart.join(' and ')} order by id desc limit ${a.limit ?? 50}`,
      params)).rows;
    return { kompaniya_id: a.kompaniya_id, soni: rows.length, manbalar: rows };
  }),
});

export const narxManba = tool({
  nom: 'narx_manba',
  tavsif: 'Narx manbasi (yetkazuvchi taklifi/shartnoma/prays) va qator narxlarini saqlash (`t2_narx_manba_yoz_v1`, `dry_run:true` standart). '
    + 'Narxlar QQS siz; smeta/F2 narxlash uchun dalil bazasi.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    manba_id: z.number().int().positive().optional().describe('tahrirlash bo\'lsa mavjud id'),
    rejim: z.enum(['almashtir', 'qosh']).optional().describe('standart almashtir'),
    malumot: z.object({
      tur: z.string().min(1).max(40).optional(),
      nom: z.string().min(1).max(300),
      raqam: z.string().max(100).optional(),
      sana: sanaS.optional(),
      yetkazuvchi: z.string().max(200).optional(),
      yetkazuvchi_inn: z.string().max(40).optional(),
      region: z.string().max(80).optional(),
      yil: z.number().int().optional(),
      kvartal: z.number().int().min(1).max(4).optional(),
      nds_holati: z.string().max(40).optional(),
      izoh: z.string().max(500).optional(),
    }),
    qatorlar: z.array(z.object({
      nom: z.string().min(1).max(500),
      birlik: z.string().max(50).optional(),
      narx: z.number().min(0),
      kod: z.string().max(100).optional(),
      izoh: z.string().max(300).optional(),
    })).max(500).optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'narx_manba', args: a, dryRun: dry, izoh: `narx manba: ${qisqa(a.malumot.nom, 60)}` }, async (m) => {
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, a.kompaniya_id, aktor);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, 'narx.write');
      const res = await rpcOk(m, 't2_narx_manba_yoz_v1', {
        p_kompaniya_id: a.kompaniya_id,
        p_malumot: a.malumot,
        p_qatorlar: a.qatorlar ?? null,
        p_rejim: a.rejim ?? 'almashtir',
        p_id: a.manba_id ?? null,
        p_kutilgan_versiya: a.kutilgan_versiya ?? null,
        p_operation_id: op,
        p_kim: `mcp:actor:${aktor}`,
      }, aktor);
      return { kompaniya_id: a.kompaniya_id, natija: res };
    });
  },
});

export const SHARTNOMA_MOLIYA_TOOLLAR = [shartnomaRoyxat, shartnomaBoshqar, moliyaYoz, narxManbaRoyxat, narxManba];
