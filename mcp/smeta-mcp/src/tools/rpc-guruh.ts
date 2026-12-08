/**
 * RPC GURUH TOOLLARI — saytdagi (frontend/functions/api/sb-yoz.ts) NOMLI amallarni MCP ga ochish uchun yagona mexanizm.
 * Har guruh — aniq RO'YXAT (amal → RPC nomi); ro'yxatda yo'q RPC chaqirilmaydi (xom `rpc` tooli masofada yopiq). Biznes mantiq YO'Q:
 * hamma tekshiruv (a'zolik, capability, versiya, idempotentlik) RPC ning o'zida. Bu yerda: aktor/operation_id avtomatik, tenant tekshiruvi,
 * dry_run (ROLLBACK), snapshot (obyekt_id bo'lsa), bazadagi audit (mu.yozish orqali), imzo ko'rsatish (`imzo:true` — argument nomlari/turlari).
 * Yozuvchi guruhlar: dry_run standart true. O'qish guruhlari: READ ONLY tranzaksiya.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool, type ToolTarif } from '../tool';
import { azoTekshir, dryRunT, opS, quruq, rpcOk } from './ish-oqimi';
import { funksiyaOl, obyektniAniqla } from './yozish';

export type GuruhTarifi = {
  nom: string;
  tavsif: string;
  /** amal nomi → RPC nomi (public). */
  amallar: Readonly<Record<string, string>>;
};

/** Foydalanuvchi bera olmaydigan (aktor soxtalashtirish) argumentlar: server o'zi qo'yadi. */
const TAQIQ_ARG = ['p_actor_id', 'p_kim', 'p_actor_label', 'p_actor'];

function argTekshir(args: Record<string, unknown>): void {
  for (const k of TAQIQ_ARG) if (k in args) throw new Error(`\`args.${k}\` berilmaydi — aktor sessiyadan olinadi (aktor_tanla / OAuth).`);
}

/** args ni tayyorlaydi: p_kompaniya_id / p_operation_id ni (funksiyada bor bo'lsa) to'ldiradi; boshqa kompaniya id si rad. */
async function argTayyor(m: Mijoz, rpcNom: string, kompaniyaId: number, args: Record<string, unknown>, op: string): Promise<Record<string, unknown>> {
  argTekshir(args);
  const { variantlar } = await funksiyaOl(m, rpcNom);
  const bor = (n: string) => variantlar.some((v) => v.argNomlar.includes(n));
  const out = { ...args };
  for (const n of ['p_kompaniya_id', 'p_kompaniya']) {
    if (!bor(n)) continue;
    if (n in out && Number(out[n]) !== kompaniyaId) throw new Error(`\`args.${n}\` (${String(out[n])}) kompaniya_id (${kompaniyaId}) ga teng emas — boshqa kompaniyaga yozish rad etildi.`);
    out[n] = kompaniyaId;
  }
  if (bor('p_operation_id') && !('p_operation_id' in out)) out.p_operation_id = op;
  return out;
}

async function obyektDoira(m: Mijoz, kompaniyaId: number, args: Record<string, unknown>, obyektId: number | undefined): Promise<void> {
  const idlar = new Set<number>();
  for (const v of [obyektId, args.p_obyekt_id]) { const n = Number(v); if (Number.isSafeInteger(n) && n > 0) idlar.add(n); }
  for (const id of idlar) {
    const ob = await obyektBormi(m, id);
    if (Number(ob.kompaniya_id) !== kompaniyaId) throw new Error(`Obyekt #${id} bu kompaniyaga tegishli emas.`);
  }
}

const imzoMatni = async (m: Mijoz, rpcNom: string) => {
  const { variantlar } = await funksiyaOl(m, rpcNom);
  return variantlar.map((v) => ({ rpc: rpcNom, argumentlar: v.argNomlar.map((n, i) => `${n} ${v.argTurlar[i]}${i >= v.argNomlar.length - v.defaultSoni ? ' (ixtiyoriy)' : ''}`) }));
};

const umumiyKirish = (amallar: readonly string[]) => ({
  amal: z.enum(amallar as [string, ...string[]]),
  kompaniya_id: z.number().int().positive().describe('t2_kompaniya.id (p_kompaniya_id avtomatik qo\'yiladi)'),
  args: z.record(z.string(), z.any()).optional().describe('RPC argumentlari p_* nomlari bilan (p_actor_id/p_kompaniya_id/p_operation_id avtomatik). Nomlarni `imzo:true` bilan ko\'ring.'),
  imzo: z.boolean().optional().describe('true — RPC ni chaqirmaydi, faqat argument nomlari va turlarini qaytaradi'),
});

