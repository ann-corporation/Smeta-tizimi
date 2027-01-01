/**
 * MOLIYA & RAHBAR PANELI — rahbar boshqaruv paneli KPI, shartnoma svodi (КС-2 / КС-3 / to'lov / qoldiq) va obyektlar moliyasi (faqat o'qish).
 */
import { z } from 'zod';
import { savepoint, type Mijoz } from '../db';
import { son } from '../format';
import { obyektBormi } from '../malumot';
import { shartnomaSolishtir, SVOD_DARAJALAR, type AktYadro, type NazoratTopilma, type SvodAkt } from '../yagona-raqam';
import { obyektIdS, tool } from '../tool';
import { ixchamla, timeoutMsS } from '../xavfsiz';
import { azoTekshir, sanaS } from './ish-oqimi';

// ───────────────────────────── 1. rahbar_panel ─────────────────────────────

export const rahbarPanel = tool({
  nom: 'rahbar_panel',
  tavsif: 'Rahbar boshqaruv paneli KPI (`t2_rahbar_panel_v1`): kompaniya yoki bitta obyekt bo\'yicha jami smeta, bajarilgan (fakt/F-2), sotuv (F-3), to\'lov, qarzdorlik va muddat/ombor/topshiriq holati (NDS siz va QQS bilan).',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    obyekt_id: obyektIdS.optional(),
    davr_dan: sanaS.optional(),
    davr_gacha: sanaS.optional(),
    ixcham: z.boolean().optional().describe('standart true — ixcham panel (< 10 000 belgi): uzun massivlar 10 tagacha qisqartiriladi, qisqargani `<kalit>_toliq_emas:true` + `<kalit>_jami_soni` bilan belgilanadi. false — to\'liq panel (katta bo\'lishi mumkin).'),
    timeout_ms: timeoutMsS,
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    if (a.obyekt_id != null) {
      const ob = await obyektBormi(m, a.obyekt_id);
      if (Number(ob.kompaniya_id) !== a.kompaniya_id) throw new Error(`Obyekt #${a.obyekt_id} bu kompaniyaga tegishli emas.`);
    }
    const r = (await m.query<{ r: unknown }>(
      'select public.t2_kesh_rahbar_panel_v1($1, $2, $3, $4, $5) as r',
      [a.kompaniya_id, aktor, a.davr_dan ?? null, a.davr_gacha ?? null, a.obyekt_id ?? null])).rows[0]?.r;
    const ixcham = a.ixcham !== false;
    return {
      kompaniya_id: a.kompaniya_id, ...(a.obyekt_id != null ? { obyekt_id: a.obyekt_id } : {}),
      ixcham,
      panel: ixcham ? ixchamla(r ?? null, PANEL_MAX_BELGI) : r ?? null,
    };
  }, { sqlTimeoutMs: a.timeout_ms ?? null }),
});

/** Ixcham panel chegarasi: butun javob (konvert bilan) 10 000 belgidan kichik. */
const PANEL_MAX_BELGI = 9_000;

// ───────────────────────────── 2. shartnoma_svod ─────────────────────────────

/** solishtir:true da bitta chaqiruvda ko'pi bilan shuncha shartnoma (har akt yadrodan, har obyekt raqam nazoratidan o'qiladi). */
const SOLISHTIR_MAX = 20;
/** Raqam nazoratining jami bilan bog'liq tekshiruvlari (R-01 sababi): qatorlar yig'indisi, saqlangan podval, qog'oz, reestr. */
const JAMI_KODLARI = new Set(['qator_yigindi', 'saqlangan_podval', 'qogoz_jami', 'reestr_jami', 'bekor_reestrda']);

function svodAktlari(sh: Record<string, unknown>): SvodAkt[] {
  if (sh.f2 == null) return [];
  if (!Array.isArray(sh.f2)) throw new Error(`t2_shartnoma_svod_v1: shartnoma #${String(sh.id)} f2 ro'yxat emas.`);
  return (sh.f2 as Array<Record<string, unknown>>).map((x) => ({
    akt_id: Number(x.akt_id), obyekt_id: x.obyekt_id == null ? null : Number(x.obyekt_id),
    raqam: (x.raqam as string | null) ?? null, oy: (x.oy as string | null) ?? null, hujjat_jami: son(x.hujjat_jami),
  }));
}

