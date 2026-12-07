/**
 * SMETA KENGAYTMALARI — qo'shilgan/zamena ish tahriri, resurs o'rniga ish zamenasi, bo'lim yaratish va smeta o'zgarish/versiya nazorati.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { savepoint } from '../db';
import { farqQur, obyektBormi, smetaSummaServer } from '../malumot';
import { tool, obyektIdS } from '../tool';
import { azoTekshir, dryRunT, KAT, opS, qisqa, quruq, rpcOk, sanaS } from './ish-oqimi';

const FORBIDDEN_BOLIM = /смет[аы]?\s*дан\s*таш[қк]ари|smetadan\s*tashqari|вне\s*смет/i;

const ishSchema = z.object({
  nom: z.string().min(1).max(1000),
  birlik: z.string().min(1).max(50),
  hajm: z.number().positive(),
  kod: z.string().max(100).optional(),
});

const resursSchema = z.object({
  nom: z.string().min(1).max(1000),
  birlik: z.string().min(1).max(50),
  kat: z.enum(KAT).optional(),
  norma: z.number().positive().optional(),
  hajm: z.number().positive().optional(),
  narx: z.number().min(0).optional(),
  narx_manba: z.string().max(40).optional(),
  kod: z.string().max(100).optional(),
});

// ───────────────────────────── 1. ish_tahrir ─────────────────────────────

export const ishTahrir = tool({
  nom: 'ish_tahrir',
  tavsif: 'Qo\'shilgan (qoshimcha/zamena) ish yoki resurs zamena qatorini tahrirlash (`t2_ish_abc_tahrir_v2`): '
    + 'eski qator hali Fakt/F-2 da ishlatilmagan bo\'lsa qayta yoziladi. Asl smeta qatorlariga TEGMAYDI. Smeta summasi oldin/keyin bilan.',
  kirish: {
    obyekt_id: obyektIdS,
    qator_id: z.number().int().positive(),
    kutilgan_versiya: z.number().int().min(0).optional().describe('Bo\'sh qolsa qatorning joriy versiyasi olinadi'),
    ish: ishSchema.optional().describe('Ish tahriri (nom, birlik, hajm, kod?)'),
    resurslar: z.array(resursSchema).max(60).optional(),
    fakt_hajm: z.number().min(0).optional(),
    sana: sanaS.optional(),
    sabab: z.string().min(3).max(1000),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    for (const [i, r] of (a.resurslar ?? []).entries()) if (r.norma == null && r.hajm == null) throw new Error(`resurs ${i + 1}: norma yoki hajm kerak`);
    return mu.yozish({ tool: 'ish_tahrir', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `tahrir #${a.qator_id}: ${qisqa(a.sabab, 80)}` }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const kid = Number(ob.kompaniya_id);
      await azoTekshir(m, kid, aktor);
      const q = (await m.query<{ id: number; versiya: number; tur: string; nom: string | null }>(
        "select id, versiya, tur, nom from public.t2_qator where id = $1 and obyekt_id = $2 and coalesce(versiya_holat, 'faol') = 'faol'",
        [a.qator_id, a.obyekt_id])).rows[0];
      if (!q) throw new Error(`Qator #${a.qator_id} obyekt #${a.obyekt_id} faol smetasida topilmadi.`);
      const oldin = await smetaSummaServer(m, a.obyekt_id);
      const res = await rpcOk(m, 't2_ish_abc_tahrir_v2', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_obyekt_id: a.obyekt_id,
        p_qator_id: a.qator_id,
        p_kutilgan_versiya: a.kutilgan_versiya ?? Number(q.versiya),
        p_ish: a.ish ?? null,
        p_resurslar: a.resurslar ?? null,
        p_fakt_hajm: a.fakt_hajm ?? null,
        p_sana: a.sana ?? null,
        p_sabab: a.sabab,
        p_operation_id: a.operation_id ?? randomUUID(),
      }, aktor);
      const keyin = await smetaSummaServer(m, a.obyekt_id);
      return { obyekt_id: a.obyekt_id, eski_qator_id: a.qator_id, natija: res, smeta_summa: farqQur(oldin, keyin) };
    });
  },
});

// ───────────────────────────── 2. resurs_ish_zamena ─────────────────────────────

export const resursIshZamena = tool({
  nom: 'resurs_ish_zamena',
  tavsif: 'Resurs (rs/mat/ob) o\'rniga 1–10 ta ISH (bl) qo\'yish (`t2_resurs_ish_zamena_v1`): masalan tayyor material o\'rniga joyida yasash ishlari. '
    + '`eski_qator_id` berilsa oldingi resurs→ish zamenasi tahrirlanadi. Asl smeta o\'zgarmaydi; smeta summasi oldin/keyin bilan.',
  kirish: {
    obyekt_id: obyektIdS,
    resurs_qator_id: z.number().int().positive(),
    ishlar: z.array(z.object({ ish: ishSchema, resurslar: z.array(resursSchema).max(60).optional() })).min(1).max(10),
    sabab: z.string().min(3).max(1000),
    eski_qator_id: z.number().int().positive().optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    for (const [ii, w] of a.ishlar.entries()) {
      for (const [ri, r] of (w.resurslar ?? []).entries()) if (r.norma == null && r.hajm == null) throw new Error(`ish[${ii + 1}].resurs[${ri + 1}]: norma yoki hajm kerak`);
    }
    return mu.yozish({ tool: 'resurs_ish_zamena', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `resurs #${a.resurs_qator_id} -> ${a.ishlar.length} ish` }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const kid = Number(ob.kompaniya_id);
      await azoTekshir(m, kid, aktor);
      let kutilgan = a.kutilgan_versiya ?? null;
      if (a.eski_qator_id != null && kutilgan == null) {
        const e = (await m.query<{ versiya: number }>('select versiya from public.t2_qator where id = $1 and obyekt_id = $2', [a.eski_qator_id, a.obyekt_id])).rows[0];
        if (!e) throw new Error(`Eski qator #${a.eski_qator_id} topilmadi.`);
        kutilgan = Number(e.versiya);
      }
      const oldin = await smetaSummaServer(m, a.obyekt_id);
      const res = await rpcOk(m, 't2_resurs_ish_zamena_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_obyekt_id: a.obyekt_id,
        p_resurs_qator_id: a.resurs_qator_id,
        p_ishlar: a.ishlar,
        p_sabab: a.sabab,
        p_operation_id: a.operation_id ?? randomUUID(),
        p_eski_qator_id: a.eski_qator_id ?? null,
        p_kutilgan_versiya: kutilgan,
      }, aktor);
      const keyin = await smetaSummaServer(m, a.obyekt_id);
      return { obyekt_id: a.obyekt_id, resurs_qator_id: a.resurs_qator_id, natija: res, smeta_summa: farqQur(oldin, keyin) };
    });
  },
});

// ───────────────────────────── 3. bolim_yarat ─────────────────────────────

export const bolimYarat = tool({
  nom: 'bolim_yarat',
  tavsif: 'Smetada yangi bo\'lim (rz) yaratish (`t2_smeta_bolim_yarat_v1`): ildizda (`ota_qator_id` yo\'q) yoki boshqa bo\'lim ichida, ixtiyoriy `keyin_qator_id` tartibi bilan. '
    + 'Qoida: «СМЕТАДАН ТАШҚАРИ» bo\'limi yaratilmaydi — qo\'shimcha ishlar tegishli bo\'lim ostida bo\'ladi.',
  kirish: {
    obyekt_id: obyektIdS,
    nom: z.string().min(1).max(300),
    ota_qator_id: z.number().int().positive().optional().describe('Ota bo\'lim (rz) ID; bo\'sh = ildiz'),
    keyin_qator_id: z.number().int().positive().optional().describe('Shu bo\'limdan keyin joylash'),
    sabab: z.string().min(3).max(500).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    if (FORBIDDEN_BOLIM.test(a.nom)) {
      throw new Error('EGASI_QOIDASI: «СМЕТАДАН ТАШҚАРИ» bo\'limi ochilmaydi — aniq konstruksiya/ish bo\'limi nomi bilan oching.');
    }
    return mu.yozish({ tool: 'bolim_yarat', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `bo'lim: ${qisqa(a.nom, 80)}` }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const kid = Number(ob.kompaniya_id);
      await azoTekshir(m, kid, aktor);
      const res = await rpcOk(m, 't2_smeta_bolim_yarat_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_obyekt_id: a.obyekt_id,
        p_nom: a.nom,
        p_ota_qator_id: a.ota_qator_id ?? null,
        p_keyin_qator_id: a.keyin_qator_id ?? null,
        p_sabab: a.sabab ?? 'MCP orqali bo\'lim yaratildi',
        p_operation_id: a.operation_id ?? randomUUID(),
      }, aktor);
      return { obyekt_id: a.obyekt_id, nom: a.nom, natija: res };
    });
  },
});

// ───────────────────────────── 4. smeta_versiyalar ─────────────────────────────

export const smetaVersiyalar = tool({
  nom: 'smeta_versiyalar',
  tavsif: 'Obyektning smeta o\'zgarishlari (t2_smeta_ozgarish_qatlam_v1 + t2_smeta_ozgarish_royxat_v1), kanonik revision tarixi (t2_smeta_revision) va tashqi solishtirma versiyalar (t2_smeta_versiya) — faqat o\'qish.',
  kirish: {
    obyekt_id: obyektIdS,
    limit: z.number().int().positive().max(500).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    const ob = await obyektBormi(m, a.obyekt_id);
    if (ob.kompaniya_id != null) await azoTekshir(m, Number(ob.kompaniya_id), aktor);
    const limit = a.limit ?? 100;
    const qatlam = await m.query<{ r: unknown }>('select public.t2_smeta_ozgarish_qatlam_v1($1, $2) as r', [a.obyekt_id, aktor]);
    const royxat = await m.query<{ r: unknown }>('select public.t2_smeta_ozgarish_royxat_v1($1, $2, $3) as r', [a.obyekt_id, aktor, limit]);
    // Ixtiyoriy jadvallar SAVEPOINT ichida — xato tranzaksiyani abort qilmasin (`.catch` bunga yetmaydi).
    const ver = await savepoint(m, 'smeta_versiya', () => m.query<Record<string, unknown>>('select id, nom, tur, manba_sana, bazaviy_revision_id, holat, pozitsiya_soni, izoh, yaratildi from public.t2_smeta_versiya where obyekt_id = $1 order by id desc limit 50', [a.obyekt_id]));
    const rev = await savepoint(m, 'smeta_revision', () => m.query<Record<string, unknown>>('select id, seq, tur, izoh, yaratildi from public.t2_smeta_revision where obyekt_id = $1 order by seq desc limit 30', [a.obyekt_id]));
    const versiyalar = { rows: ver.ok ? ver.natija.rows : [] };
    const revlar = { rows: rev.ok ? rev.natija.rows : [] };
    return {
      obyekt_id: a.obyekt_id,
      obyekt_nom: ob.nom,
      ozgarish_qatlam: qatlam.rows[0]?.r ?? null,
      ozgarishlar: royxat.rows[0]?.r ?? null,
      tashqi_versiyalar: versiyalar.rows,
      revisionlar: revlar.rows,
    };
  }),
});

// ───────────────────────────── 5. smeta_ozgarish ─────────────────────────────

export const smetaOzgarish = tool({
  nom: 'smeta_ozgarish',
  tavsif: 'Smeta o\'zgarishini tasdiqlash (`t2_smeta_ozgarish_tasdiqlash_v2`) yoki qaytarish (`t2_smeta_ozgarish_qaytar_v1`): '
    + '`ozgarish_id` — smeta_versiyalar dan. Tasdiqlanganda smeta summasi oldin/keyin ko\'rsatiladi.',
  kirish: {
    ozgarish_id: z.number().int().positive(),
    amal: z.enum(['tasdiq', 'qaytar']),
    kutilgan_versiya: z.number().int().min(0).optional().describe('tasdiq uchun (bo\'sh = joriy versiya)'),
    sabab: z.string().min(3).max(1000).optional().describe('qaytarish uchun majburiy'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    if (a.amal === 'qaytar' && (!a.sabab || a.sabab.trim().length < 3)) throw new Error('amal="qaytar" uchun `sabab` (≥3 belgi) majburiy.');
    const ozgOl = async (m: Parameters<Parameters<typeof mu.yozish>[1]>[0]) => {
      const r = (await m.query<{ id: number; obyekt_id: number; kompaniya_id: number; versiya: number; holat: string; tur: string | null }>(
        'select id, obyekt_id, kompaniya_id, versiya, holat, tur from public.t2_smeta_ozgarish where id = $1', [a.ozgarish_id])).rows[0];
      if (!r) throw new Error(`Smeta o'zgarishi #${a.ozgarish_id} topilmadi.`);
      return r;
    };
    return mu.yozish({ tool: 'smeta_ozgarish', args: a, dryRun: dry, obyektId: async (m) => Number((await ozgOl(m)).obyekt_id), izoh: `ozgarish #${a.ozgarish_id} (${a.amal})` }, async (m) => {
      const r = await ozgOl(m);
      const kid = Number(r.kompaniya_id);
      const obId = Number(r.obyekt_id);
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);
      const oldin = await smetaSummaServer(m, obId);
      const opId = a.operation_id ?? randomUUID();
      const natija = a.amal === 'tasdiq'
        ? await rpcOk(m, 't2_smeta_ozgarish_tasdiqlash_v2', {
            p_ozgarish_id: Number(r.id),
            p_actor_id: aktor,
            p_kutilgan_versiya: a.kutilgan_versiya ?? Number(r.versiya),
            p_operation_id: opId,
          }, aktor)
        : await rpcOk(m, 't2_smeta_ozgarish_qaytar_v1', {
            p_ozgarish_id: Number(r.id),
            p_actor_id: aktor,
            p_sabab: a.sabab!,
            p_operation_id: opId,
          }, aktor);
      const keyin = await smetaSummaServer(m, obId);
      return { ozgarish_id: Number(r.id), obyekt_id: obId, amal: a.amal, eski_holat: r.holat, natija, smeta_summa: farqQur(oldin, keyin) };
    });
  },
});

export const ISH_KENGAYTMA_TOOLLAR = [ishTahrir, resursIshZamena, bolimYarat, smetaVersiyalar, smetaOzgarish];