function tavsifQur(g: GuruhTarifi, yozadi: boolean): string {
  const royxat = Object.entries(g.amallar).map(([a, r]) => `${a} → ${r}`).join('; ');
  return `${g.tavsif} Amallar: ${royxat}. ${yozadi ? '`dry_run:true` standart (preview + ROLLBACK); obyekt_id berilsa avval snapshot; audit bazaga yoziladi.' : 'Faqat o\'qish.'} Argument nomlari uchun \`imzo:true\`.`;
}

/** Yozuvchi guruh tooli. */
export function yozuvchiGuruh(g: GuruhTarifi): ToolTarif {
  const nomlar = Object.keys(g.amallar);
  return tool({
    nom: g.nom,
    tavsif: tavsifQur(g, true),
    kirish: { ...umumiyKirish(nomlar), obyekt_id: obyektIdS.optional().describe('ixtiyoriy: snapshot va tenant tekshiruvi uchun obyekt'), operation_id: opS, dry_run: dryRunT },
    yozadi: true,
    bajar: async (a, mu) => {
      const aktor = mu.aktorKerak();
      const rpcNom = g.amallar[a.amal as string];
      if (!rpcNom) throw new Error(`Noma'lum amal: ${String(a.amal)} (mumkin: ${nomlar.join(', ')}).`);
      const dry = quruq(a.dry_run);
      const op = (a.operation_id as string | undefined) ?? randomUUID();
      const args = (a.args ?? {}) as Record<string, unknown>;
      const kompId = a.kompaniya_id as number;
      const obyektId = a.obyekt_id as number | undefined;
      return mu.yozish({ tool: g.nom, args: a, dryRun: dry || a.imzo === true, obyektId: async (m) => obyektId ?? obyektniAniqla(m, args), izoh: `${a.amal} → ${rpcNom}` }, async (m) => {
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kompId)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        if (a.imzo === true) return { amal: a.amal, imzo: await imzoMatni(m, rpcNom) };
        await azoTekshir(m, kompId, aktor);
        await obyektDoira(m, kompId, args, obyektId);
        const tayyor = await argTayyor(m, rpcNom, kompId, args, op);
        const natija = await rpcOk(m, rpcNom, tayyor, aktor);
        return { amal: a.amal, rpc: rpcNom, operation_id: tayyor.p_operation_id ?? null, natija };
      });
    },
  });
}

/** O'qish guruh tooli (READ ONLY tranzaksiya; funksiya yozsa Postgres rad etadi). */
export function oqishGuruh(g: GuruhTarifi): ToolTarif {
  const nomlar = Object.keys(g.amallar);
  return tool({
    nom: g.nom,
    tavsif: tavsifQur(g, false),
    kirish: { ...umumiyKirish(nomlar), timeout_ms: z.number().int().min(1000).max(30000).optional() },
    yozadi: false,
    bajar: async (a, mu) => mu.oqish(async (m) => {
      const aktor = mu.aktorKerak();
      const rpcNom = g.amallar[a.amal as string];
      if (!rpcNom) throw new Error(`Noma'lum amal: ${String(a.amal)} (mumkin: ${nomlar.join(', ')}).`);
      const kompId = a.kompaniya_id as number;
      const args = (a.args ?? {}) as Record<string, unknown>;
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kompId)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      if (a.imzo === true) return { amal: a.amal, imzo: await imzoMatni(m, rpcNom) };
      await azoTekshir(m, kompId, aktor);
      await obyektDoira(m, kompId, args, undefined);
      const tayyor = await argTayyor(m, rpcNom, kompId, args, randomUUID());
      return { amal: a.amal, rpc: rpcNom, natija: await rpcOk(m, rpcNom, tayyor, aktor) };
    }, { sqlTimeoutMs: (a.timeout_ms as number | undefined) ?? 30_000 }),
  });
}

// ───────────────────────────── guruhlar ─────────────────────────────

