/**
 * OMBOR & M-29 — markaziy ombor (`t2_ombor_qoldiq_v2` / `t2_ombor_harakat_royxat_v1`), obyekt ombori (`t2_sklad_qoldiq` / `t2_sklad_harakat`) va M-29 chiqimi (`t2_m29_bajar_v1` / `t2_m29_bekor_v1`).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, oyS, qisqa, quruq, rpcOk, sanaS } from './ish-oqimi';

// ───────────────────────────── 1. ombor_qoldiq ─────────────────────────────

export const omborQoldiq = tool({
  nom: 'ombor_qoldiq',
  tavsif: 'Ombor qoldig\'i (faqat o\'qish): `sklad_id` berilsa markaziy ombor (`t2_ombor_qoldiq_v2`, noaniq qidiruv va variantlar guruhi bilan); '
    + '`obyekt_id` berilsa obyekt ombori (`t2_sklad_qoldiq`); ikkalasi ham berilmasa kompaniyaning markaziy omborlari ro\'yxati (`t2_sklad_mustaqil`).',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    sklad_id: z.number().int().positive().optional(),
    obyekt_id: obyektIdS.optional(),
    qidir: z.string().max(120).optional(),
    birlik: z.string().max(40).optional(),
    musbat: z.boolean().optional().describe('standart true — faqat qoldiq > 0'),
    limit: z.number().int().positive().max(500).optional(),
    offset: z.number().int().min(0).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    const limit = a.limit ?? 50;
    const offset = a.offset ?? 0;

    if (a.sklad_id != null) {
      const filtr = {
        ...(a.qidir ? { qidir: a.qidir } : {}),
        ...(a.birlik ? { birlik: a.birlik } : {}),
        musbat: a.musbat === false ? '0' : '1',
      };
      const r = (await m.query<{ r: unknown }>(
        'select public.t2_ombor_qoldiq_v2($1, $2, $3, $4::jsonb, $5, $6) as r',
        [aktor, a.kompaniya_id, a.sklad_id, JSON.stringify(filtr), limit, offset])).rows[0]?.r;
      return { rejim: 'markaziy_ombor', kompaniya_id: a.kompaniya_id, sklad_id: a.sklad_id, natija: r ?? null };
    }

    if (a.obyekt_id != null) {
      const ob = await obyektBormi(m, a.obyekt_id);
      if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
      const params: unknown[] = [a.kompaniya_id, a.obyekt_id];
      const shart = ['kompaniya_id = $1', 'obyekt_id = $2'];
      if (a.musbat !== false) shart.push('coalesce(qoldiq, 0) > 0');
      if (a.qidir) { params.push(`%${a.qidir}%`); shart.push(`nomi ilike $${params.length}`); }
      if (a.birlik) { params.push(a.birlik); shart.push(`birligi ilike $${params.length}`); }
      const r = await m.query(
        `select turi, nomi, birligi, qoldiq, versiya, oxirgi_harakat from public.t2_sklad_qoldiq where ${shart.join(' and ')} order by nomi limit ${limit + 1} offset ${offset}`,
        params);
      const yana = r.rows.length > limit;
      return {
        rejim: 'obyekt_ombor', kompaniya_id: a.kompaniya_id, obyekt_id: a.obyekt_id, obyekt_nom: ob.nom,
        qatorlar: r.rows.slice(0, limit), yana_bor: yana, keyingi_offset: yana ? offset + limit : null,
      };
    }

    const r = await m.query(
      "select id, nomi, manzil, masul_shaxs, holat, yaratilgan_vaqt from public.t2_sklad_mustaqil where kompaniya_id = $1 and holat = 'faol' order by id limit 200",
      [a.kompaniya_id]);
    return { rejim: 'omborlar_royxati', kompaniya_id: a.kompaniya_id, omborlar: r.rows };
  }),
});

// ───────────────────────────── 2. ombor_tarix ─────────────────────────────

export const omborTarix = tool({
  nom: 'ombor_tarix',
  tavsif: 'Ombor harakatlari tarixi (faqat o\'qish): `sklad_id` uchun markaziy ombor harakatlari (`t2_ombor_harakat_royxat_v1` yoki `kalit`+`birlik` bo\'lsa `t2_ombor_tarix_v1`); '
    + '`obyekt_id` uchun obyekt harakatlari (`t2_sklad_harakat`, prixod/rasxod/M-29).',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    sklad_id: z.number().int().positive().optional(),
    obyekt_id: obyektIdS.optional(),
    kalit: z.string().max(120).optional().describe('markaziy ombor aniq guruh tarixi uchun'),
    birlik: z.string().max(40).optional(),
    qidir: z.string().max(120).optional(),
    operatsiya: z.enum(['prixod', 'rasxod']).optional(),
    yetkazuvchi: z.string().max(120).optional(),
    dan: sanaS.optional(),
    gacha: sanaS.optional(),
    limit: z.number().int().positive().max(200).optional(),
    offset: z.number().int().min(0).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    if (a.sklad_id == null && a.obyekt_id == null) throw new Error('`sklad_id` yoki `obyekt_id` dan birini bering.');
    const limit = a.limit ?? 50;
    const offset = a.offset ?? 0;

    if (a.sklad_id != null) {
      if (a.kalit && a.birlik) {
        const r = (await m.query<{ r: unknown }>(
          'select public.t2_ombor_tarix_v1($1, $2, $3, $4, $5, $6, $7) as r',
          [aktor, a.kompaniya_id, a.sklad_id, a.kalit, a.birlik, limit, offset])).rows[0]?.r;
        return { rejim: 'markaziy_guruh_tarix', sklad_id: a.sklad_id, natija: r ?? null };
      }
      const filtr = {
        ...(a.dan ? { dan: a.dan } : {}),
        ...(a.gacha ? { gacha: a.gacha } : {}),
        ...(a.qidir ? { qidir: a.qidir } : {}),
        ...(a.operatsiya ? { operatsiya: a.operatsiya } : {}),
        ...(a.yetkazuvchi ? { yetkazuvchi: a.yetkazuvchi } : {}),
      };
      const r = (await m.query<{ r: unknown }>(
        'select public.t2_ombor_harakat_royxat_v1($1, $2, $3, $4::jsonb, $5, $6) as r',
        [aktor, a.kompaniya_id, a.sklad_id, JSON.stringify(filtr), limit, offset])).rows[0]?.r;
      return { rejim: 'markaziy_harakatlar', sklad_id: a.sklad_id, natija: r ?? null };
    }

    const ob = await obyektBormi(m, a.obyekt_id!);
    if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
    const params: unknown[] = [a.kompaniya_id, a.obyekt_id!];
    const shart = ['kompaniya_id = $1', 'obyekt_id = $2', "coalesce(holat, 'faol') = 'faol'"];
    if (a.dan) { params.push(a.dan); shart.push(`sana >= $${params.length}`); }
    if (a.gacha) { params.push(a.gacha); shart.push(`sana <= $${params.length}`); }
    if (a.operatsiya) { params.push(a.operatsiya); shart.push(`operatsiya = $${params.length}`); }
    if (a.qidir) { params.push(`%${a.qidir}%`); shart.push(`nomi ilike $${params.length}`); }
    const r = await m.query(
      `select id, sana, operatsiya, turi, nomi, birligi, obyomi, postavshik, qabul_qiluvchi, manba, m29_hujjat_id, izoh, yaratildi
         from public.t2_sklad_harakat where ${shart.join(' and ')} order by sana desc, id desc limit ${limit + 1} offset ${offset}`,
      params);
    const yana = r.rows.length > limit;
    return {
      rejim: 'obyekt_harakatlar', kompaniya_id: a.kompaniya_id, obyekt_id: a.obyekt_id,
      qatorlar: r.rows.slice(0, limit), yana_bor: yana, keyingi_offset: yana ? offset + limit : null,
    };
  }),
});

// ───────────────────────────── 3. m29_royxat + m29 ─────────────────────────────

async function m29RoyxatOqish(m: Mijoz, obyektId: number, aktor: number) {
  const ob = await obyektBormi(m, obyektId);
  if (ob.kompaniya_id != null) await azoTekshir(m, Number(ob.kompaniya_id), aktor);
  const rows = (await m.query(
    'select id, obyekt_id, davr, holat, qator_soni, manfiy_qoldiq, trigger_bekor_soni, bajarildi, bekor_vaqt, bekor_sabab from public.t2_m29_hujjat where obyekt_id = $1 order by davr desc, id desc limit 100',
    [obyektId])).rows;
  return { obyekt_id: obyektId, obyekt_nom: ob.nom, m29lar: rows };
}

export const m29Royxat = tool({
  nom: 'm29_royxat',
  tavsif: 'Obyektning M-29 hujjatlari ro\'yxati (`t2_m29_hujjat`) — faqat o\'qish (READ ONLY). M-29 bajarish yoki bekor qilish uchun — `m29`.',
  kirish: {
    obyekt_id: obyektIdS,
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish((m) => m29RoyxatOqish(m, a.obyekt_id, mu.aktorKerak())),
});

export const m29 = tool({
  nom: 'm29',
  tavsif: 'M-29 (material chiqimi — ombor faqat M-29 orqali kamayadi): faqat ko\'rish uchun — `m29_royxat` dan foydalaning (`amal:"royxat"` eskirgan — `m29_royxat` dan foydalaning). '
    + '`amal:"bajar"` — `davr` (YYYY-MM) uchun materiallarni ombordan chiqim qilish (`t2_m29_bajar_v1`); '
    + '`amal:"bekor"` — bajarilgan M-29 (`m29_id`) ni bekor qilish va qoldiqni qaytarish (`t2_m29_bekor_v1`).',
  kirish: {
    amal: z.enum(['royxat', 'bajar', 'bekor']).optional().describe('standart: royxat (eskirgan — m29_royxat dan foydalaning)'),
    obyekt_id: obyektIdS.optional(),
    davr: oyS.optional().describe('bajar uchun majburiy: YYYY-MM'),
    qatorlar: z.array(z.object({
      nomi: z.string().min(1).max(500),
      birligi: z.string().min(1).max(60),
      miqdor: z.number().positive(),
    })).min(1).max(500).optional(),
    manfiyga_ruxsat: z.boolean().optional(),
    trigger_bekor: z.boolean().optional(),
    m29_id: z.number().int().positive().optional().describe('bekor uchun t2_m29_hujjat.id'),
    sabab: z.string().min(3).max(500).optional().describe('bekor sababi'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const amal = a.amal ?? 'royxat';
    if (amal === 'royxat') {
      if (!a.obyekt_id) throw new Error('amal="royxat" uchun `obyekt_id` majburiy.');
      return mu.oqish((m) => m29RoyxatOqish(m, a.obyekt_id!, aktor));
    }

    const dry = quruq(a.dry_run);
    if (amal === 'bajar') {
      if (!a.obyekt_id || !a.davr || !a.qatorlar?.length) {
        throw new Error('amal="bajar" uchun `obyekt_id`, `davr` (YYYY-MM) va `qatorlar` majburiy.');
      }
      return mu.yozish({ tool: 'm29', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `M-29 ${a.davr}: ${a.qatorlar.length} material` }, async (m) => {
        const ob = await obyektBormi(m, a.obyekt_id!);
        const kid = Number(ob.kompaniya_id);
        await azoTekshir(m, kid, aktor);
        const res = await rpcOk(m, 't2_m29_bajar_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: kid,
          p_obyekt_id: a.obyekt_id,
          p_davr: a.davr,
          p_qatorlar: a.qatorlar,
          p_operation_id: a.operation_id ?? randomUUID(),
          p_manfiyga_ruxsat: a.manfiyga_ruxsat ?? false,
          p_trigger_bekor: a.trigger_bekor ?? false,
        }, aktor);
        return { obyekt_id: a.obyekt_id, davr: a.davr, natija: res };
      });
    }

    if (!a.m29_id || !a.sabab) throw new Error('amal="bekor" uchun `m29_id` va `sabab` majburiy.');
    const m29Ol = async (m: Parameters<Parameters<typeof mu.yozish>[1]>[0]) => {
      const r = (await m.query<{ id: number; obyekt_id: number; kompaniya_id: number; davr: string; holat: string }>(
        'select id, obyekt_id, kompaniya_id, davr, holat from public.t2_m29_hujjat where id = $1', [a.m29_id])).rows[0];
      if (!r) throw new Error(`M-29 #${a.m29_id} topilmadi.`);
      return r;
    };
    return mu.yozish({ tool: 'm29', args: a, dryRun: dry, obyektId: async (m) => Number((await m29Ol(m)).obyekt_id), izoh: `M-29 #${a.m29_id} bekor: ${qisqa(a.sabab, 60)}` }, async (m) => {
      const doc = await m29Ol(m);
      const kid = Number(doc.kompaniya_id);
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);
      const res = await rpcOk(m, 't2_m29_bekor_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_hujjat_id: Number(doc.id),
        p_sabab: a.sabab,
      }, aktor);
      return { m29_id: Number(doc.id), obyekt_id: Number(doc.obyekt_id), davr: doc.davr, natija: res };
    });
  },
});

export const OMBOR_M29_TOOLLAR = [omborQoldiq, omborTarix, m29Royxat, m29];
