// @vitest-environment node
/**
 * LOCAL intent eval: one user sentence → what the studio leaves after ONE message (model reply → catalogue matching → model pick).
 *   NIYAT_EVAL=1  OPENROUTER_API_KEY (read from the environment, never printed)
 *   NORM_LIBRARY_FIXTURE_ROOT="<norm-library release folder>"   MOSLASH_EVAL_OUT="<new folder outside the repository>"
 *   NIYAT_MODEL (default deepseek/deepseek-chat-v3.1 — the production model seen in t2_ai_telemetriya), NIYAT_TANLOV_MODEL (same default)
 *   npx vitest run src/lib/smeta-ai/niyat-eval.local.test.ts
 * Only the synthetic sentences of NIYAT_TOPLAMI and catalogue candidate names are sent. Skipped without the variables (never a fake PASS).
 */
import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EVAL_OUT, EVAL_ROOT, katalogOch } from './moslash-eval-io';
import { SMETACHI_TIZIM, TANLOV_TIZIM } from './prompt';
import { SUHBAT_SXEMA, TANLOV_SXEMA, suhbatJavobiniTekshir, tanlovlarniTekshir, type TanlovSorovi } from './protokol';
import { avtoTanlov, birlashtir, kichikNomzodlar, tanlovSorovi, tanlovZidmi, tasdiqKerak, type AiIsh, type AiKatalog } from './worker';
import { NIYAT_TOPLAMI, jadvalKodi, jadvaldami, niyatMetrika, type NiyatHolat, type NiyatNatija } from './niyat-eval';

const ON = process.env.NIYAT_EVAL === '1' && !!process.env.OPENROUTER_API_KEY && !!EVAL_ROOT;
const MODEL = process.env.NIYAT_MODEL ?? 'deepseek/deepseek-chat-v3.1';
const TANLOV_MODEL = process.env.NIYAT_TANLOV_MODEL ?? MODEL;
const PARALLEL = Number(process.env.NIYAT_PARALLEL ?? 6);
const ONLY = process.env.NIYAT_ONLY ? new RegExp(process.env.NIYAT_ONLY, 'i') : null;

type Chaqiruv = { obj: Record<string, unknown> | null; ms: number; xato?: string };
async function llm(model: string, system: string, text: string, schema: { name: string; schema: unknown }, maxTokens: number, temperature: number): Promise<Chaqiruv> {
  const t0 = performance.now();
  const body = { model, temperature, max_tokens: maxTokens, response_format: { type: 'json_schema', json_schema: { ...schema, strict: false } },
    messages: [{ role: 'system', content: system }, { role: 'user', content: text }] };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
      const j = await r.json() as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
      if (!r.ok) { if (attempt) return { obj: null, ms: performance.now() - t0, xato: `${r.status} ${String(j.error?.message ?? '').slice(0, 80)}` }; continue; }
      const m = /\{[\s\S]*\}/.exec(j.choices?.[0]?.message?.content ?? '');
      return { obj: m ? JSON.parse(m[0]) as Record<string, unknown> : null, ms: performance.now() - t0 };
    } catch (e) { if (attempt) return { obj: null, ms: performance.now() - t0, xato: String(e).slice(0, 80) }; }
  }
  return { obj: null, ms: performance.now() - t0, xato: 'NO_REPLY' };
}

/** The server's suhbat text for a first message on an empty draft (functions/api/smeta-ai.ts). */
function suhbatMatni(matn: string): string {
  return ['Obyekt: ko‘rsatilmagan', `Hozirgi ishlar ro'yxati (yangilang yoki to'ldiring):\n[]`,
    "DIQQAT: taklif qilingan ishlar ro'yxati BO'SH — oldingi javoblarda tasvirlangan bo'lsa ham hech biri smetaga yetmagan. Foydalanuvchi aytgan barcha ishlarni \"ishlar\" massivida to'liq bering.",
    `Suhbat:\n<SUHBAT>\nFoydalanuvchi: ${matn}\n</SUHBAT>`].join('\n\n');
}