export const SOTUV_YOZ: GuruhTarifi = {
  nom: 'sotuv_yoz',
  tavsif: 'Uy-joy SOTISH moduli yozuvlari (sb-yoz «sotuv_*»: inventar, narx, bitim, bron, grafik, to\'lov; `sales.*` ruxsati RPC da).',
  amallar: {
    loyiha_saqla: 't2_sotuv_loyiha_saqla_v1', birlik_saqla: 't2_sotuv_birlik_saqla_v1', narx_ozgartir: 't2_sotuv_narx_ozgartir_v1',
    birlik_holat: 't2_sotuv_birlik_holat_v1', bitim_saqla: 't2_sotuv_bitim_saqla_v1', bron: 't2_sotuv_bron_v1', bron_bekor: 't2_sotuv_bron_bekor_v1',
    grafik_saqla: 't2_sotuv_grafik_saqla_v1', tolov_yoz: 't2_sotuv_tolov_yoz_v1', tolov_bekor: 't2_sotuv_tolov_bekor_v1',
  },
};

export const BUX_YOZ: GuruhTarifi = {
  nom: 'bux_yoz',
  tavsif: 'BUXGALTERIYA yozuvlari (sb-yoz «bux_*»: reja, provodka, storno, davr, saldo, tannarx, kassa, bank, QQS ESF, asosiy vosita, ish haqi hujjati; `accounting.*` ruxsati RPC da).',
  amallar: {
    boshlash: 't2_bux_boshlash_v1', hisob_saqla: 't2_bux_hisob_saqla_v1', moslik_saqla: 't2_bux_moslik_saqla_v1', avto_provodka: 't2_bux_avto_provodka_v1',
    qolda_provodka: 't2_bux_qolda_provodka_v1', storno: 't2_bux_storno_v1', davr: 't2_bux_davr_v1', davr_blok: 't2_bux_davr_blok_v1',
    shablon_tanla: 't2_bux_shablon_tanla_v1', mat_manba: 't2_bux_mat_manba_v1', hisob_tasdiq: 't2_bux_hisob_tasdiq_v1', saldo_import: 't2_bux_saldo_import_v1',
    saldo_bekor: 't2_bux_saldo_bekor_v1', tannarx: 't2_bux_tannarx_v1', tannarx_ulushli: 't2_bux_tannarx_ulushli_v1', ustama_taqsimot: 't2_bux_ustama_taqsimot_v1',
    hisobot_saqla: 't2_bux_hisobot_saqla_v1', bank_yuklash: 't2_bux_bank_yuklash_v1', bank_qabul: 't2_bux_bank_qabul_v1', bank_import: 't2_bux_bank_import_v1',
    kassa_yoz: 't2_bux_kassa_yoz_v1', kassa_bekor: 't2_bux_kassa_bekor_v1', ish_haqi_hujjat_yoz: 't2_bux_ish_haqi_hujjat_yoz_v1',
    ish_haqi_hujjat_bekor: 't2_bux_ish_haqi_hujjat_bekor_v1', qqs_esf_yoz: 't2_bux_qqs_esf_yoz_v1', taqsim_saqla: 't2_bux_taqsim_saqla_v1',
    tashqi_sync: 't2_bux_tashqi_sync_v1', os_saqla: 't2_bux_os_saqla_v1', amort_yurgiz: 't2_bux_amort_yurgiz_v1',
  },
};

export const HR_YOZ: GuruhTarifi = {
  nom: 'hr_yoz',
  tavsif: 'HR/KPI qo\'shimcha yozuvlari (sxema, kalendar, tuzatma va qarori, KPI qoidasi; `hr.*`/`payroll.write` RPC da). Xodim kartasi, tabel, oylik — `kadr_yoz`.',
  amallar: {
    sxema_saqla: 't2_hr_sxema_saqla_v1', kalendar_saqla: 't2_hr_kalendar_saqla_v1', tuzatma_saqla: 't2_hr_tuzatma_saqla_v1',
    tuzatma_qaror: 't2_hr_tuzatma_qaror_v1', kpi_qoida_saqla: 't2_hr_kpi_qoida_saqla_v1',
  },
};

export const NARX_INDEKS_YOZ: GuruhTarifi = {
  nom: 'narx_indeks_yoz',
  tavsif: 'Narx indekslari (qo\'lda/CSV) yozish va bekor qilish (NARX-DINAMIKA-F3). Shartnoma narx-o\'zgarish sharti — `shartnoma_boshqar`/RPC; ko\'rish — `narx_dinamika`.',
  amallar: { yoz: 't2_narx_indeks_yoz_v1', bekor: 't2_narx_indeks_bekor_v1' },
};

