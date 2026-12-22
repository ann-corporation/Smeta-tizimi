/**
 * BILIM BAZASI va TIZIM DIAGNOSTIKASI toollari. Hammasi faqat Postgres (nomli RPC) orqali: tarmoq, fayl va shell YO'Q.
 * - `bilim_oqish` (faqat o'qish): aktorning kompaniyasidagi smetachi xotirasi (tizim/kompaniya/aktorning O'ZI), agent muhiti,
 *   aktorning o'z tajribasi, kompaniya material aliaslari va norma tajribasi (anonim agregat). Kompaniya majburiy.
 * - `bilim_yoz` (dry_run standart): xotira (`t2_smeta_xotira_v1` daraja foydalanuvchi|kompaniya) va tajriba (`t2_osuvchi_yoz_v1`).
 *   Daraja `tizim` (butun platforma xotirasi) bu yerda YO'Q. Sir/pul domenlarini server rad etadi; xotira matni uchun
 *   mijoz tomonida ham sir belgilari tekshiriladi.
 * - `tizim_tadqiqot` (superadmin, faqat o'qish): mavjud `tizim_holat` / `audit_va_navbat` qoplamagan diagnostika —
 *   o'rganish halqasi friksiya reytingi va takliflari, versiya xabardorligi qo'riqchisi, agent signallari bo'yicha rivojlanish guruhlari.
 *   «Avtonom» emas: hech narsa yozmaydi, tashqi manbaga bormaydi.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { savepoint, type Mijoz } from '../db';
import { tool } from '../tool';
import { azoTekshir, dryRunT, opS, quruq, rpcOk, ruxsatTekshir, superadminTekshir } from './ish-oqimi';

const kompaniyaS = z.number().int().positive().describe('t2_kompaniya.id (aktor shu kompaniya a\'zosi bo\'lishi shart)');

async function doiraTekshir(m: Mijoz, kid: number, aktor: number, doira: readonly number[] | null, ruxsat: string): Promise<void> {
  if (doira && !doira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
  await azoTekshir(m, kid, aktor);
  await ruxsatTekshir(m, kid, aktor, [ruxsat]);
}

// ───────────────────────────── 1. bilim_oqish ─────────────────────────────

export const bilimOqish = tool({
  nom: 'bilim_oqish',
  tavsif: 'Bilim bazasidan o\'qish (faqat o\'qish, kompaniya majburiy): `turi:"xotira"` — smetachi xotirasi (tizim + kompaniya + aktorning o\'zi; boshqa foydalanuvchilarning shaxsiy xotirasi KO\'RINMAYDI) | '
    + '`"agent_muhit"` — agent qoidalari + kompaniya xotirasi (`profil?`) | `"tajriba"` — aktorning o\'z tajribasi (`tajriba_bolim`: mening | sozlama) | '
    + '`"alias"` — kompaniya material aliaslari | `"norma"` — ish shifrlari (`kodlar`) bo\'yicha tizim tajribasi (anonim: faqat soni va koeffitsientlar).',
  kirish: {
    turi: z.enum(['xotira', 'agent_muhit', 'tajriba', 'alias', 'norma']).optional().describe('standart: xotira'),
    kompaniya_id: kompaniyaS,
    profil: z.string().regex(/^[a-z0-9_]{2,40}$/).optional().describe('agent_muhit uchun profil kodi (masalan company_access)'),
    tajriba_bolim: z.enum(['mening', 'sozlama']).optional().describe('tajriba uchun (standart: mening)'),
    qidir: z.string().max(120).optional().describe('alias nomi bo\'yicha qidiruv'),
    kodlar: z.array(z.string().max(100)).min(1).max(60).optional().describe('norma uchun ish shifrlari'),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    const turi = a.turi ?? 'xotira';
    const limit = a.limit ?? 50;
    await doiraTekshir(m, a.kompaniya_id, aktor, mu.kompaniyaDoira, 'company.read');

    if (turi === 'xotira') {
      const r = await rpcOk(m, 't2_smeta_xotira_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id }, aktor);
      return { turi, kompaniya_id: a.kompaniya_id, tizim: r.tizim ?? [], kompaniya: r.kompaniya ?? [], foydalanuvchi: r.foydalanuvchi ?? [] };
    }
    if (turi === 'agent_muhit') {
      const r = await rpcOk(m, 't2_agent_muhit_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_profil: a.profil ?? null }, aktor);
      return { turi, kompaniya_id: a.kompaniya_id, qoidalar: r.qoidalar ?? [], xotira: r.xotira ?? [], manbalar: r.manbalar ?? [] };
    }
    if (turi === 'tajriba') {
      const r = await rpcOk(m, 't2_osuvchi_ol_v1', { p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_bolim: a.tajriba_bolim ?? 'mening', p_filtr: {} }, aktor);
      return { turi, kompaniya_id: a.kompaniya_id, natija: r };
    }
    if (turi === 'alias') {
      const p: unknown[] = [a.kompaniya_id];
      let qidir = '';
      if (a.qidir) { p.push(`%${a.qidir.replace(/[\\%_]/g, (c) => '\\' + c)}%`); qidir = ` and (alias_nom ilike $2 or kanonik_nom_key ilike $2)`; }
      const rows = (await m.query(
        `select id, alias_nom, kanonik_nom_key, kanonik_birlik_key, versiya, yaratildi
           from public.t2_material_alias where kompaniya_id = $1 and holat = 'faol'${qidir} order by id desc limit ${limit}`, p)).rows;
      return { turi, kompaniya_id: a.kompaniya_id, soni: rows.length, aliaslar: rows };
    }
    if (!a.kodlar?.length) throw new Error('norma: `kodlar` majburiy.');
    const r = await rpcOk(m, 't2_norma_tajriba_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_kodlar: a.kodlar }, aktor);
    return { turi, kompaniya_id: a.kompaniya_id, natija: r };
  }),
});

// ───────────────────────────── 2. bilim_yoz ─────────────────────────────

/** Xotira matniga sir tushmasin (server xotira uchun sir tekshiruvi qilmaydi; tajriba uchun `_t2_tajriba_toza` bor). */
const SIR = /(postgres(ql)?:\/\/|bearer\s+[a-z0-9._-]{12,}|eyJ[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}|\bsk-[a-z0-9]{16,}|(parol|password|passwd|token|secret|api[_-]?key|kalit)\s*[:=]\s*\S{6,})/i;