/** Svod F-2 ↔ aktma-akt (yadro) solishtirish: faqat o'qish; summa mavjud yadrodan, raqam nazorati mavjud funksiyadan. */
async function svodSolishtir(m: Mijoz, kompaniyaId: number, aktor: number, shartnomalar: Array<Record<string, unknown>>) {
  const aktlar = new Map<number, SvodAkt[]>();
  for (const sh of shartnomalar) aktlar.set(Number(sh.id), svodAktlari(sh));
  const hammasi = [...new Set([...aktlar.values()].flat().map((x) => x.akt_id))];
  const yadro = new Map<number, AktYadro>();
  for (const id of hammasi) {
    const s = await savepoint(m, 'svod_akt_summa', () => m.query<{ j: { ok?: boolean; paket?: Record<string, unknown> } | null }>('select public.t2_kesh_akt_summa_v1($1, $2) as j', [id, aktor]));
    const p = s.ok && s.natija.rows[0]?.j?.ok ? (s.natija.rows[0].j.paket ?? null) : null;
    yadro.set(id, p ? { ustamasiz: son(p.ustamasiz), ustamali: son(p.ustamali), qqs_bilan: son(p.qqs_bilan) } : null);
  }
  const almashtirilgan = new Set<number>();
  if (hammasi.length) {
    const cl = await savepoint(m, 'svod_tuzatish', () => m.query<{ id: number }>('select distinct original_akt_id as id from public.t2_akt_correction_link where original_akt_id = any($1::bigint[])', [hammasi]));
    if (cl.ok) for (const r of cl.natija.rows) almashtirilgan.add(Number(r.id));
  }
  const nazorat = new Map<number, NazoratTopilma[]>();
  const nazoratHolati: Array<{ obyekt_id: number; holat: string; izoh?: string }> = [];
  const obyektlar = [...new Set([...aktlar.values()].flat().map((x) => x.obyekt_id).filter((x): x is number => x != null))];
  for (const o of obyektlar) {
    const s = await savepoint(m, 'svod_raqam_nazorat', () => m.query<{ r: Record<string, unknown> | null }>('select public.t2_kesh_raqam_nazorat_v1($1, $2, $3) as r', [kompaniyaId, aktor, o]));
    const r = s.ok ? s.natija.rows[0]?.r : null;
    if (!r || r.ok !== true) {
      nazoratHolati.push({ obyekt_id: o, holat: 'solishtirib_bolmadi', izoh: s.ok ? `raqam nazorati: ${String(r?.code ?? 'javob yo\'q')}` : 'raqam nazorati o\'qilmadi (funksiya yo\'q yoki vaqt oshdi)' });
      continue;
    }
    const ob = Array.isArray(r.obyektlar) ? (r.obyektlar as Array<Record<string, unknown>>)[0] : undefined;
    nazoratHolati.push({ obyekt_id: o, holat: String(ob?.holat ?? 'nomalum') });
    const top = Array.isArray(r.topilmalar) ? (r.topilmalar as Array<Record<string, unknown>>) : [];
    for (const t of top) {
      if (t.akt_id == null || !JAMI_KODLARI.has(String(t.kod))) continue;
      const id = Number(t.akt_id);
      const l = nazorat.get(id) ?? [];
      l.push({ akt_id: id, kod: String(t.kod), holat: String(t.holat), miqdor: son(t.miqdor), sabab: (t.sabab as string | null) ?? null });
      nazorat.set(id, l);
    }
  }
  return {
    shartnomalar: shartnomalar.map((sh) => ({ shartnoma_id: Number(sh.id), raqam: sh.raqam ?? null, ...shartnomaSolishtir(aktlar.get(Number(sh.id)) ?? [], yadro, almashtirilgan, nazorat) })),
    raqam_nazorati: nazoratHolati,
  };
}