export const ISH_KARTASI_YOZ: GuruhTarifi = {
  nom: 'ish_kartasi_yoz',
  tavsif: 'Ish kartasi (amaliy ish birligi ↔ smeta qatorlari), bosqich ulushlari, ish turi va naryad ustasi bajarildi belgisi (`smeta.write` RPC da).',
  amallar: {
    saqla: 't2_ish_kartasi_saqla_v1', arxiv: 't2_ish_kartasi_arxiv_v1', ulush_saqla: 't2_ish_kartasi_ulush_saqla_v1',
    ish_turi_saqla: 't2_ish_turi_saqla_v1', naryad_usta_bajarildi: 't2_naryad_usta_bajarildi_v1',
  },
};

export const REYS_YOZ: GuruhTarifi = {
  nom: 'reys_yoz',
  tavsif: 'TRANSPORT PARK yozuvlari (mashina, haydovchi, hujjat, yoqilg\'i narxi, tarif, reys: saqlash/yurish/yopish/bekor, xarajat o\'tkazish).',
  amallar: {
    mashina_saqla: 't2_tr_mashina_saqla_v1', haydovchi_saqla: 't2_tr_haydovchi_saqla_v1', hujjat_saqla: 't2_tr_hujjat_saqla_v1',
    yoqilgi_narx_saqla: 't2_tr_yoqilgi_narx_saqla_v1', tarif_saqla: 't2_tr_tarif_saqla_v1', reys_saqla: 't2_tr_reys_saqla_v1',
    reys_yurish: 't2_tr_reys_yurish_v1', reys_yop: 't2_tr_reys_yop_v1', reys_bekor: 't2_tr_reys_bekor_v1', xarajat_otkaz: 't2_tr_xarajat_otkaz_v1',
  },
};

export const LAB_YOZ: GuruhTarifi = {
  nom: 'lab_yoz',
  tavsif: 'LABORATORIYA va AOSR remarklari: protokol yozish/bekor/bog\'lash, laboratoriyaga so\'rov, AOSR remark yozish va qayta yuborish. AOSR yaratish/imzo — `aosr`.',
  amallar: {
    protokol_yoz: 't2_lab_protokol_yoz_v1', protokol_bekor: 't2_lab_protokol_bekor_v1', protokol_bog: 't2_lab_protokol_bog_saqla_v1',
    protokol_qayta_yubor: 't2_lab_protokol_qayta_yubor_v1', sorov_yarat: 't2_lab_sorov_yarat_v1', aosr_remark_yoz: 't2_aosr_remark_yoz_v1', aosr_qayta_yubor: 't2_aosr_qayta_yubor_v1',
  },
};

export const MALUMOTNOMA_YOZ: GuruhTarifi = {
  nom: 'malumotnoma_yoz',
  tavsif: 'MA\'LUMOTNOMALAR: kontragent, loyiha (yaratish/yangilash/o\'chirish, obyektni biriktirish, qatnashchilar), resurs (v2) va resurs bog\'lari/kategoriyasi, material alias, sklad/kadr/texnika yaratish, kompaniya yangilash, nakrutka koeffitsienti.',
  amallar: {
    kontragent_saqla: 't2_kontragent_saqla', kontragent_ochir: 't2_kontragent_ochir', loyiha_yarat: 't2_loyiha_yarat', loyiha_yangila: 't2_loyiha_yangila',
    loyiha_ochir: 't2_loyiha_ochir', obyekt_loyihaga_biriktir: 't2_obyekt_loyihaga_biriktir', loyiha_qatnashchi_biriktir: 't2_loyiha_qatnashchi_biriktir_v2',
    loyiha_qatnashchi_ochir: 't2_loyiha_qatnashchi_ochir_v2', resurs_yarat: 't2_resurs_yarat_v2', resurs_yangila: 't2_resurs_yangila_v2', resurs_bekor: 't2_resurs_bekor_v2',
    resurs_bog_saqla: 't2_resurs_bog_saqla', resurs_bog_ochir: 't2_resurs_bog_ochir', resurs_kategoriya_belgila: 't2_resurs_kategoriya_belgila_v1',
    material_alias_yoz: 't2_material_alias_yoz', material_alias_ochir: 't2_material_alias_ochir', sklad_yarat: 't2_sklad_yarat', kadr_yarat: 't2_kadr_yarat',
    texnika_yarat: 't2_texnika_yarat', kompaniya_yangila: 't2_kompaniya_yangila', nakrutka_koef_saqla: 't2_nakrutka_koef_saqla_v1',
    xarajat_kirit: 't2_xarajat_kirit_v1', xarajat_bekor: 't2_xarajat_bekor_v1',
  },
};

