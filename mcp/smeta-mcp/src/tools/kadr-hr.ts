/**
 * KADR / HR / OYLIK / NARYAD MCP TOOLLARI:
 * - `kadr_holat`: xodimlar (`t2_kadr_mustaqil` × `t2_hr_xodim`), tabel (`t2_hr_tabel`), oylik (`t2_hr_oylik_buxgalteriya_v1` / `t2_hr_oylik`) va naryadlar (`t2_naryad`) — faqat o'qish.
 * - `kadr_yoz`: xodim saqlash, tabel kiritish, oylik hisoblash/tasdiqlash/qaytarish va naryad boshqaruvi (`dry_run` standart).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, oyS, quruq, rpcOk, ruxsatTekshir } from './ish-oqimi';

// ───────────────────────────── 1. kadr_holat ─────────────────────────────

export const kadrHolat = tool({
  nom: 'kadr_holat',
  tavsif: 'Kadrlar, tabel, oylik hisob-kitobi va naryadlar ro\'yxati (faqat o\'qish): '
    + '`bolim` = xodimlar | tabel | oylik | naryadlar (`oy` YYYY-MM — tabel/oylik uchun). PII (pasport/PINFL) qaytarilmaydi. Maosh faqat oylik huquqi borga; aks holda null va `maosh_yopiq:true`.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    bolim: z.enum(['xodimlar', 'tabel', 'oylik', 'naryadlar']).optional().describe('standart: xodimlar'),
    oy: oyS.optional().describe('tabel va oylik uchun YYYY-MM'),
    obyekt_id: obyektIdS.optional().describe('naryadlar filtri'),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    const bolim = a.bolim ?? 'xodimlar';
    const limit = a.limit ?? 100;

    if (bolim === 'xodimlar') {
      await ruxsatTekshir(m, a.kompaniya_id, aktor, ['hr.read', 'payroll.read']);
      const rows = (await m.query(
        `with p as (select public.t2_permission_allowed_v2($1, $3::bigint, 'payroll.read') or public.t2_permission_allowed_v2($1, $3::bigint, 'hr.write') as maosh)
         select k.id as kadr_id, k.ism_sharif, k.lavozim, case when p.maosh then k.oylik_maosh end as oylik_maosh, not p.maosh as maosh_yopiq, k.valyuta, k.holat, k.foydalanuvchi_id,
                x.rol as hr_rol, x.grafik, x.baza_turi, case when p.maosh then x.baza_summa end as baza_summa, x.sxema_id, x.qabul_sana::text as qabul_sana, x.versiya
           from p cross join public.t2_kadr_mustaqil k
           left join public.t2_hr_xodim x on x.kadr_id = k.id
          where k.kompaniya_id = $1 and coalesce(k.holat, 'faol') <> 'bekor'
          order by k.ism_sharif nulls last, k.id limit $2`,
        [a.kompaniya_id, limit, aktor])).rows;
      return { kompaniya_id: a.kompaniya_id, bolim, soni: rows.length, xodimlar: rows };
    }

    if (bolim === 'tabel') {
      const oy = a.oy ?? new Date().toISOString().slice(0, 7);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, ['hr.read', 'hr.tabel.write', 'payroll.read']);
      const rows = (await m.query(
        `select t.kadr_id, k.ism_sharif, t.oy::text as oy, t.kunlar, t.holat, t.versiya, t.yangilandi
           from public.t2_hr_tabel t
           join public.t2_kadr_mustaqil k on k.id = t.kadr_id
          where t.kompaniya_id = $1 and t.oy = ($2 || '-01')::date
          order by k.ism_sharif nulls last, t.kadr_id limit $3`,
        [a.kompaniya_id, oy, limit])).rows;
      return { kompaniya_id: a.kompaniya_id, bolim, oy, soni: rows.length, tabel: rows };
    }

    if (bolim === 'oylik') {
      const oy = a.oy ?? new Date().toISOString().slice(0, 7);
      await ruxsatTekshir(m, a.kompaniya_id, aktor, 'payroll.read');
      const tasdiqlangan = await rpcOk(m, 't2_hr_oylik_buxgalteriya_v1', { p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_oy: oy }, aktor);
      const qoralama = (await m.query(
        `select y.id, y.kadr_id, k.ism_sharif, y.holat, y.norma_kun, y.kun_ishlagan, y.baza, y.kpi_f2, y.bonus, y.jarima, y.hisoblangan, y.ndfl, y.inps, y.sof, y.versiya
           from public.t2_hr_oylik y
           join public.t2_kadr_mustaqil k on k.id = y.kadr_id
          where y.kompaniya_id = $1 and y.oy = ($2 || '-01')::date
          order by k.ism_sharif nulls last, y.kadr_id limit $3`,
        [a.kompaniya_id, oy, limit])).rows;
      return { kompaniya_id: a.kompaniya_id, bolim, oy, tasdiqlangan, barcha_qatorlar: qoralama };
    }

    await ruxsatTekshir(m, a.kompaniya_id, aktor, ['smeta.read', 'hr.read']);
    const rows = (await m.query(
      `select id, obyekt_id, raqam, davr_dan::text as davr_dan, davr_gacha::text as davr_gacha,
              usta_nom, brigada, holat, xarajat_summa, versiya, yaratildi
         from public.t2_naryad
        where kompaniya_id = $1 and ($2::bigint is null or obyekt_id = $2)
        order by id desc limit $3`,
      [a.kompaniya_id, a.obyekt_id ?? null, limit])).rows;
    return { kompaniya_id: a.kompaniya_id, bolim, soni: rows.length, naryadlar: rows };
  }),
});

// ───────────────────────────── 2. kadr_yoz ─────────────────────────────

export const kadrYoz = tool({
  nom: 'kadr_yoz',
  tavsif: 'Kadr, tabel, oylik va naryad yozuvlari (`dry_run:true` standart + ROLLBACK): '
    + '`xodim_saqla` (`t2_hr_xodim_saqla_v1`) | `tabel_saqla` (`t2_hr_tabel_saqla_v1`) | '
    + '`oylik_hisobla` (`t2_hr_oylik_hisobla_v1`: hisobla/tasdiqla/qaytar) | `naryad` (`t2_naryad_yoz_v1`).',
  kirish: {
    amal: z.enum(['xodim_saqla', 'tabel_saqla', 'oylik_hisobla', 'naryad']),
    kompaniya_id: z.number().int().positive(),
    kadr_id: z.number().int().positive().optional(),
    profil: z.record(z.string(), z.any()).optional().describe('xodim_saqla: {ism, lavozim, rol, grafik, baza_turi, baza_summa, ...}'),
    pii: z.record(z.string(), z.any()).optional(),
    obyektlar: z.array(z.record(z.string(), z.any())).max(200).optional(),
    oy: oyS.optional(),
    qatorlar: z.array(z.record(z.string(), z.any())).max(500).optional().describe('tabel_saqla: [{kadr_id, kunlar:{"1":"K",...}, holat?}]'),
    oylik_amal: z.enum(['hisobla', 'tasdiqla', 'qaytar']).optional(),
    kadr_ids: z.array(z.number().int().positive()).max(1000).optional(),
    naryad_amal: z.enum(['yarat', 'bajarildi', 'qabul', 'narx', 'fakt_yozildi', 'hisobla', 'bekor']).optional(),
    naryad_id: z.number().int().positive().optional(),
    yuk: z.record(z.string(), z.any()).optional().describe('naryad yuk obyekti'),
    kutilgan_versiya: z.number().int().min(0).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'kadr_yoz', args: a, dryRun: dry, izoh: a.amal }, async (m) => {
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, a.kompaniya_id, aktor);

      if (a.amal === 'xodim_saqla') {
        await ruxsatTekshir(m, a.kompaniya_id, aktor, 'hr.write');
        if (a.pii) await ruxsatTekshir(m, a.kompaniya_id, aktor, 'hr.pii.write');
        const res = await rpcOk(m, 't2_hr_xodim_saqla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_kadr_id: a.kadr_id ?? null,
          p_profil: a.profil ?? null,
          p_pii: a.pii ?? null,
          p_obyektlar: a.obyektlar ?? null,
          p_kutilgan_versiya: a.kutilgan_versiya ?? null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (a.amal === 'tabel_saqla') {
        if (!a.oy || !a.qatorlar?.length) throw new Error('tabel_saqla: `oy` va `qatorlar` majburiy.');
        await ruxsatTekshir(m, a.kompaniya_id, aktor, ['hr.tabel.write', 'hr.write']);
        const res = await rpcOk(m, 't2_hr_tabel_saqla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_oy: a.oy,
          p_qatorlar: a.qatorlar,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, oy: a.oy, natija: res };
      }

      if (a.amal === 'oylik_hisobla') {
        if (!a.oy || !a.oylik_amal) throw new Error('oylik_hisobla: `oy` va `oylik_amal` (hisobla|tasdiqla|qaytar) majburiy.');
        await ruxsatTekshir(m, a.kompaniya_id, aktor, 'payroll.write');
        const res = await rpcOk(m, 't2_hr_oylik_hisobla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_oy: a.oy,
          p_amal: a.oylik_amal,
          p_kadr_ids: a.kadr_ids ?? null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, oy: a.oy, natija: res };
      }

      if (!a.naryad_amal) throw new Error('naryad: `naryad_amal` majburiy.');
      await ruxsatTekshir(m, a.kompaniya_id, aktor, ['hr.write', 'hr.tabel.write', 'payroll.write', 'smeta.write']);
      const res = await rpcOk(m, 't2_naryad_yoz_v1', {
        p_kompaniya_id: a.kompaniya_id,
        p_actor_id: aktor,
        p_operation_id: op,
        p_amal: a.naryad_amal,
        p_naryad_id: a.naryad_id ?? null,
        p_kutilgan_versiya: a.kutilgan_versiya ?? null,
        p_yuk: a.yuk ?? {},
      }, aktor);
      return { amal: a.amal, kompaniya_id: a.kompaniya_id, naryad_amal: a.naryad_amal, natija: res };
    });
  },
});

export const KADR_HR_TOOLLAR = [kadrHolat, kadrYoz];