export const shartnomaSvod = tool({
  nom: 'shartnoma_svod',
  tavsif: 'Kompaniya shartnomalari bo\'yicha yig\'ma moliya svodi (`t2_shartnoma_svod_v1`): shartnoma summasi, F-2, Forma 3 (sotuv), kelib tushgan to\'lovlar va debitor/kreditor qoldiq. `tolov_yopiq:true` — to\'lovlar aktorga yopiq (bo\'sh ro\'yxat «to\'lov yo\'q» degani EMAS, qarz hisoblamang). '
    + 'Har pul maydonining darajasi `darajalar` da (svoddagi F-2 = hujjat_jami, USTAMASIZ). `solishtir:true` — svod F-2 ↔ aktma-akt yadro yig\'indisi (ustamasiz/ustamali/QQS bilan), '
    + 'farqli aktlar sababi bilan va raqam nazorati (t2_kesh_raqam_nazorat_v1: reestr/qog\'oz jami) topilmalari; bir chaqiruvda ≤ 20 shartnoma.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    shartnoma_id: z.number().int().positive().optional(),
    loyiha_id: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(200).optional(),
    offset: z.number().int().min(0).optional(),
    timeout_ms: timeoutMsS,
    solishtir: z.boolean().optional().describe('true — svod F-2 va aktma-akt yadro jami solishtiriladi (og\'irroq: har akt keshdan, har obyekt raqam nazoratidan)'),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    const r = (await m.query<{ r: Record<string, unknown> | null }>(
      'select public.t2_shartnoma_svod_v1($1, $2) as r', [a.kompaniya_id, aktor])).rows[0]?.r ?? {};
    const barcha = Array.isArray(r.shartnomalar) ? (r.shartnomalar as Array<Record<string, unknown>>) : [];
    let qatorlar = barcha;
    if (a.shartnoma_id != null) qatorlar = qatorlar.filter((x) => Number(x.id ?? x.shartnoma_id) === a.shartnoma_id);
    if (a.loyiha_id != null) qatorlar = qatorlar.filter((x) => Number(x.loyiha_id) === a.loyiha_id);
    const limit = a.limit ?? 50;
    const offset = a.offset ?? 0;
    const kesim = qatorlar.slice(offset, offset + limit);
    if (a.solishtir && kesim.length > SOLISHTIR_MAX) throw new Error(`solishtir: bir chaqiruvda ko'pi bilan ${SOLISHTIR_MAX} shartnoma (hozir ${kesim.length}). shartnoma_id yoki limit bilan toraytiring.`);
    return {
      kompaniya_id: a.kompaniya_id,
      jami_soni: qatorlar.length,
      qaytarildi: kesim.length,
      yana_bor: offset + kesim.length < qatorlar.length,
      keyingi_offset: offset + kesim.length < qatorlar.length ? offset + limit : null,
      shartnomalar: kesim,
      darajalar: SVOD_DARAJALAR,
      ...(r.jami ? { jami: r.jami } : {}),
      ...(a.solishtir ? { solishtirish: await svodSolishtir(m, a.kompaniya_id, aktor, kesim) } : {}),
    };
  }, { sqlTimeoutMs: a.timeout_ms ?? (a.solishtir ? 30_000 : null) }),
});

// ───────────────────────────── 3. obyekt_moliya ─────────────────────────────

export const obyektMoliya = tool({
  nom: 'obyekt_moliya',
  tavsif: 'Obyektlar kesimida to\'liq moliya paketi (`t2_object_financials_v1`): smeta, fakt, F-2, tasdiqlanmagan qoldiq va avans/to\'lov nisbatlari (1–100 obyekt).',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    obyekt_ids: z.array(obyektIdS).min(1).max(100),
    timeout_ms: timeoutMsS,
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    const r = (await m.query<{ r: unknown }>(
      'select public.t2_kesh_financials_v1($1, $2, $3::bigint[]) as r',
      [a.kompaniya_id, aktor, [...new Set(a.obyekt_ids)]])).rows[0]?.r;
    return { kompaniya_id: a.kompaniya_id, obyekt_ids: a.obyekt_ids, moliya: r ?? null };
  }, { sqlTimeoutMs: a.timeout_ms ?? null }),
});

export const MOLIYA_TOOLLAR = [rahbarPanel, shartnomaSvod, obyektMoliya];
