/**
 * MOLIYA & RAHBAR PANELI — rahbar boshqaruv paneli KPI, shartnoma svodi (КС-2 / КС-3 / to'lov / qoldiq) va obyektlar moliyasi (faqat o'qish).
 */
import { z } from 'zod';
import { obyektBormi } from '../malumot';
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

export const shartnomaSvod = tool({
  nom: 'shartnoma_svod',
  tavsif: 'Kompaniya shartnomalari bo\'yicha yig\'ma moliya svodi (`t2_shartnoma_svod_v1`): shartnoma summasi, F-2, Forma 3 (sotuv), kelib tushgan to\'lovlar va debitor/kreditor qoldiq.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    shartnoma_id: z.number().int().positive().optional(),
    loyiha_id: z.number().int().positive().optional(),
    limit: z.number().int().positive().max(200).optional(),
    offset: z.number().int().min(0).optional(),
    timeout_ms: timeoutMsS,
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
    return {
      kompaniya_id: a.kompaniya_id,
      jami_soni: qatorlar.length,
      qaytarildi: kesim.length,
      yana_bor: offset + kesim.length < qatorlar.length,
      keyingi_offset: offset + kesim.length < qatorlar.length ? offset + limit : null,
      shartnomalar: kesim,
      ...(r.jami ? { jami: r.jami } : {}),
    };
  }, { sqlTimeoutMs: a.timeout_ms ?? null }),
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