export const bilimYoz = tool({
  nom: 'bilim_yoz',
  tavsif: 'Bilim bazasiga yozish (`dry_run:true` standart + ROLLBACK; haqiqiy yozish — `dry_run:false`, masofada `tasdiq:true`): '
    + '`amal:"xotira"` — smetachi xotirasi (`daraja`: foydalanuvchi | kompaniya; `kalit` `smeta.` bilan boshlanadi; mazmun `-` — yozuvni o\'chirish) | '
    + '`amal:"tajriba"` — aktorning o\'z tajribasi (`domen`, `kalit`, `qiymat`, `natija`). Sir va pul/narx domenlari rad etiladi. Platforma (tizim) darajasi bu yerda yo\'q.',
  kirish: {
    amal: z.enum(['xotira', 'tajriba']),
    kompaniya_id: kompaniyaS,
    daraja: z.enum(['foydalanuvchi', 'kompaniya']).optional().describe('xotira uchun (standart: foydalanuvchi)'),
    kalit: z.string().max(160).optional(),
    mazmun: z.string().max(1500).optional().describe('xotira matni; `-` — o\'chirish'),
    domen: z.string().regex(/^[a-z0-9_]{2,30}$/).optional().describe('tajriba domeni (lugat | ustun | birlik ...)'),
    qiymat: z.string().max(600).optional(),
    natija: z.enum(['tasdiq', 'rad', 'tuzatish']).optional().describe('tajriba natijasi (standart: tasdiq)'),
    taklif_qiymat: z.string().max(600).optional().describe('tuzatishda: avvalgi (rad etilgan) qiymat'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    if (a.amal === 'xotira') {
      if (!a.kalit || !a.mazmun) throw new Error('xotira: `kalit` va `mazmun` majburiy.');
      if (a.mazmun !== '-' && SIR.test(a.mazmun)) throw new Error('XOTIRA_MAXFIY: matnda parol/token/kalit/ulanish satri o\'xshash qiymat bor — xotiraga sir yozilmaydi.');
    } else if (!a.domen || !a.kalit || !a.qiymat) throw new Error('tajriba: `domen`, `kalit`, `qiymat` majburiy.');

    return mu.yozish({ tool: 'bilim_yoz', args: { ...a, mazmun: a.mazmun === '-' ? '-' : a.mazmun ? `(${a.mazmun.length} belgi)` : undefined }, dryRun: dry, izoh: a.amal }, async (m) => {
      await doiraTekshir(m, a.kompaniya_id, aktor, mu.kompaniyaDoira, 'company.read');
      if (a.amal === 'xotira') {
        const daraja = a.daraja ?? 'foydalanuvchi';
        if (daraja === 'kompaniya') await ruxsatTekshir(m, a.kompaniya_id, aktor, ['control.company.write']);
        const res = await rpcOk(m, 't2_smeta_xotira_yoz_v1', {
          p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id, p_daraja: daraja, p_kalit: a.kalit, p_mazmun: a.mazmun,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, daraja, kalit: a.kalit, natija: res };
      }
      const res = await rpcOk(m, 't2_osuvchi_yoz_v1', {
        p_kompaniya_id: a.kompaniya_id, p_actor_id: aktor, p_operation_id: op, p_amal: 'tajriba_yoz',
        p_yuk: { domen: a.domen, kalit: a.kalit, qiymat: a.qiymat, natija: a.natija ?? 'tasdiq', ...(a.taklif_qiymat ? { taklif_qiymat: a.taklif_qiymat } : {}) },
      }, aktor);
      return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
    });
  },
});

// ───────────────────────────── 3. tizim_tadqiqot ─────────────────────────────

export const tizimTadqiqot = tool({
  nom: 'tizim_tadqiqot',
  tavsif: 'Superadmin diagnostikasi (faqat o\'qish, hech narsa yozmaydi, tashqi manbaga bormaydi): `bolim` = friksiya (o\'rganish halqasi: eng ko\'p qiynalgan sahifa/amallar reytingi, anonim) | '
    + 'osuvchi_taklif (o\'rganish takliflari) | versiya_audit (smeta versiyasini hisobga olmaydigan t2_qator o\'quvchilari — bo\'sh bo\'lishi shart) | '
    + 'rivojlanish (agent signallari bo\'yicha kross-kompaniya guruhlar, tozalangan; `kun`). AI telemetriya — `tizim_holat(ai_telemetriya)`, import navbati — `audit_va_navbat`.',
  kirish: {
    bolim: z.enum(['friksiya', 'osuvchi_taklif', 'versiya_audit', 'rivojlanish']),
    kun: z.number().int().min(1).max(180).optional().describe('rivojlanish uchun oyna kunlari (standart 30)'),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    await superadminTekshir(m, aktor);
    const limit = a.limit ?? 50;
    const kes = (x: unknown) => Array.isArray(x) ? { jami: x.length, qatorlar: x.slice(0, limit) } : x;
    if (a.bolim === 'friksiya' || a.bolim === 'osuvchi_taklif') {
      const r = await rpcOk(m, 't2_osuvchi_platforma_ol_v1', { p_actor_id: aktor, p_bolim: a.bolim === 'friksiya' ? 'friksiya' : 'taklif', p_filtr: {} }, aktor);
      return { bolim: a.bolim, royxat: kes(r.royxat) };
    }
    if (a.bolim === 'versiya_audit') {
      const sp = await savepoint(m, 'sp_versiya_audit', async () => (await m.query('select * from public.t2_versiya_xabardorlik_audit_v1()')).rows);
      if (!sp.ok) throw new Error('versiya_audit: qo\'riqchi funksiyasi o\'qilmadi (migratsiya qo\'llanmagan bo\'lishi mumkin).');
      return { bolim: a.bolim, buzilishlar_soni: sp.natija.length, buzilishlar: sp.natija.slice(0, limit), izoh: 'Bo\'sh bo\'lishi shart (AGENTS §2c).' };
    }
    const r = await rpcOk(m, 't2_agent_rivojlanish_yigish_v1', { p_actor_id: aktor, p_kun: a.kun ?? 30 }, aktor);
    return { bolim: a.bolim, kun: a.kun ?? 30, guruhlar: kes(r.natija) };
  }),
});

export const BILIM_OQISH_TOOLLAR = [bilimOqish];
export const BILIM_YOZISH_TOOLLAR = [bilimYoz];
export const BILIM_SUPERADMIN_OQISH_TOOLLAR = [tizimTadqiqot];
export const BILIM_TOOLLAR = [...BILIM_OQISH_TOOLLAR, ...BILIM_YOZISH_TOOLLAR, ...BILIM_SUPERADMIN_OQISH_TOOLLAR];