async function bittaHolat(katalog: AiKatalog, h: NiyatHolat): Promise<NiyatNatija & { tafsilot: unknown }> {
  const s = await llm(MODEL, SMETACHI_TIZIM, suhbatMatni(h.matn), SUHBAT_SXEMA, 6000, 0.2);
  const javob = suhbatJavobiniTekshir(s.obj);
  let ishlar: AiIsh[] = birlashtir([], javob.ishlar);
  const t1 = performance.now();
  const moslash = (list: AiIsh[]) => list.map(i => {
    if (i.tanlangan) return i;
    const r = avtoTanlov(katalog, { id: i.id, bolim: i.bolim, tavsif: i.tavsif, birlik: i.birlik, qidiruv: i.qidiruv, toplam: i.toplam }, list.map(({ id, bolim, tanlangan }) => ({ id, bolim, tanlangan: tanlangan ? { kod: tanlangan.kod } : null })), 20);
    return r ? { ...i, nomzodlar: r.nomzodlar, tanlangan: r.avto } : i;
  });
  ishlar = moslash(ishlar);
  const moslashMs = performance.now() - t1;
  let tanlovMs = 0;
  // Same two rounds as the studio (SmetaAiChat.asosla): pick among candidates; on "none fits" the model rephrases and the catalogue is searched again.
  for (let round = 0; round < 2; round++) {
    const sor: TanlovSorovi[] = ishlar.filter(i => !i.tanlangan).map(i => tanlovSorovi(i, ishlar));
    if (!sor.length) break;
    const r = await llm(TANLOV_MODEL, TANLOV_TIZIM, `<MALUMOT>\n${JSON.stringify(sor)}\n</MALUMOT>`, TANLOV_SXEMA, 3000, 0);
    tanlovMs += r.ms;
    const by = new Map(tanlovlarniTekshir(r.obj, sor).map(t => [t.id, t]));
    let qayta = false;
    ishlar = ishlar.map(i => {
      const c = by.get(i.id);
      const n = c?.ishId ? i.nomzodlar.find(x => x.id === c.ishId) : null;
      if (n && !tanlovZidmi(i, n, ishlar)) {
        const taxmin = /TAXMIN|taxmin|предполож|assum/.test(c!.sabab);
        return { ...i, tanlangan: { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: c!.sabab, ...(taxmin ? { taxmin: true } : {}) } };
      }
      if (round === 0 && c?.qidiruv?.length) { qayta = true; return { ...i, qidiruv: c.qidiruv, nomzodlar: [] }; }
      return i;
    });
    if (!qayta) break;
    ishlar = moslash(ishlar);
  }
  // The main work: the one in the accepted tables, else the first.
  const asosiy = ishlar.find(i => jadvaldami(i.tanlangan?.kod, h)) ?? ishlar.find(i => i.nomzodlar.some(n => jadvaldami(n.kod, h))) ?? ishlar[0];
  const togri = !!asosiy && jadvaldami(asosiy.tanlangan?.kod, h);
  const top3 = !!asosiy && kichikNomzodlar(asosiy).some(n => jadvaldami(n.kod, h));
  const qiymat = asosiy?.hajm ? Number(asosiy.hajm.qiymat.replace(',', '.')) : NaN;
  const hajmTogri = h.hajm == null || (Number.isFinite(qiymat) && Math.abs(qiymat - h.hajm) <= Math.abs(h.hajm) * 0.01);
  const tayyor = !!asosiy?.tanlangan && !!asosiy.hajm && !tasdiqKerak(asosiy);
  return { matn: h.matn, ishBor: ishlar.length > 0, tanlangan: asosiy?.tanlangan?.kod ?? null, togri, top3, hajmTogri, tayyor,
    savollar: javob.savollar.length, ms: { suhbat: Math.round(s.ms), moslash: Math.round(moslashMs), tanlov: Math.round(tanlovMs) },
    ...(s.xato ? { izoh: s.xato } : {}),
    tafsilot: { javob: javob.javob.slice(0, 600), savollar: javob.savollar, ishlar: ishlar.map(i => ({ tavsif: i.tavsif, qidiruv: i.qidiruv, birlik: i.birlik,
      hajmIfoda: i.hajmIfoda, holat: i.holat, taxmin: i.taxmin ?? null, tanlangan: i.tanlangan ? `${i.tanlangan.kod} ${i.tanlangan.nom.slice(0, 90)}${i.tanlangan.taxmin ? ' [TAXMIN]' : ''}` : null,
      nomzodlar: i.nomzodlar.slice(0, 5).map(n => `${n.kod} ${n.nom.slice(0, 70)}`) })) } };
}

describe.skipIf(!ON)('niyat eval: one sentence → addable work', () => {
  it('runs the intent set', async () => {
    const katalog = await katalogOch() as unknown as AiKatalog;
    // Every gold table must exist in this catalogue release (a wrong gold would fake a failure).
    const jadvallar = new Set((katalog.allWorks?.() ?? []).map(w => jadvalKodi(w.code)));
    const yoq = NIYAT_TOPLAMI.flatMap(h => h.jadvallar.filter(j => !jadvallar.has(j)).map(j => `${h.matn}: ${j}`));
    const holatlar = NIYAT_TOPLAMI.filter(h => !ONLY || ONLY.test(h.matn));
    const rows: Array<NiyatNatija & { tafsilot: unknown }> = [];
    for (let i = 0; i < holatlar.length; i += PARALLEL) rows.push(...await Promise.all(holatlar.slice(i, i + PARALLEL).map(h => bittaHolat(katalog, h))));
    const metrika = niyatMetrika(rows);
    const out = { model: MODEL, tanlovModel: TANLOV_MODEL, prompt: SMETACHI_TIZIM.length, metrika, goldYoq: yoq, rows };
    if (EVAL_OUT) {
      fs.mkdirSync(EVAL_OUT, { recursive: true });
      fs.writeFileSync(path.join(EVAL_OUT, `niyat-${MODEL.replace(/\W+/g, '_')}-${Date.now()}.json`), JSON.stringify(out, null, 2));
    }
    console.log(JSON.stringify({ metrika, goldYoq: yoq }, null, 2));
    for (const r of rows) console.log(`${r.togri ? '✔' : '✘'}${r.tayyor ? ' T' : ' -'}${r.hajmTogri ? 'H' : '-'} ${r.tanlangan ?? '—'} | ${r.matn} | ${r.ms.suhbat + r.ms.tanlov} ms${r.izoh ? ' | ' + r.izoh : ''}`);
    expect(rows.length).toBe(holatlar.length);
  }, 1_800_000);
});