export const MOLIYA_OL: GuruhTarifi = {
  nom: 'moliya_ol',
  tavsif: 'MOLIYA/PTO o\'qish paketlari: sverka mosligi, F-3 uchun F-2 taklifi, shartnoma F-3 ro\'yxati va aktlari, kutilmoqda ro\'yxati, PTO nazorati, obyekt ostatka paketi, F-2 qoralama preview (SHARTNOMA LIMITI ogohlantirishi shu yerda), kesh farqi (rahbar panel keshi ↔ jonli), token/disk holati.',
  amallar: {
    sverka_moslash: 't2_sverka_moslash_v1', forma3_akt_taklif: 't2_forma3_akt_taklif_v1', forma3_shartnoma_royxat: 't2_forma3_shartnoma_royxat_v2',
    forma3_shartnoma_aktlar: 't2_forma3_shartnoma_aktlar_v1', kutilmoqda: 't2_kutilmoqda_v1', pto_nazorat: 't2_pto_nazorat_v1',
    ostatka_paket: 't2_object_ostatka_paket_v1', f2_qoralama_preview: 't2_f2_qoralama_preview_v1', kesh_farq: 't2_kesh_farq_v1', token_holat: 't2_token_holat_v1',
    bux_hisobot: 't2_bux_hisobot_v1', bux_obyekt_pnl: 't2_bux_obyekt_pnl_v1', bux_qqs_holat: 't2_bux_qqs_holat_v1', bux_ish_haqi_holat: 't2_bux_ish_haqi_holat_v1',
    bux_mat_sverka: 't2_bux_mat_sverka_v1', bux_ustama_holat: 't2_bux_ustama_holat_v1', bux_pul_korinish: 't2_bux_pul_korinish_v1', bux_os: 't2_bux_os_v1',
  },
};

export const SOTUV_OL: GuruhTarifi = {
  nom: 'sotuv_ol',
  tavsif: 'Uy-joy SOTISH o\'qish: panel, shaxmatka, bitimlar, bitim, mijozlar.',
  amallar: { panel: 't2_sotuv_panel_v1', shaxmatka: 't2_sotuv_shaxmatka_v1', bitimlar: 't2_sotuv_bitimlar_v1', bitim: 't2_sotuv_bitim_v1', mijozlar: 't2_sotuv_mijozlar_v1' },
};

export const IJRO_OL: GuruhTarifi = {
  nom: 'ijro_ol',
  tavsif: 'IJRO o\'qish: AOSR remarklari, dalil, fayllar (imzolangan skan/PDF), F-2 AOSR qamrovi, nazoratchi AOSR stoli, laboratoriya stoli va obyektlari, so\'rov natijasi.',
  amallar: {
    aosr_remarklar: 't2_aosr_remarklar_v1', aosr_dalil: 't2_aosr_dalil_v1', aosr_fayllar: 't2_aosr_fayllar_v1', f2_aosr_qamrov: 't2_f2_aosr_qamrov_v1',
    nazorat_aosr_stol: 't2_nazorat_aosr_stol_v1', lab_stol: 't2_lab_stol_v1', lab_obyektlar: 't2_lab_obyektlar_v1', lab_sorov_natija: 't2_lab_sorov_natija_v1', aosr_lab: 't2_aosr_lab_v1',
  },
};

export const NARX_INDEKS_OL: GuruhTarifi = {
  nom: 'narx_indeks_ol',
  tavsif: 'Narx indekslari o\'qish: ro\'yxat, koeffitsient ma\'lumoti, joriy narx.',
  amallar: { royxat: 't2_narx_indeks_royxat_v1', koef_info: 't2_narx_indeks_koef_info_v1', joriy: 't2_narx_joriy_v1' },
};

export const YOZUVCHI_GURUHLAR = [SOTUV_YOZ, BUX_YOZ, HR_YOZ, NARX_INDEKS_YOZ, ISH_KARTASI_YOZ, REYS_YOZ, LAB_YOZ, MALUMOTNOMA_YOZ];
export const OQISH_GURUHLAR = [MOLIYA_OL, SOTUV_OL, IJRO_OL, NARX_INDEKS_OL];

export const RPC_GURUH_YOZ_TOOLLAR: ToolTarif[] = YOZUVCHI_GURUHLAR.map(yozuvchiGuruh);
export const RPC_GURUH_OQISH_TOOLLAR: ToolTarif[] = OQISH_GURUHLAR.map(oqishGuruh);
