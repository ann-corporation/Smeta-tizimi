/**
 * TA'MINOT (ZAYAVKA, BUYURTMA, MARKAZIY OMBOR BERISH) VA SMETA VERSIYA PRO MCP TOOLLARI:
 * - `taminot_royxat`: buyurtmalar, buyurtma tafsiloti va obyekt zayavkalari (faqat o'qish).
 * - `taminot_boshqar`: buyurtma yaratish/o'tkazish/qabul/yakunlash, zayavka yaratish/holat, markaziy ombor -> obyekt berish, sklad kirim/rasxod (`dry_run` standart).
 * - `smeta_versiya_boshqar`: smeta versiya yaratish, qaror, bekor, faollashtirish va RES narxlash (`t2_smeta_narxla_res_v3`, `dry_run` standart).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { farqQur, obyektBormi, smetaSummaServer } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, qisqa, quruq, rpcOk, ruxsatTekshir, sanaS } from './ish-oqimi';

// ───────────────────────────── 1. taminot_royxat ─────────────────────────────

export const taminotRoyxat = tool({
  nom: 'taminot_royxat',
  tavsif: 'Buyurtmalar va obyekt zayavkalari ro\'yxati (faqat o\'qish): '
    + '`turi:"buyurtmalar"` (`t2_buyurtmalar_v1`, yonalish: meniki|menga) | '
    + '`turi:"buyurtma_tafsilot"` (`buyurtma_id`) | '
    + '`turi:"zayavkalar"` (`t2_zayavka_royxat`, ixtiyoriy `obyekt_id`).',
  kirish: {
    turi: z.enum(['buyurtmalar', 'buyurtma_tafsilot', 'zayavkalar']).optional().describe('standart: zayavkalar'),
    kompaniya_id: z.number().int().positive(),
    obyekt_id: obyektIdS.optional(),
    buyurtma_id: z.number().int().positive().optional(),
    yonalish: z.enum(['meniki', 'menga']).optional(),
    buyurtma_tur: z.string().max(40).optional(),
    holat: z.string().max(40).optional(),
    keyin_id: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(100).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    const turi = a.turi ?? 'zayavkalar';

    if (turi === 'buyurtmalar') {
      const r = await rpcOk(m, 't2_buyurtmalar_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: a.kompaniya_id,
        p_yonalish: a.yonalish ?? 'meniki',
        p_tur: a.buyurtma_tur ?? null,
        p_holat: a.holat ?? null,
        p_limit: a.limit ?? 50,
        p_keyin_id: a.keyin_id ?? null,
      }, aktor);
      return { turi, kompaniya_id: a.kompaniya_id, natija: r };
    }

    if (turi === 'buyurtma_tafsilot') {
      if (!a.buyurtma_id) throw new Error('buyurtma_tafsilot: `buyurtma_id` majburiy.');
      const r = await rpcOk(m, 't2_buyurtma_tafsilot_v1', {
        p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_buyurtma_id: a.buyurtma_id,
      }, aktor);
      return { turi, buyurtma_id: a.buyurtma_id, natija: r };
    }

    await ruxsatTekshir(m, a.kompaniya_id, aktor, ['warehouse.read', 'procurement.read', 'smeta.read']);
    const params: unknown[] = [a.kompaniya_id];
    const shart = ['kompaniya_id = $1'];
    if (a.obyekt_id != null) { params.push(a.obyekt_id); shart.push(`obyekt_id = $${params.length}`); }
    if (a.holat) { params.push(a.holat); shart.push(`coalesce(status, holat) = $${params.length}`); }
    const rows = (await m.query(
      `select id, obyekt_id, obyekt_nomi, buyurtma_raqami, maxsulot, miqdor, birlik, holat, status,
              yetkazilgan_miqdor, remaining_qty, kerakli_sana::text as kerakli_sana, muhimlik, izoh, version, created_at
         from public.t2_zayavka_royxat where ${shart.join(' and ')} order by id desc limit ${a.limit ?? 50}`,
      params)).rows;
    return { turi, kompaniya_id: a.kompaniya_id, soni: rows.length, zayavkalar: rows };
  }),
});

// ───────────────────────────── 2. taminot_boshqar ─────────────────────────────

export const taminotBoshqar = tool({
  nom: 'taminot_boshqar',
  tavsif: 'Ta\'minot, zayavka, buyurtma va ombor harakatlari (`dry_run:true` standart + ROLLBACK): '
    + '`buyurtma_yarat` | `buyurtma_otish` | `buyurtma_qabul` | `buyurtma_yakunla` | '
    + '`zayavka_yarat` | `zayavka_holat` | `markaziy_berdim` | `sklad_yoz`.',
  kirish: {
    amal: z.enum(['buyurtma_yarat', 'buyurtma_otish', 'buyurtma_qabul', 'buyurtma_yakunla', 'zayavka_yarat', 'zayavka_holat', 'markaziy_berdim', 'sklad_yoz']),
    kompaniya_id: z.number().int().positive(),
    obyekt_id: obyektIdS.optional(),
    sklad_id: z.number().int().positive().optional(),
    buyurtma_id: z.number().int().positive().optional(),
    shartnoma_id: z.number().int().positive().optional(),
    ijrochi_kompaniya_id: z.number().int().positive().optional(),
    aloqa_id: z.number().int().positive().optional(),
    taklif_id: z.number().int().positive().optional(),
    zayavka_id: z.number().int().positive().optional(),
    buyurtma_tur: z.string().max(40).optional(),
    holat: z.string().max(40).optional(),
    bosqich: z.string().max(40).optional(),
    qatorlar: z.array(z.record(z.string(), z.any())).max(200).optional(),
    shart: z.record(z.string(), z.any()).optional(),
    hujjat_idlar: z.array(z.number().int().positive()).max(50).optional(),
    // zayavka / sklad
    nomi: z.string().max(500).optional(),
    birligi: z.string().max(100).optional(),
    miqdor: z.number().positive().optional(),
    operatsiya: z.enum(['prixod', 'rasxod']).optional(),
    sana: sanaS.optional(),
    kerakli_sana: sanaS.optional(),
    muhimlik: z.enum(['low', 'normal', 'high', 'past', 'orta', 'yuqori']).optional(),
    yetkazuvchi: z.string().max(200).optional(),
    qabul_qiluvchi: z.string().max(300).optional(),
    izoh: z.string().max(1000).optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'taminot_boshqar', args: a, dryRun: dry, obyektId: a.obyekt_id ?? null, izoh: a.amal }, async (m) => {
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, a.kompaniya_id, aktor);

      if (a.amal.startsWith('buyurtma_')) await ruxsatTekshir(m, a.kompaniya_id, aktor, ['procurement.write', 'warehouse.write', 'document.write']);

      if (a.amal === 'buyurtma_yarat') {
        const res = await rpcOk(m, 't2_buyurtma_yarat_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_operation_id: op,
          p_tur: a.buyurtma_tur ?? 'material', p_ijrochi_kompaniya_id: a.ijrochi_kompaniya_id ?? null,
          p_aloqa_id: a.aloqa_id ?? null, p_taklif_id: a.taklif_id ?? null, p_obyekt_id: a.obyekt_id ?? null,
          p_qatorlar: a.qatorlar ?? [], p_shart: a.shart ?? {},
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (a.amal === 'buyurtma_otish') {
        if (!a.buyurtma_id || !a.holat) throw new Error('buyurtma_otish: `buyurtma_id` va `holat` majburiy.');
        const b = (await m.query<{ versiya: number }>('select versiya from public.t2_buyurtma where id = $1 and (kompaniya_id = $2 or ijrochi_kompaniya_id = $2)', [a.buyurtma_id, a.kompaniya_id])).rows[0];
        if (!b) throw new Error(`Buyurtma #${a.buyurtma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_buyurtma_otish_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_operation_id: op, p_buyurtma_id: a.buyurtma_id,
          p_kutilgan_versiya: a.kutilgan_versiya ?? Number(b.versiya), p_holat: a.holat,
          p_bosqich: a.bosqich ?? null, p_izoh: a.izoh ?? null, p_dalil_hujjat_idlar: a.hujjat_idlar ?? null,
        }, aktor);
        return { amal: a.amal, buyurtma_id: a.buyurtma_id, natija: res };
      }

      if (a.amal === 'buyurtma_qabul') {
        if (!a.buyurtma_id || !a.qatorlar?.length) throw new Error('buyurtma_qabul: `buyurtma_id` va `qatorlar` majburiy.');
        const b = (await m.query<{ versiya: number }>('select versiya from public.t2_buyurtma where id = $1 and kompaniya_id = $2', [a.buyurtma_id, a.kompaniya_id])).rows[0];
        if (!b) throw new Error(`Buyurtma #${a.buyurtma_id} topilmadi.`);
        const res = await rpcOk(m, 't2_buyurtma_qabul_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_operation_id: op, p_buyurtma_id: a.buyurtma_id,
          p_kutilgan_versiya: a.kutilgan_versiya ?? Number(b.versiya), p_qatorlar: a.qatorlar,
          p_hujjat_idlar: a.hujjat_idlar ?? null, p_izoh: a.izoh ?? null,
        }, aktor);
        return { amal: a.amal, buyurtma_id: a.buyurtma_id, natija: res };
      }

      if (a.amal === 'buyurtma_yakunla') {
        if (!a.buyurtma_id) throw new Error('buyurtma_yakunla: `buyurtma_id` majburiy.');
        const res = await rpcOk(m, 't2_buyurtma_qabul_yakunla_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_operation_id: op, p_buyurtma_id: a.buyurtma_id, p_shartnoma_id: a.shartnoma_id ?? null,
        }, aktor);
        return { amal: a.amal, buyurtma_id: a.buyurtma_id, natija: res };
      }

      if (a.amal === 'zayavka_yarat' || a.amal === 'zayavka_holat') {
        await ruxsatTekshir(m, a.kompaniya_id, aktor, ['warehouse.write', 'document.write', 'procurement.write']);
        if (a.amal === 'zayavka_yarat') {
          if (!a.obyekt_id || !a.nomi || !a.birligi || !a.miqdor) throw new Error('zayavka_yarat: `obyekt_id`, `nomi`, `birligi`, `miqdor` majburiy.');
          const ob = await obyektBormi(m, a.obyekt_id);
          if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
          const res = await rpcOk(m, 't2_erp_amal', {
            p_kompaniya_id: a.kompaniya_id,
            p_operatsiya: 'zayavka_yarat',
            p_payload: {
              obyekt_id: a.obyekt_id, item_text: a.nomi.trim(), requested_qty: a.miqdor, unit: a.birligi.trim(),
              required_date: a.kerakli_sana ?? null, priority: a.muhimlik ?? 'normal', note: a.izoh ?? null, operation_id: op,
            },
            p_kim: `mcp:actor:${aktor}`,
          }, aktor);
          return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res };
        }
        if (!a.zayavka_id || !a.holat) throw new Error('zayavka_holat: `zayavka_id` va `holat` majburiy.');
        // Tasdiqlash saytdagi bilan bir xil ruxsat talab qiladi (Xarid sahifasi: procurement.approve).
        if (a.holat === 'approved') await ruxsatTekshir(m, a.kompaniya_id, aktor, 'procurement.approve');
        const res = await rpcOk(m, 't2_erp_amal', {
          p_kompaniya_id: a.kompaniya_id,
          p_operatsiya: a.holat === 'cancelled' || a.holat === 'bekor' ? 'zayavka_ochir' : 'zayavka_holat',
          p_payload: { id: a.zayavka_id, status: a.holat, holat: a.holat, kutilgan_versiya: a.kutilgan_versiya ?? null, izoh: a.izoh ?? null, operation_id: op },
          p_kim: `mcp:actor:${aktor}`,
        }, aktor);
        return { amal: a.amal, zayavka_id: a.zayavka_id, natija: res };
      }

      if (a.amal === 'markaziy_berdim') {
        if (!a.sklad_id || !a.obyekt_id || !a.nomi || !a.birligi || !a.miqdor) {
          throw new Error('markaziy_berdim: `sklad_id`, `obyekt_id`, `nomi`, `birligi`, `miqdor` majburiy.');
        }
        await ruxsatTekshir(m, a.kompaniya_id, aktor, ['warehouse.write', 'document.write']);
        const obM = await obyektBormi(m, a.obyekt_id);
        if (Number(obM.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
        const res = await rpcOk(m, 't2_sklad_markaziy_berdim_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_sklad_id: a.sklad_id, p_obyekt_id: a.obyekt_id,
          p_nomi: a.nomi.trim(), p_birligi: a.birligi.trim(), p_miqdor: a.miqdor, p_sana: a.sana ?? null,
          p_qabul_qiluvchi: a.qabul_qiluvchi ?? null, p_izoh: a.izoh ?? null, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, sklad_id: a.sklad_id, obyekt_id: a.obyekt_id, natija: res };
      }

      if (!a.obyekt_id || !a.operatsiya || !a.nomi || !a.birligi || !a.miqdor) {
        throw new Error('sklad_yoz: `obyekt_id`, `operatsiya` (prixod|rasxod), `nomi`, `birligi`, `miqdor` majburiy.');
      }
      await ruxsatTekshir(m, a.kompaniya_id, aktor, ['warehouse.write', 'document.write']);
      const ob = await obyektBormi(m, a.obyekt_id);
      if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
      const res = await rpcOk(m, 't2_skladga_yozish', {
        p_kompaniya_id: a.kompaniya_id, p_operatsiya: a.operatsiya, p_obyekt_id: a.obyekt_id,
        p_turi: 'МАТ', p_sana: a.sana ?? new Date().toISOString().slice(0, 10), p_nomi: a.nomi.trim(),
        p_birligi: a.birligi.trim(), p_obyomi: a.miqdor, p_postavshik: a.yetkazuvchi ?? null,
        p_qabul_qiluvchi: a.qabul_qiluvchi ?? null, p_qabul_turi: null, p_izoh: a.izoh ?? null,
        p_operation_id: op, p_manba: 'mcp', p_kim: `mcp:actor:${aktor}`,
      }, aktor);
      return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res };
    });
  },
});

// ───────────────────────────── 3. smeta_versiya_boshqar ─────────────────────────────

export const smetaVersiyaBoshqar = tool({
  nom: 'smeta_versiya_boshqar',
  tavsif: 'Smeta versiyalari boshqaruvi va RES narxlash (`dry_run:true` standart + ROLLBACK): '
    + '`versiya_yarat` | `versiya_qaror` | `versiya_bekor` | `versiya_faollashtir` | `res_narxla` (`t2_smeta_narxla_res_v3`).',
  kirish: {
    amal: z.enum(['versiya_yarat', 'versiya_qaror', 'versiya_bekor', 'versiya_faollashtir', 'res_narxla']),
    obyekt_id: obyektIdS,
    versiya_id: z.number().int().positive().optional(),
    nom: z.string().max(300).optional(),
    tur: z.string().max(60).optional(),
    manba_sana: sanaS.optional(),
    manba_fayllar: z.array(z.object({ nom: z.string().max(300), hajm: z.number().nullable().optional() })).max(200).optional(),
    qarorlar: z.array(z.record(z.string(), z.any())).max(2000).optional(),
    qatorlar: z.array(z.record(z.string(), z.any())).max(10000).optional().describe('versiya_faollashtir qatorlari'),
    manba: z.record(z.string(), z.any()).optional(),
    narxlar: z.array(z.object({ nom: z.string().min(1), birlik: z.string().min(1), narx: z.number().min(0) })).min(1).max(10000).optional().describe('res_narxla uchun [{nom, birlik, narx}]'),
    nol_ham: z.boolean().optional().describe('true: narxi 0 bo\'lgan RS/MAT/OB larni ham narxlash'),
    sabab: z.string().max(1000).optional(),
    izoh: z.string().max(2000).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'smeta_versiya_boshqar', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: a.amal }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const kid = Number(ob.kompaniya_id);
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);
      await ruxsatTekshir(m, kid, aktor, 'smeta.write');
      if ((a.amal === 'versiya_qaror' || a.amal === 'versiya_bekor') && a.versiya_id) {
        const vv = (await m.query<{ id: number }>('select id from public.t2_smeta_versiya where id = $1 and obyekt_id = $2 and kompaniya_id = $3', [a.versiya_id, a.obyekt_id, kid])).rows[0];
        if (!vv) throw new Error(`Versiya #${a.versiya_id} bu obyektga tegishli emas.`);
      }

      if (a.amal === 'versiya_yarat') {
        if (!a.nom) throw new Error('versiya_yarat: `nom` majburiy.');
        const res = await rpcOk(m, 't2_smeta_versiya_yarat_v1', {
          p_kompaniya_id: kid, p_actor_id: aktor, p_obyekt_id: a.obyekt_id,
          p_nom: a.nom, p_tur: a.tur ?? 'tuzatish', p_manba_sana: a.manba_sana ?? null,
          p_manba_fayllar: a.manba_fayllar ?? [], p_izoh: a.izoh ?? null, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res };
      }

      if (a.amal === 'versiya_qaror') {
        if (!a.versiya_id || !a.qarorlar?.length) throw new Error('versiya_qaror: `versiya_id` va `qarorlar` majburiy.');
        const res = await rpcOk(m, 't2_smeta_versiya_qaror_v1', {
          p_kompaniya_id: kid, p_actor_id: aktor, p_versiya_id: a.versiya_id, p_qarorlar: a.qarorlar, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, versiya_id: a.versiya_id, natija: res };
      }

      if (a.amal === 'versiya_bekor') {
        if (!a.versiya_id) throw new Error('versiya_bekor: `versiya_id` majburiy.');
        const res = await rpcOk(m, 't2_smeta_versiya_bekor_v1', {
          p_kompaniya_id: kid, p_actor_id: aktor, p_versiya_id: a.versiya_id, p_sabab: a.sabab ?? null, p_operation_id: op,
        }, aktor);
        return { amal: a.amal, versiya_id: a.versiya_id, natija: res };
      }

      const oldin = await smetaSummaServer(m, a.obyekt_id);
      if (a.amal === 'versiya_faollashtir') {
        if (!a.qatorlar?.length) throw new Error('versiya_faollashtir: `qatorlar` majburiy.');
        const res = await rpcOk(m, 't2_smeta_versiya_faollashtir_v1', {
          p_kompaniya_id: kid, p_actor_id: aktor, p_obyekt_id: a.obyekt_id,
          p_qatorlar: a.qatorlar, p_manba: a.manba ?? {}, p_operation_id: op,
        }, aktor);
        const keyin = await smetaSummaServer(m, a.obyekt_id);
        return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res, smeta_summa: farqQur(oldin, keyin) };
      }

      if (!a.narxlar?.length) throw new Error('res_narxla: `narxlar` ([{nom, birlik, narx}]) majburiy.');
      const res = await rpcOk(m, 't2_smeta_narxla_res_v3', {
        p_kompaniya_id: kid, p_actor_id: aktor, p_obyekt_id: a.obyekt_id,
        p_operation_id: op, p_narxlar: a.narxlar, p_nol_ham: a.nol_ham === true,
      }, aktor);
      const keyin = await smetaSummaServer(m, a.obyekt_id);
      return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res, smeta_summa: farqQur(oldin, keyin) };
    });
  },
});

export const TAMINOT_SMETA_TOOLLAR = [taminotRoyxat, taminotBoshqar, smetaVersiyaBoshqar];
