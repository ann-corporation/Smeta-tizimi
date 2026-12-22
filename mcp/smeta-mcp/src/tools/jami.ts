/**
 * F2 portfel jami: kompaniya (ixtiyoriy shartnoma, oy, holat) bo'yicha har F2 akt summasi — YAGONA yadro
 * `t2_akt_summa_paket_v1` (akt o'z podvali, svod/yaxlit, ustamasiz qism) — sayt va f2 tooli bilan bir xil raqam.
 * Faqat o'qish. Masofaviy serverda tenant doirasi `kompaniya_id` orqali tekshiriladi.
 */
import { z } from 'zod';
import { qatorTozala, son } from '../format';
import { tool } from '../tool';

type Summa = { ustamasiz: number | null; ustamali: number | null; qqs: number | null; qqs_bilan: number | null };
type Jami = Summa & { aktlar: number };
const bushJami = (): Jami => ({ aktlar: 0, ustamasiz: 0, ustamali: 0, qqs: 0, qqs_bilan: 0 });
const yaxlit = (x: number | null) => x === null ? null : Math.round(x * 100) / 100;
const pulUstunlari = ['ustamasiz', 'ustamali', 'qqs', 'qqs_bilan'] as const;

function qoshibBor(jami: Jami, akt: Summa) {
  jami.aktlar++;
  for (const ustun of pulUstunlari) {
    const oldingi = jami[ustun];
    const summa = akt[ustun];
    jami[ustun] = oldingi === null || summa === null ? null : oldingi + summa;
  }
}

function summaYaxlit(summa: Summa): Summa {
  return { ustamasiz: yaxlit(summa.ustamasiz), ustamali: yaxlit(summa.ustamali),
    qqs: yaxlit(summa.qqs), qqs_bilan: yaxlit(summa.qqs_bilan) };
}

export const f2Jami = tool({
  nom: 'f2_jami',
  tavsif: 'Kompaniya F2 aktlari bo\'yicha JAMI summa (lot/shartnoma/oy kesimida): har akt — obyekt, holat, ustamasiz, ustamali (QQS siz), QQS, QQS bilan; '
    + 'shartnoma bo\'yicha va umumiy jami (namuna — sinov — obyekt aktlari kirmaydi). Raqamlar sayt hujjatlari bilan bir xil yadrodan (t2_akt_summa_paket_v1). '
    + 'Misol: «2-lot noyabr F-2 jami» → oy:"2026-11-01", holat:"qoralama", shartnoma_id ixtiyoriy. Obyektlar ro\'yxati va kompaniya_id — `obyektlar` toolidan.',
  kirish: {
    kompaniya_id: z.number().int().positive().describe('kompaniya id (obyektlar tooli natijasida)'),
    oy: z.string().regex(/^\d{4}-\d{2}-01$/).optional().describe('oy boshi, masalan "2026-11-01"'),
    holat: z.string().optional().describe('qoralama | tasdiqlangan | ... (berilmasa — bekor qilinganlardan tashqari hammasi)'),
    shartnoma_id: z.number().int().positive().optional().describe('faqat shu shartnoma (lot)'),
    limit: z.number().int().positive().max(300).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const limit = a.limit ?? 200;
    const aktlar = await m.query<Record<string, unknown>>(
      `select a.id, a.raqam, a.oy, a.holat, a.shartnoma_id, a.obyekt_id, o.nom as obyekt
         from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id
        where a.kompaniya_id = $1 and a.tur = 'f2' and not coalesce(o.namuna, false)
          and ($2::date is null or a.oy = $2::date)
          and (case when $3::text is null then coalesce(a.holat, '') not in ('bekor', 'bekor_qilingan') else a.holat = $3 end)
          and ($4::bigint is null or a.shartnoma_id = $4)
        order by a.shartnoma_id nulls last, o.nom, a.id limit $5`,
      [a.kompaniya_id, a.oy ?? null, a.holat ?? null, a.shartnoma_id ?? null, limit + 1]);
    const qatorlar: Array<Record<string, unknown>> = [];
    const shart = new Map<string, Jami>();
    const jami = bushJami();
    const xatolar: string[] = [];
    const kesilgan = aktlar.rows.length > limit;
    for (const r of aktlar.rows.slice(0, limit)) {
      const j = (await m.query<{ j: { ok?: boolean; paket?: Record<string, unknown> } }>('select public.t2_kesh_akt_summa_v1($1, $2) as j', [r.id, mu.aktorKerak()])).rows[0]?.j;
      const p = j?.ok ? (j.paket ?? null) : null;
      if (!p) xatolar.push(`akt ${String(r.id)}: summa paketi qaytmadi`);
      const summa = { ustamasiz: son(p?.ustamasiz), ustamali: son(p?.ustamali), qqs: son(p?.qqs), qqs_bilan: son(p?.qqs_bilan) };
      qatorlar.push(qatorTozala({ ...r, ...summaYaxlit(summa), narxsiz_qator: p?.narxsiz_soni ?? null }));
      const k = r.shartnoma_id == null ? 'shartnomasiz' : String(r.shartnoma_id);
      const guruh = shart.get(k) ?? bushJami();
      qoshibBor(guruh, summa);
      shart.set(k, guruh);
      qoshibBor(jami, summa);
    }
    return {
      filtr: { kompaniya_id: a.kompaniya_id, oy: a.oy ?? null, holat: a.holat ?? 'bekordan tashqari', shartnoma_id: a.shartnoma_id ?? null },
      jami: { ...jami, ...summaYaxlit(jami) },
      shartnoma_boyicha: Object.fromEntries([...shart].map(([k, v]) => [k, { ...v, ...summaYaxlit(v) }])),
      aktlar: qatorlar,
      toliq: !kesilgan && pulUstunlari.every((ustun) => jami[ustun] !== null),
      kesilgan,
      ...(xatolar.length ? { xatolar } : {}),
      izoh: 'Pul: ustamasiz va ustamali — QQS siz; qqs_bilan — ustamali + QQS. Null — summa noma’lum. Kesilgan bo‘lsa, jami faqat qaytgan aktlarga tegishli.',
    };
  }),
});
