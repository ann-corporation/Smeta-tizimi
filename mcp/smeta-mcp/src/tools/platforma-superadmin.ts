/**
 * PLATFORMA SUPERADMIN MCP TOOLLARI (`t2_platforma_superadmin`):
 * - `tizim_holat`: umumiy KPI, kompaniyalar, foydalanuvchilar, to'lov so'rovlari, kompaniya arizalari, token daftari, AI markaz va telemetriya (faqat o'qish).
 * - `audit_va_navbat`: platforma/kompaniya audit logi (`t2_audit_log`) va F-2 import/eksport navbati diagnostikasi (faqat o'qish).
 * - `kompaniya_boshqar`: token to'ldirish, obuna/tarif belgilash, to'lov so'rovini hal qilish, kompaniya arizasini tasdiqlash/rad etish, foydalanuvchi/a'zolik boshqaruvi (`dry_run` standart).
 * - `ai_nazorat`: AI takliflarini tasdiqlash/rad etish va o'rganish/AI nazorat buyruqlari (`dry_run` standart).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { tool } from '../tool';
import { dryRunT, opS, quruq, rpcOk, superadminTekshir } from './ish-oqimi';

// ───────────────────────────── 1. tizim_holat ─────────────────────────────

export const tizimHolat = tool({
  nom: 'tizim_holat',
  tavsif: 'Platforma superadmin boshqaruv ma\'lumotlari (faqat o\'qish, `t2_platforma_superadmin`): '
    + '`bolim` = umumiy | kompaniyalar | foydalanuvchilar | tolovlar | kompaniya_arizalar | token_daftar | ai_markaz | ai_takliflar | ai_telemetriya | stir_navbat (STIR tekshiruv navbati: kutilmoqda birinchi) | disk_sarf (kompaniyalar disk/hujjat maydoni sarfi).',
  kirish: {
    bolim: z.enum([
      'umumiy', 'kompaniyalar', 'foydalanuvchilar', 'tolovlar',
      'kompaniya_arizalar', 'token_daftar', 'ai_markaz', 'ai_takliflar', 'ai_telemetriya', 'stir_navbat', 'disk_sarf',
    ]).optional().describe('standart: umumiy'),
    kompaniya_id: z.number().int().positive().optional().describe('token_daftar yoki ai_takliflar filtri'),
    qidir: z.string().max(120).optional().describe('kompaniyalar yoki foydalanuvchilar qidiruvi'),
    holat: z.string().max(40).optional().describe('tolovlar yoki ai_takliflar holat filtri (masalan kutilmoqda)'),
    kun: z.number().int().min(1).max(30).optional().describe('ai_telemetriya uchun kunlar soni (standart 7)'),
    limit: z.number().int().positive().max(200).optional(),
    offset: z.number().int().min(0).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    await superadminTekshir(m, aktor);
    const bolim = a.bolim ?? 'umumiy';
    const limit = a.limit ?? 50;
    const offset = a.offset ?? 0;

    if (bolim === 'umumiy') {
      const umumiy = await rpcOk(m, 't2_boshqaruv_umumiy_v1', { p_actor_id: aktor }, aktor);
      const navbat = (await m.query<Record<string, unknown>>(
        `select
           (select count(*) from public.t2_tolov_sorov where holat = 'kutilmoqda')::int as tolov_kutilmoqda,
           (select count(*) from public.t2_kompaniya_royxat where holat = 'kutilmoqda')::int as kompaniya_ariza_kutilmoqda,
           (select count(*) from public.t2_agent_taklif where holat = 'kutilmoqda')::int as ai_taklif_kutilmoqda,
           (select count(*) from public.t2_f2_import_job where status in ('queued', 'running', 'paused'))::int as import_navbat_faol`,
      )).rows[0] ?? {};
      return { bolim, umumiy, kutilayotganlar: navbat };
    }

    if (bolim === 'kompaniyalar') {
      const r = await rpcOk(m, 't2_boshqaruv_kompaniyalar_v1', { p_actor_id: aktor }, aktor);
      let rows = Array.isArray(r.natija) ? r.natija as Array<Record<string, unknown>> : [];
      if (a.qidir) {
        const q = a.qidir.toLowerCase();
        rows = rows.filter((x) => String(x.nom ?? '').toLowerCase().includes(q) || String(x.kod ?? '').toLowerCase().includes(q) || String(x.inn ?? '').includes(q));
      }
      const kesim = rows.slice(offset, offset + limit);
      return { bolim, jami: rows.length, qaytarildi: kesim.length, yana_bor: offset + kesim.length < rows.length, kompaniyalar: kesim };
    }

    if (bolim === 'foydalanuvchilar') {
      const r = await rpcOk(m, 't2_boshqaruv_foydalanuvchilar_v1', { p_actor_id: aktor, p_qidiruv: a.qidir ?? null }, aktor);
      const rows = Array.isArray(r.natija) ? r.natija as Array<Record<string, unknown>> : [];
      const kesim = rows.slice(offset, offset + limit);
      return { bolim, jami: rows.length, qaytarildi: kesim.length, yana_bor: offset + kesim.length < rows.length, foydalanuvchilar: kesim };
    }

    if (bolim === 'tolovlar') {
      const r = await rpcOk(m, 't2_boshqaruv_tolovlar_v1', { p_actor_id: aktor, p_holat: a.holat ?? null }, aktor);
      return { bolim, holat: a.holat ?? null, natija: r };
    }

    if (bolim === 'kompaniya_arizalar') {
      const r = await rpcOk(m, 't2_kompaniya_royxat_royxat_v1', { p_actor_id: aktor }, aktor);
      return { bolim, natija: r };
    }

    if (bolim === 'token_daftar') {
      const r = await rpcOk(m, 't2_boshqaruv_token_daftar_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id ?? null }, aktor);
      return { bolim, kompaniya_id: a.kompaniya_id ?? null, natija: r };
    }

    if (bolim === 'stir_navbat') {
      const r = await rpcOk(m, 't2_boshqaruv_stir_navbat_v1', { p_actor_id: aktor }, aktor);
      const rows = Array.isArray(r.natija) ? r.natija as Array<Record<string, unknown>> : [];
      const f = a.holat ? rows.filter((x) => String(x.stir_holat ?? '') === a.holat) : rows;
      const kesim = f.slice(offset, offset + limit);
      return { bolim, holat: a.holat ?? null, jami: f.length, qaytarildi: kesim.length, yana_bor: offset + kesim.length < f.length, kompaniyalar: kesim };
    }

    if (bolim === 'disk_sarf') {
      const r = await rpcOk(m, 't2_boshqaruv_disk_sarf_v1', { p_actor_id: aktor, p_limit: limit, p_offset: offset }, aktor);
      return { bolim, natija: r };
    }

    if (bolim === 'ai_markaz') {
      const r = await rpcOk(m, 't2_agent_markaz_v1', { p_actor_id: aktor }, aktor);
      return { bolim, markaz: r };
    }

    if (bolim === 'ai_takliflar') {
      const r = await rpcOk(m, 't2_agent_taklif_royxat_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: a.kompaniya_id ?? null,
        p_holat: a.holat ?? 'kutilmoqda',
      }, aktor);
      return { bolim, kompaniya_id: a.kompaniya_id ?? null, holat: a.holat ?? 'kutilmoqda', takliflar: r };
    }

    const kun = a.kun ?? 7;
    const xulosa = (await m.query(
      `select yuza, model,
              count(*)::int as jami,
              count(*) filter (where not ok)::int as xato_soni,
              round(avg(kechikish_ms))::int as ortacha_ms,
              coalesce(sum(kirish_token), 0)::bigint as kirish_token,
              coalesce(sum(chiqish_token), 0)::bigint as chiqish_token
         from public.t2_ai_telemetriya
        where vaqt >= now() - ($1::int || ' days')::interval
        group by yuza, model
        order by jami desc limit 50`,
      [kun])).rows;
    const xatolar = (await m.query(
      `select id, vaqt, yuza, model, xato_kod, niyat, vositalar, vosita_xato, kechikish_ms, actor_id, kompaniya_id
         from public.t2_ai_telemetriya
        where vaqt >= now() - ($1::int || ' days')::interval and not ok
        order by id desc limit $2`,
      [kun, limit])).rows;
    return { bolim, kun, xulosa, oxirgi_xatolar: xatolar };
  }),
});

// ───────────────────────────── 2. audit_va_navbat ─────────────────────────────

export const auditVaNavbat = tool({
  nom: 'audit_va_navbat',
  tavsif: 'Platforma superadmin diagnostikasi (faqat o\'qish, `t2_platforma_superadmin`): '
    + '`turi:"audit"` — `t2_boshqaruv_audit_v1` bo\'yicha tizim/kompaniya audit jurnali; '
    + '`turi:"import_navbat"` — `t2_f2_import_job` navbati (queued/running/paused/failed, xatolar).',
  kirish: {
    turi: z.enum(['audit', 'import_navbat']).optional().describe('standart: audit'),
    kompaniya_id: z.number().int().positive().optional(),
    qidir: z.string().max(120).optional().describe('audit qidiruvi (amal, modul, kim, tafsilot)'),
    oldin_id: z.number().int().positive().optional().describe('audit sahifalash: shu id dan oldingilari'),
    status: z.enum(['queued', 'running', 'paused', 'completed', 'failed', 'cancelled']).optional().describe('import_navbat filtri'),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    await superadminTekshir(m, aktor);
    const turi = a.turi ?? 'audit';

    if (turi === 'audit') {
      const r = await rpcOk(m, 't2_boshqaruv_audit_v1', {
        p_actor_id: aktor,
        p_qidiruv: a.qidir ?? null,
        p_kompaniya_id: a.kompaniya_id ?? null,
        p_oldin_id: a.oldin_id ?? null,
      }, aktor);
      const rows = Array.isArray(r.natija) ? r.natija : [];
      return { turi, kompaniya_id: a.kompaniya_id ?? null, jami: rows.length, qatorlar: rows.slice(0, a.limit ?? 100) };
    }

    const params: unknown[] = [];
    const shart: string[] = [];
    if (a.kompaniya_id != null) { params.push(a.kompaniya_id); shart.push(`j.kompaniya_id = $${params.length}`); }
    if (a.status) { params.push(a.status); shart.push(`j.status = $${params.length}`); }
    const where = shart.length ? `where ${shart.join(' and ')}` : '';
    const rows = (await m.query(
      `select j.id, j.kompaniya_id, k.nom as kompaniya, j.obyekt_id, o.nom as obyekt,
              j.status, j.total_rows, j.processed_rows, j.matched_rows, j.unmatched_rows,
              j.last_error, j.recovery_count, j.recovery_required, j.actor_id, j.started_at, j.updated_at, j.completed_at
         from public.t2_f2_import_job j
         left join public.t2_kompaniya k on k.id = j.kompaniya_id
         left join public.t2_obyekt o on o.id = j.obyekt_id
         ${where}
        order by j.id desc
        limit ${a.limit ?? 50}`,
      params)).rows;
    return { turi, soni: rows.length, ishlar: rows };
  }),
});

// ───────────────────────────── 3. kompaniya_boshqar ─────────────────────────────

export const kompaniyaBoshqar = tool({
  nom: 'kompaniya_boshqar',
  tavsif: 'Platforma superadmin boshqaruv amallari (`t2_platforma_superadmin`, standart `dry_run:true` + ROLLBACK): '
    + 'token_toldir | obuna_belgila | tolov_hal_qil | ariza_tasdiqla | ariza_rad_et | foydalanuvchi_holat | boshqaruv_azolik | tarif_saqla | token_narx_saqla | stir_qaror (kompaniya STIR tasdiq/rad: `kompaniya_id`, `stir_qaror`: tasdiqla|rad, rad uchun `sabab`).',
  kirish: {
    amal: z.enum([
      'token_toldir', 'obuna_belgila', 'tolov_hal_qil', 'ariza_tasdiqla', 'ariza_rad_et',
      'foydalanuvchi_holat', 'boshqaruv_azolik', 'tarif_saqla', 'token_narx_saqla', 'stir_qaror',
    ]),
    kompaniya_id: z.number().int().positive().optional(),
    foydalanuvchi_id: z.number().int().positive().optional(),
    stir_qaror: z.enum(['tasdiqla', 'rad']).optional().describe('stir_qaror amali uchun'),
    sorov_id: z.number().int().positive().optional().describe('tolov_hal_qil uchun t2_tolov_sorov.id'),
    royxat_id: z.number().int().positive().optional().describe('ariza_tasdiqla / ariza_rad_et uchun'),
    miqdor: z.number().optional().describe('token_toldir uchun'),
    tur_harakat: z.enum(['toldirish', 'bonus', 'tuzatish']).optional().describe('token_toldir turi'),
    tarif_kod: z.string().regex(/^[a-z_]{2,30}$/).optional().describe('obuna_belgila / tarif_saqla kodi'),
    oylar: z.number().int().min(1).max(60).optional().describe('obuna_belgila uchun oylar soni (standart 1)'),
    qaror: z.enum(['tasdiqlandi', 'rad']).optional().describe('tolov_hal_qil qarori'),
    holat: z.enum(['faol', 'bekor']).optional().describe('foydalanuvchi_holat uchun'),
    rol: z.enum(['boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi']).nullable().optional().describe('boshqaruv_azolik: null bo\'lsa a\'zolik o\'chiriladi'),
    sabab: z.string().max(500).optional(),
    izoh: z.string().max(500).optional(),
    // tarif_saqla / token_narx_saqla
    nom: z.string().max(120).optional(),
    oylik_token: z.number().min(0).optional(),
    narx_som: z.number().min(0).optional(),
    token_amal: z.string().max(60).optional(),
    narx: z.number().min(0).optional(),
    birlik: z.number().int().min(1).optional(),
    minimum: z.number().min(0).optional(),
    faol: z.boolean().optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'kompaniya_boshqar', args: a, dryRun: dry, izoh: a.amal }, async (m) => {
      await superadminTekshir(m, aktor);
      switch (a.amal) {
        case 'token_toldir': {
          if (!a.kompaniya_id || a.miqdor == null) throw new Error('token_toldir: `kompaniya_id` va `miqdor` majburiy.');
          const res = await rpcOk(m, 't2_token_toldir_v1', {
            p_actor_id: aktor,
            p_kompaniya_id: a.kompaniya_id,
            p_miqdor: a.miqdor,
            p_tur: a.tur_harakat ?? 'toldirish',
            p_izoh: a.izoh ?? a.sabab ?? 'MCP superadmin to\'ldirish',
            p_operation_id: op,
          }, aktor);
          return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
        }
        case 'obuna_belgila': {
          if (!a.kompaniya_id || !a.tarif_kod) throw new Error('obuna_belgila: `kompaniya_id` va `tarif_kod` majburiy.');
          const res = await rpcOk(m, 't2_obuna_belgila_v1', {
            p_actor_id: aktor,
            p_kompaniya_id: a.kompaniya_id,
            p_tarif_kod: a.tarif_kod,
            p_oylar: a.oylar ?? 1,
            p_operation_id: op,
          }, aktor);
          return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
        }
        case 'tolov_hal_qil': {
          if (!a.sorov_id || !a.qaror) throw new Error('tolov_hal_qil: `sorov_id` va `qaror` majburiy.');
          const res = await rpcOk(m, 't2_tolov_hal_qil_v1', {
            p_actor_id: aktor,
            p_sorov_id: a.sorov_id,
            p_qaror: a.qaror,
            p_sabab: a.sabab ?? a.izoh ?? null,
          }, aktor);
          return { amal: a.amal, sorov_id: a.sorov_id, natija: res };
        }
        case 'ariza_tasdiqla': {
          if (!a.royxat_id) throw new Error('ariza_tasdiqla: `royxat_id` majburiy.');
          const res = await rpcOk(m, 't2_kompaniya_royxat_tasdiqla_v1', {
            p_actor_id: aktor,
            p_royxat_id: a.royxat_id,
            p_operation_id: op,
          }, aktor);
          return { amal: a.amal, royxat_id: a.royxat_id, natija: res };
        }
        case 'ariza_rad_et': {
          if (!a.royxat_id || !a.sabab?.trim()) throw new Error('ariza_rad_et: `royxat_id` va `sabab` majburiy.');
          const res = await rpcOk(m, 't2_kompaniya_royxat_rad_et_v1', {
            p_actor_id: aktor,
            p_royxat_id: a.royxat_id,
            p_sabab: a.sabab.trim(),
            p_operation_id: op,
          }, aktor);
          return { amal: a.amal, royxat_id: a.royxat_id, natija: res };
        }
        case 'foydalanuvchi_holat': {
          if (!a.foydalanuvchi_id || !a.holat || !a.sabab?.trim()) throw new Error('foydalanuvchi_holat: `foydalanuvchi_id`, `holat`, `sabab` majburiy.');
          const res = await rpcOk(m, 't2_boshqaruv_foydalanuvchi_holat_v1', {
            p_actor_id: aktor,
            p_foydalanuvchi_id: a.foydalanuvchi_id,
            p_holat: a.holat,
            p_sabab: a.sabab.trim(),
          }, aktor);
          return { amal: a.amal, foydalanuvchi_id: a.foydalanuvchi_id, natija: res };
        }
        case 'boshqaruv_azolik': {
          if (!a.foydalanuvchi_id || !a.kompaniya_id || !a.sabab?.trim()) throw new Error('boshqaruv_azolik: `foydalanuvchi_id`, `kompaniya_id`, `sabab` majburiy.');
          const res = await rpcOk(m, 't2_boshqaruv_azolik_v1', {
            p_actor_id: aktor,
            p_foydalanuvchi_id: a.foydalanuvchi_id,
            p_kompaniya_id: a.kompaniya_id,
            p_rol: a.rol ?? null,
            p_sabab: a.sabab.trim(),
          }, aktor);
          return { amal: a.amal, foydalanuvchi_id: a.foydalanuvchi_id, kompaniya_id: a.kompaniya_id, natija: res };
        }
        case 'tarif_saqla': {
          if (!a.tarif_kod || !a.nom || a.oylik_token == null || a.narx_som == null) throw new Error('tarif_saqla: `tarif_kod`, `nom`, `oylik_token`, `narx_som` majburiy.');
          const res = await rpcOk(m, 't2_boshqaruv_tarif_saqla_v1', {
            p_actor_id: aktor,
            p_kod: a.tarif_kod,
            p_nom: a.nom,
            p_oylik_token: a.oylik_token,
            p_narx_som: a.narx_som,
            p_faol: a.faol ?? true,
          }, aktor);
          return { amal: a.amal, tarif_kod: a.tarif_kod, natija: res };
        }
        case 'stir_qaror': {
          if (!a.kompaniya_id || !a.stir_qaror) throw new Error('stir_qaror: `kompaniya_id` va `stir_qaror` (tasdiqla | rad) majburiy.');
          if (a.stir_qaror === 'rad' && (a.sabab?.trim().length ?? 0) < 3) throw new Error('stir_qaror: rad etish uchun `sabab` (≥3 belgi) majburiy.');
          const res = await rpcOk(m, 't2_kompaniya_stir_qaror_v1', {
            p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_qaror: a.stir_qaror, p_sabab: a.sabab?.trim() ?? null, p_operation_id: op,
          }, aktor);
          return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
        }
        case 'token_narx_saqla': {
          if (!a.token_amal || a.narx == null || a.birlik == null || a.minimum == null) throw new Error('token_narx_saqla: `token_amal`, `narx`, `birlik`, `minimum` majburiy.');
          const res = await rpcOk(m, 't2_boshqaruv_narx_saqla_v1', {
            p_actor_id: aktor,
            p_amal: a.token_amal,
            p_narx: a.narx,
            p_birlik: a.birlik,
            p_minimum: a.minimum,
            p_faol: a.faol ?? true,
          }, aktor);
          return { amal: a.amal, token_amal: a.token_amal, natija: res };
        }
      }
    });
  },
});

// ───────────────────────────── 4. ai_nazorat ─────────────────────────────

export const aiNazorat = tool({
  nom: 'ai_nazorat',
  tavsif: 'AI tizimi va o\'rganish nazorati (`t2_agent_taklif_qaror_v1`, `t2_osuvchi_yoz_v1`, standart `dry_run:true`): '
    + '`amal:"taklif_qaror"` — agent taklifini tasdiqlash/rad etish (`taklif_id`, `qaror`); '
    + '`amal:"osuvchi"` — o\'rganish halqasi/taklif/sozlama buyrug\'i (`osuvchi_amal`, `yuk`). Takliflar ro\'yxati uchun — `tizim_holat(bolim:"ai_takliflar")`.',
  kirish: {
    amal: z.enum(['taklif_qaror', 'osuvchi']),
    kompaniya_id: z.number().int().positive().optional(),
    taklif_id: z.number().int().positive().optional(),
    qaror: z.enum(['tasdiqlash', 'rad']).optional(),
    izoh: z.string().max(1000).optional(),
    avto_birlashtirish: z.boolean().optional(),
    osuvchi_amal: z.enum(['tajriba_yoz', 'tajriba_unut', 'sozlama_saqla', 'friksiya_yubor', 'taklif_yigish', 'taklif_qaror']).optional(),
    yuk: z.record(z.string(), z.any()).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'ai_nazorat', args: a, dryRun: dry, izoh: a.amal }, async (m) => {
      await superadminTekshir(m, aktor);
      if (a.amal === 'taklif_qaror') {
        if (!a.taklif_id || !a.qaror) throw new Error('taklif_qaror: `taklif_id` va `qaror` majburiy.');
        const res = await rpcOk(m, 't2_agent_taklif_qaror_v1', {
          p_actor_id: aktor,
          p_taklif_id: a.taklif_id,
          p_qaror: a.qaror,
          p_izoh: a.izoh ?? null,
          p_avto_birlashtirish: a.avto_birlashtirish === true,
        }, aktor);
        return { amal: a.amal, taklif_id: a.taklif_id, natija: res };
      }
      if (!a.osuvchi_amal) throw new Error('osuvchi: `osuvchi_amal` majburiy.');
      const res = await rpcOk(m, 't2_osuvchi_yoz_v1', {
        p_kompaniya_id: a.kompaniya_id ?? null,
        p_actor_id: aktor,
        p_operation_id: op,
        p_amal: a.osuvchi_amal,
        p_yuk: a.yuk ?? {},
      }, aktor);
      return { amal: a.amal, osuvchi_amal: a.osuvchi_amal, natija: res };
    });
  },
});

export const SUPERADMIN_OQISH_TOOLLAR = [tizimHolat, auditVaNavbat];
export const SUPERADMIN_YOZISH_TOOLLAR = [kompaniyaBoshqar, aiNazorat];
export const SUPERADMIN_TOOLLAR = [...SUPERADMIN_OQISH_TOOLLAR, ...SUPERADMIN_YOZISH_TOOLLAR];
