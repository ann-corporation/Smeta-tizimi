/**
 * ZAMENA — ATOMAR TOOL (MCP 2-bosqich, 2026-11-30). Egasi muammosi: MCP orqali zamenada adashiladi.
 * Ildiz sabablari (zamena_qosh, tools/pto.ts): asl qator nomi/materiali yangi bilan SOLISHTIRILMAYDI (material o'sha bo'lsa ham zamena yoziladi —
 * bu aslida norma/narx tuzatish), ish zamenasida yangi ish tarkibi qo'lda beriladi (resurssiz zamena mumkin), zamena joyi (tartib) belgilanmaydi,
 * F-2 qoralamadagi asl hajm zamenaga O'TKAZILMAYDI (asl ham, zamena ham F-2 da yoki hech qaysi), summa oldin/keyin yo'q, dry_run standart emas.
 * Bu yerda: dry_run STANDART true; asl ish/resurs → yangi (smetadagi boshqa qatordan nusxa YOKI qo'lda); material/ish bir xil bo'lsa RAD
 * (norma_ozgartir / narx_tuzat tavsiya); ish zamenasi resurslari BIRGA; zamena asl qator TAGIDA; F-2 qoralama berilsa asl hajmi zamenaga o'tadi
 * (asl+resurslari F-2 dan chiqadi, zamena+resurslari kiradi — bitta server chaqiruvi); summa OLDIN/KEYIN faqat server yadrosidan; snapshot (Muhit.yozish).
 * Asl smeta qatori const — o'zgarmaydi; zamena qatori zamena=true, replaces_line_id = asl.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { uuidHosila, y6 } from '../ish-oqimi';
import { obyektBormi } from '../malumot';
import { avlodlar } from '../pto';
import { baholash, birXilNom, likeAndozalar, sorovTayyorla } from '../qidiruv';
import { obyektIdS, tool } from '../tool';
import {
  aktQatorlari, aktSummaServer, daraxtOl, farqQur, qoralamaTekshir, raqamQ, smetaSummaServer, TQ_SQL, type TQ,
} from './ish-atomar';
import { aktOl, dryRunT, f2TahrirYadro, faktYozOk, KAT, mumkinOl, opS, qisqa, quruq, rpcOk, sanaS } from './ish-oqimi';
import { andozaShart } from './qidiruv';

const resursS = z.object({
  nom: z.string().min(1).max(1000), birlik: z.string().min(1).max(50), kat: z.enum(KAT).optional(), norma: z.number().positive().optional(), hajm: z.number().positive().optional(),
  narx: z.number().min(0).optional(), narx_manba: z.string().max(40).optional(), kod: z.string().max(100).optional(),
});
type ResursK = z.infer<typeof resursS>;

const EPS = 1e-9;
const RESURS = ['rs', 'mat', 'ob'];

/** Asl bolalari (ish tarkibi) — norma/hajm/narx bilan. */
async function bolalarOl(m: Mijoz, otaId: number): Promise<TQ[]> {
  return (await m.query<TQ>(`select ${TQ_SQL} from public.t2_qator where ota_id = $1 and tur in ('rs','mat','ob') and coalesce(versiya_holat, 'faol') = 'faol' order by tartib nulls last, id`, [otaId])).rows.map(raqamQ);
}

/** Nusxa tarkibi: resurslar yangi ish hajmiga moslab (norma bo'lsa norma; bo'lmasa hajm × koef). */
function resursNusxa(bolalar: readonly TQ[], aslHajm: number | null, yangiHajm: number, ogoh: string[]): ResursK[] {
  const koef = aslHajm && aslHajm > 0 ? yangiHajm / aslHajm : null;
  const tashlandi: string[] = [];
  const out: ResursK[] = [];
  for (const r of bolalar.slice(0, 60)) {
    const kat = (KAT as readonly string[]).includes(r.kat ?? '') ? (r.kat as typeof KAT[number]) : undefined;
    const norma = r.norma != null && r.norma > 0 ? r.norma : undefined;
    const hajm = norma != null ? undefined : (r.hajm != null && r.hajm > 0 && koef != null ? y6(r.hajm * koef) : undefined);
    if (norma == null && hajm == null) { tashlandi.push(`#${r.id}`); continue; }
    out.push({ nom: r.nom ?? '', birlik: r.birlik ?? '', ...(kat ? { kat } : {}), ...(norma != null ? { norma } : { hajm }), ...(r.narx != null && r.narx > 0 ? { narx: r.narx, narx_manba: 'smeta_nusxa' } : {}), ...(r.kod ? { kod: r.kod } : {}) });
  }
  // 20270212000400 (band 8): nusxadagi resurs (jumladan ALOHIDA mat qatori) jimgina yo'qolmasin - tashlansa zamena rad etiladi.
  if (tashlandi.length) throw new Error(`NUSXA_RESURS_TASHLANDI — nusxa tarkibidagi ${tashlandi.length} ta resursda norma ham, ko'chiriladigan hajm ham yo'q (${tashlandi.join(', ')}); zamenada yo'qolmasligi uchun \`resurslar\` ni aniq (norma yoki hajm bilan) bering yoki nusxa ish hajmini tekshiring.`);
  if (bolalar.length > 60) ogoh.push('nusxa: 60 dan ortiq resurs — birinchi 60 tasi olindi.');
  return out;
}

export type TarkibFarq = { juft: number; ayni_soni: number; asl_soni: number; yangi_soni: number; ayni: Array<{ asl_qator_id: number; nom: string; norma: [number | null, number | null]; narx: [number | null, number | null] }>; yangi_faqat: string[]; asl_faqat: string[] };

/** Ish zamenasi: yangi resurslar asl ish tarkibi bilan solishtiriladi (nom bo'yicha; marka/diametr raqamlari aynan mos bo'lishi shart). */
export function tarkibSolishtir(asl: readonly TQ[], yangi: readonly ResursK[]): TarkibFarq {
  const ishlatildi = new Set<number>();
  const ayni: TarkibFarq['ayni'] = [];
  const yangiFaqat: string[] = [];
  for (const y of yangi) {
    const j = asl.find((a) => !ishlatildi.has(a.id) && birXilNom(a.nom, y.nom).bir_xil);
    if (j) { ishlatildi.add(j.id); ayni.push({ asl_qator_id: j.id, nom: qisqa(j.nom, 70), norma: [j.norma, y.norma ?? null], narx: [j.narx, y.narx ?? null] }); }
    else yangiFaqat.push(qisqa(y.nom, 70));
  }
  const aslFaqat = asl.filter((a) => !ishlatildi.has(a.id)).map((a) => `#${a.id} ${qisqa(a.nom, 60)}`);
  return { juft: ayni.length, ayni_soni: ayni.length, asl_soni: asl.length, yangi_soni: yangi.length, ayni, yangi_faqat: yangiFaqat, asl_faqat: aslFaqat };
}

/** Z-03: asl tarkibdagi, yangi tarkibda aynan mos kelmagan resurslar (asl_faqat) - material (mat/ob) alohida ogohlantiriladi. */
export function qolganMaterialOgoh(asl: readonly TQ[], f: TarkibFarq): string[] {
  const qolgan = new Set(f.asl_faqat.map((x) => Number((/^#(\d+)/.exec(x) ?? [])[1])));
  const qolganQ = asl.filter((a) => qolgan.has(a.id));
  if (!qolganQ.length) return [];
  const mat = qolganQ.filter((a) => a.tur === 'mat' || a.tur === 'ob');
  const out: string[] = [];
  if (mat.length) out.push(`MATERIAL QOLADI: asl ishning ${mat.length} ta materiali/uskunasi yangi ish tarkibida yo'q (${mat.slice(0, 8).map((a) => `#${a.id} ${qisqa(a.nom, 50)}`).join('; ')}) - ular zamenaga O'TMAYDI; kerak bo'lsa \`resurslar\` ga qo'shing yoki zamenadan keyin alohida kiriting.`);
  const boshqa = qolganQ.length - mat.length;
  if (boshqa) out.push(`${boshqa} ta boshqa resurs (mehnat/mexanizm) ham yangi tarkibda yo'q: ${qolganQ.filter((a) => !mat.includes(a)).slice(0, 8).map((a) => `#${a.id}`).join(', ')}.`);
  return out;
}

/** Z-03: asl ish resurslari bo'yicha qaysi biri o'tadi / qaysi biri qoladi (javobda). */
export function tarkibQoladi(f: TarkibFarq) {
  return { otadi: f.ayni.map((x) => ({ asl_qator_id: x.asl_qator_id, nom: x.nom })), qoladi: f.asl_faqat, yangi_faqat: f.yangi_faqat };
}

const farqMatn = (n: TarkibFarq['ayni']) => n.map((x) => `#${x.asl_qator_id} «${x.nom}»: norma ${x.norma[0] ?? '—'} → ${x.norma[1] ?? '—'}, narx ${x.narx[0] ?? '—'} → ${x.narx[1] ?? '—'}`).slice(0, 8).join('; ');

export const zamena = tool({
  nom: 'zamena',
  tavsif: 'ZAMENA (atomar, dry_run STANDART true): asl ISH (bl) yoki RESURS (rs/mat/ob) qatori o\'rniga yangisi. Yangi — `nusxa_qator_id` (smetadagi/boshqa smetadagi mavjud ish yoki resurs: nom, birlik, kod, narx va ish TARKIBI nusxalanadi; `ish_top` bilan toping) '
    + 'YOKI qo\'lda `yangi {nom, birlik, hajm?, kod?, kat?, norma?, narx?}` (+ ish uchun `resurslar`). '
    + 'AVTOMATIK TEKSHIRUV: material/ish BIR XIL bo\'lsa (faqat sarf yoki narx farqi) — RAD «MATERIAL_BIR_XIL» va `norma_ozgartir` / `narx_tuzat` tavsiya (bu zamena emas). '
    + 'Ish zamenasi resurslari BIRGA (resursiz zamena yo\'q); zamena asl qator TAGIDA (texnologik joyida); asl qator o\'zgarmaydi (const), zamena=true va asl bilan bog\'lanadi. '
    + '`akt_id` (F-2 QORALAMA) berilsa — asl hajmi zamenaga O\'TADI: asl (+resurslari) F-2 dan chiqadi (yoki `almashtirish_hajm` bo\'yicha qisman kamayadi), zamena (+resurslari) kiradi; faktni zamena qatoriga yozadi (`fakt_hajm`, standart — aslning F-2 hajmi). '
    + 'Javob: smeta va F-2 summasi OLDIN → KEYIN (server yadrosi), ta\'sirlangan qatorlar, asl qoldig\'i. Haqiqiy yozish — dry_run:false (snapshot + audit). Tasdiqlangan F-2 ga tegilmaydi. `sabab` majburiy.',
  kirish: {
    obyekt_id: obyektIdS, asl_qator_id: z.number().int().positive().describe('almashtiriladigan ish (bl) yoki resurs (rs/mat/ob) qatori'),
    nusxa_qator_id: z.number().int().positive().optional().describe('yangi sifatida nusxalanadigan ish (bl) yoki resurs qatori (smetadagi/boshqa smetadagi)'),
    yangi: z.object({
      nom: z.string().min(1).max(1000).optional(), birlik: z.string().min(1).max(50).optional(), kod: z.string().max(100).optional(), hajm: z.number().positive().optional(), kat: z.enum(KAT).optional(),
      norma: z.number().positive().optional(), narx: z.number().min(0).optional(), narx_manba: z.string().max(40).optional(),
    }).optional().describe('qo\'lda yangi qator; nusxa bilan birga berilsa nusxa maydonlarini bosadi'),
    resurslar: z.array(resursS).max(60).optional().describe('ish zamenasi: yangi ish tarkibi (nusxa tarkibi o\'rniga)'),
    hajm: z.number().positive().optional().describe('yangi ish/resurs hajmi (standart — aslning smeta hajmi; resursda norma bo\'lsa — norma × ish hajmi)'),
    akt_id: z.number().int().positive().optional().describe('F-2 qoralama: asl hajmi zamenaga o\'tkaziladi'),
    fakt_hajm: z.number().positive().optional().describe('zamena bo\'yicha fakt (yangi birlikda). Standart — aslning F-2 dagi hajmi (birlik bir xil bo\'lsa)'),
    sana: sanaS.optional(),
    almashtirish_hajm: z.number().positive().optional().describe('zamenaning TO\'LIQ hajmi aslning (aslning birligida) qancha hajmini almashtiradi (birlik farqli yoki qisman zamena)'),
    sabab: z.string().min(3).max(1000), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    if (a.nusxa_qator_id == null && !a.yangi) throw new Error('Yangi qatorni bering: `nusxa_qator_id` (mavjud ish/resurs — ish_top bilan toping) yoki `yangi {nom, birlik, ...}`.');
    return mu.yozish({ tool: 'zamena', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `#${a.asl_qator_id} ← ${(a.yangi?.nom ?? `nusxa #${a.nusxa_qator_id}`).slice(0, 80)}` }, async (m, ogoh) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const kompaniya = Number(ob.kompaniya_id);

      // 1) asl
      const asl = (await m.query<TQ & { versiya_holat: string | null }>(`select ${TQ_SQL}, versiya_holat from public.t2_qator where id = $1 and obyekt_id = $2`, [a.asl_qator_id, a.obyekt_id])).rows.map((r) => ({ ...raqamQ(r), versiya_holat: r.versiya_holat }))[0];
      if (!asl) throw new Error(`asl qator #${a.asl_qator_id} bu obyektda yo'q`);
      if ((asl.versiya_holat ?? 'faol') !== 'faol') throw new Error(`asl qator #${asl.id} faol versiyada emas (${asl.versiya_holat}) — joriy versiya qatorini almashtiring`);
      if (!['bl', ...RESURS].includes(asl.tur)) throw new Error(`asl qator ish (bl) yoki resurs (rs/mat/ob) bo'lsin, bu — ${asl.tur}`);
      const rejim: 'ish' | 'resurs' = asl.tur === 'bl' ? 'ish' : 'resurs';
      if (asl.zamena || asl.replaces_line_id != null) ogoh.push(`asl qator #${asl.id} o'zi zamena (asl: #${asl.replaces_line_id ?? '?'}) — zamenaning zamenasi; odatda asl smeta qatorining o'zini almashtiring.`);
      const oldingiZamena = (await m.query<{ id: number }>("select id from public.t2_qator where replaces_line_id = $1 and coalesce(versiya_holat, 'faol') = 'faol' limit 5", [asl.id])).rows.map((r) => Number(r.id));
      if (oldingiZamena.length) ogoh.push(`bu qatorning zamenasi allaqachon bor (#${oldingiZamena.join(', #')}); server shu kod/birlik/nom bo'lsa mavjudini qayta ishlatadi.`);
      const daraxt = await daraxtOl(m, a.obyekt_id);
      const aslBolalar = rejim === 'ish' ? await bolalarOl(m, asl.id) : [];
      const aslOta = asl.ota_id == null ? null : daraxt.find((x) => x.id === asl.ota_id) ?? null;
      if (rejim === 'resurs' && (!aslOta || aslOta.tur !== 'bl')) throw new Error(`resurs #${asl.id} ish (bl) ostida emas — resurs zamenasi faqat ish ichida.`);

      // 2) yangi (nusxa + qo'lda)
      let nusxa: (TQ & { kompaniya_id: number | null }) | null = null;
      if (a.nusxa_qator_id != null) {
        const s = (await m.query<TQ & { kompaniya_id: number | null }>(`select q.${TQ_SQL.split(', ').join(', q.')}, o.kompaniya_id from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id where q.id = $1`, [a.nusxa_qator_id])).rows[0];
        if (!s) throw new Error(`nusxa #${a.nusxa_qator_id} topilmadi`);
        if (s.kompaniya_id != null && Number(s.kompaniya_id) !== kompaniya) throw new Error(`nusxa #${a.nusxa_qator_id} boshqa kompaniyada.`);
        nusxa = { ...raqamQ(s), kompaniya_id: s.kompaniya_id };
        if (rejim === 'ish' && nusxa.tur !== 'bl') throw new Error(`nusxa #${nusxa.id} ish (bl) emas (${nusxa.tur}) — ish zamenasi uchun ish nusxasi kerak.`);
        if (rejim === 'resurs' && !RESURS.includes(nusxa.tur)) throw new Error(`nusxa #${nusxa.id} resurs (rs/mat/ob) emas (${nusxa.tur}) — resurs zamenasi uchun resurs nusxasi kerak.`);
        if (nusxa.id === asl.id) throw new Error('nusxa asl qatorning o\'zi — bu zamena emas.');
        if (nusxa.obyekt_id !== a.obyekt_id) ogoh.push(`nusxa boshqa obyektdan (#${nusxa.obyekt_id}): narxlar o'sha smetadan — kerak bo'lsa narx_tuzat bilan tekshiring.`);
      }
      const yn = a.yangi ?? {};
      const nom = yn.nom ?? nusxa?.nom ?? undefined; const birlik = yn.birlik ?? nusxa?.birlik ?? undefined; const kod = yn.kod ?? nusxa?.kod ?? undefined;
      if (!nom || !birlik) throw new Error('yangi nom/birlik aniqlanmadi: `yangi.nom` va `yangi.birlik` bering yoki `nusxa_qator_id`.');
      const sameBirlik = (asl.birlik ?? '').trim().toLowerCase() === birlik.trim().toLowerCase();
      const ishHajm = a.hajm ?? yn.hajm ?? asl.hajm ?? null; // ish uchun smeta hajmi (resursda — norma × ish hajmi yoki aniq hajm)

      // 3) BIR XIL tekshiruvi (material o'sha bo'lsa — zamena emas)
      const nomFarq = birXilNom(asl.nom, nom);
      let resurslar: ResursK[] = [];
      let tarkibF: TarkibFarq | null = null;
      if (rejim === 'resurs') {
        const yNorma = yn.norma ?? (nusxa?.norma != null && nusxa.norma > 0 ? nusxa.norma : undefined);
        const yNarx = yn.narx ?? (nusxa?.narx != null ? nusxa.narx : undefined);
        const yKat = yn.kat ?? ((KAT as readonly string[]).includes(nusxa?.kat ?? '') ? (nusxa!.kat as typeof KAT[number]) : undefined);
        if (nomFarq.bir_xil || (kod && asl.kod && kod.trim().toUpperCase() === asl.kod.trim().toUpperCase() && nomFarq.oxshashlik >= 0.7)) {
          const normaFarq = yNorma != null && asl.norma != null && Math.abs(yNorma - asl.norma) > EPS;
          const narxFarq = yNarx != null && asl.narx != null && Math.abs(yNarx - asl.narx) > EPS;
          const tavsiya = [
            ...(normaFarq || (yNorma != null && asl.norma == null) ? [`norma farqi (${asl.norma ?? '—'} → ${yNorma}): norma_ozgartir {ish_qator_id: ${asl.ota_id}, resurslar: [{qator_id: ${asl.id}, norma: ${yNorma}}]}`] : []),
            ...(narxFarq || (yNarx != null && asl.narx == null) ? [`narx farqi (${asl.narx ?? '—'} → ${yNarx}): narx_tuzat {qator_id: ${asl.id}, narx: ${yNarx}}`] : []),
          ];
          throw new Error(`MATERIAL_BIR_XIL — «${qisqa(asl.nom, 80)}» va «${qisqa(nom, 80)}» bir xil material (o'xshashlik ${nomFarq.oxshashlik}). Material o'sha bo'lsa bu ZAMENA EMAS: faqat sarf (norma) yoki narx tuzatiladi. `
            + (tavsiya.length ? `Tavsiya: ${tavsiya.join(' | ')}.` : 'Norma ham, narx ham farq qilmaydi — hech narsa o\'zgartirish kerak emas. Boshqa material nazarda tutilgan bo\'lsa — marka/o\'lchamni nomda aniq yozing.'));
        }
        if (nomFarq.oxshashlik >= 0.6) ogoh.push(`yangi va asl resurs nomi o'xshash (${nomFarq.oxshashlik}; farq: ${nomFarq.farq.slice(0, 5).join(', ')}) — haqiqatan boshqa material ekanini tekshiring.`);
        if (!sameBirlik) ogoh.push(`birlik farqli (${asl.birlik} → ${birlik}): zamena aslning qancha hajmini qoplashini \`almashtirish_hajm\` (aslning birligida) bilan bering; bo'lmasa asl zamenaning bajarilgan ulushida yopiladi.`);
        // hajm: norma bo'lsa server norma × ish hajmi; bo'lmasa aniq hajm (standart — aslning hajmi, birlik bir xil bo'lsa)
        const norma = yNorma ?? (asl.norma != null && asl.norma > 0 && sameBirlik && a.hajm == null && yn.hajm == null ? asl.norma : undefined);
        const hajm = norma != null ? undefined : (a.hajm ?? yn.hajm ?? (sameBirlik ? asl.hajm ?? undefined : undefined));
        if (norma == null && (hajm == null || hajm <= 0)) throw new Error('resurs zamenasi: `yangi.norma` (ish birligiga) yoki `hajm` kerak (birlik farqli bo\'lsa aslning hajmi o\'tmaydi).');
        const kat = yKat ?? ((KAT as readonly string[]).includes(asl.kat ?? '') ? (asl.kat as typeof KAT[number]) : undefined);
        resurslar = [{ nom, birlik, ...(kat ? { kat } : {}),...(norma != null ? { norma } : { hajm }), ...(yNarx != null ? { narx: yNarx, narx_manba: yn.narx_manba ?? (nusxa ? 'smeta_nusxa' : 'qolda') } : {}), ...(kod ? { kod } : {}) }];
        if (yNarx == null) ogoh.push('yangi resurs narxi berilmadi — narxsiz qoladi (narx_tuzat bilan qo\'ying).');
      } else {
        if (ishHajm == null || ishHajm <= 0) throw new Error('ish zamenasi: `hajm` kerak (aslning smeta hajmi yo\'q).');
        if (a.resurslar?.length) resurslar = a.resurslar;
        else if (nusxa) resurslar = resursNusxa(await bolalarOl(m, nusxa.id), nusxa.hajm, ishHajm, ogoh);
        if (!resurslar.length) throw new Error('ish zamenasi RESURSLARI BILAN birga: `resurslar` yoki tarkibli `nusxa_qator_id` bering (resursiz ish zamenasi yozilmaydi — ish summasi resurslardan).');
        for (const [i, r] of resurslar.entries()) if (r.norma == null && (r.hajm == null || r.hajm <= 0)) throw new Error(`resurs ${i + 1}: norma yoki hajm kerak`);
        const f = tarkibSolishtir(aslBolalar, resurslar);
        tarkibF = f;
        // Z-03: asl ishning resursi yangi tarkibda yo'q bo'lsa jimgina yo'qolmasin - qoladigan resurslar (ayniqsa material) ro'yxati aytiladi.
        for (const x of qolganMaterialOgoh(aslBolalar, f)) ogoh.push(x);
        if (asl.ota_id != null && asl.tartib != null) {
          const yonida = (await m.query<{ id: number; nom: string | null }>("select id, nom from public.t2_qator where ota_id = $1 and tur in ('mat', 'ob') and coalesce(versiya_holat, 'faol') = 'faol' and tartib > $2 and tartib < coalesce((select min(c.tartib) from public.t2_qator c where c.ota_id = $1 and c.tur = 'bl' and c.tartib > $2), 1e18) order by tartib limit 10", [asl.ota_id, asl.tartib])).rows;
          if (yonida.length) ogoh.push(`ASL ISH YONIDA ALOHIDA MATERIAL BOR (ish tarkibida emas): ${yonida.map((x) => `#${x.id} ${qisqa(x.nom, 50)}`).join('; ')} - zamenaga O'TMAYDI; kerak bo'lsa shu material uchun alohida zamena/narx belgilang.`);
        }
        const tarkibAyni = aslBolalar.length > 0 && f.ayni_soni === f.asl_soni && f.ayni_soni === f.yangi_soni;
        if (tarkibAyni) {
          throw new Error(`MATERIAL_BIR_XIL — yangi ish tarkibi asl ish tarkibi bilan AYNAN bir xil materiallar (${f.ayni_soni} ta). Material o'sha bo'lsa bu ZAMENA EMAS: sarf farqi — norma_ozgartir {ish_qator_id: ${asl.id}, resurslar: [...]}; narx farqi — narx_tuzat. `
            + `Farqlar: ${farqMatn(f.ayni) || '—'}.`);
        }
        if (f.ayni_soni > 0) ogoh.push(`${f.ayni_soni} ta resurs asl bilan bir xil material (${farqMatn(f.ayni)}) — ular yangi ish tarkibida o'z normasi bilan; sarf farqi bo'lsa norma_ozgartir ham mumkin edi. Haqiqatan ish BOSHQA bo'lsa zamena to'g'ri.`);
        if (nomFarq.bir_xil && f.ayni_soni < f.asl_soni) ogoh.push('ish nomi bir xil, lekin tarkibi farqli — tarkib almashishi zamenaga yaroqli (ish o\'zgargan, material emas).');
        if (!sameBirlik) ogoh.push(`ish birligi farqli (${asl.birlik} → ${birlik}): \`almashtirish_hajm\` (aslning birligida) bilan qoplashni bering.`);
        // «smeta normasi avval»: smetada shu ishning o'zi bormi
        const q = sorovTayyorla(nom);
        const cand = await m.query<{ id: number; kod: string | null; nom: string | null }>(`select id, kod, nom from public.t2_qator where obyekt_id = $1 and tur = 'bl' and coalesce(versiya_holat, 'faol') = 'faol' and id <> $2 and ${andozaShart('nom', 'kod', '$3')} limit 1500`, [a.obyekt_id, asl.id, likeAndozalar(q)]);
        const yaqin = cand.rows.map((r) => ({ r, b: baholash(q, r.kod, r.nom) })).filter((x) => x.b && x.b.ball >= 88 && birXilNom(x.r.nom, nom).oxshashlik >= 0.8).sort((x, y) => (y.b?.ball ?? 0) - (x.b?.ball ?? 0)).slice(0, 3);
        if (yaqin.length) ogoh.push(`SMETADA O'XSHASH ISH BOR (avval mavjud smeta normasi): ${yaqin.map((x) => `#${x.r.id} «${qisqa(x.r.nom, 60)}»`).join('; ')} — zamena emas, o'sha qatordan foydalanish mumkinmi, tekshiring.`);
      }

      // 4) F-2 qoralama: asl hajmi
      let aktInfo: { akt: Awaited<ReturnType<typeof aktOl>>; oldin: Awaited<ReturnType<typeof aktSummaServer>>; aslIdlar: number[]; aslF2: number; aktQ: Awaited<ReturnType<typeof aktQatorlari>> } | null = null;
      let faktHajm = a.fakt_hajm ?? null;
      let ulush = 1;
      if (a.akt_id != null) {
        const akt = await aktOl(m, a.akt_id);
        qoralamaTekshir(akt);
        if (akt.obyekt_id !== a.obyekt_id) throw new Error(`akt #${akt.id} boshqa obyektniki.`);
        const aktQ = await aktQatorlari(m, akt.id);
        const aslIdlar = [...avlodlar(daraxt, asl.id)];
        const bor = aktQ.filter((x) => x.qator_id === asl.id);
        const aslF2 = bor.reduce((s, x) => s + (x.certified_quantity ?? x.hajm ?? 0), 0);
        if (!bor.length || Math.abs(aslF2) < EPS) throw new Error(`asl qator #${asl.id} F-2 #${akt.id} qoralamasida yo'q — F-2 ga o'tkazish uchun avval u F-2 da bo'lishi kerak (akt_id ni olib tashlang yoki to'g'ri aktni bering).`);
        if (aslF2 < 0) throw new Error(`asl qator F-2 da manfiy hajm (${aslF2}) — minus qatorni almashtirib bo'lmaydi.`);
        const qoplash = a.almashtirish_hajm ?? (sameBirlik ? (faktHajm ?? aslF2) : aslF2);
        ulush = Math.min(1, qoplash / aslF2);
        if (faktHajm == null) {
          if (sameBirlik) faktHajm = y6(aslF2 * ulush);
          else throw new Error(`birlik farqli (${asl.birlik} → ${birlik}): zamena faktini \`fakt_hajm\` (${birlik}da) bilan bering.`);
        }
        aktInfo = { akt, oldin: await aktSummaServer(m, akt.id, aktor), aslIdlar, aslF2, aktQ };
      } else {
        const f2lar = (await m.query<{ akt_id: number; holat: string | null }>(`select distinct aq.akt_id, a.holat from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id where aq.qator_id = any($1::bigint[]) and a.tur = 'f2' and a.holat <> 'bekor'`, [[...avlodlar(daraxt, asl.id)]])).rows;
        if (f2lar.length) ogoh.push(`asl qator F-2 da: ${f2lar.map((x) => `#${x.akt_id} (${x.holat})`).join(', ')} — \`akt_id\` bermasangiz F-2 o'zgarmaydi (asl hajmi zamenaga o'tmaydi).`);
        if (a.fakt_hajm != null) ogoh.push('akt_id berilmagan: fakt_hajm zamena qatoriga fakt sifatida yoziladi, F-2 ga o\'tkazilmaydi.');
      }

      // 5) server chaqiruvi (dry_run — ROLLBACK)
      const oldinSmeta = await smetaSummaServer(m, a.obyekt_id);
      const holatOl = async () => (await m.query<{ qoldiq_hajm: number | null; almashtirilgan_hajm: number | null; smeta_hajm: number | null }>('select qoldiq_hajm, almashtirilgan_hajm, smeta_hajm from public.t2_qator_holat where qator_id = $1', [asl.id])).rows[0] ?? null;
      const aslOldin = await holatOl();
      const versiya = rejim === 'ish' && asl.ota_id != null ? Number((await m.query<{ versiya: number }>('select versiya from public.t2_qator where id = $1', [asl.ota_id])).rows[0]?.versiya ?? 0) : null;
      const ishArg = rejim === 'ish' ? { nom, birlik, hajm: ishHajm, ...(kod ? { kod } : {}) } : null;
      const res = await rpcOk(m, 't2_ish_abc_saqla_v1', {
        p_actor_id: aktor, p_kompaniya_id: kompaniya, p_obyekt_id: a.obyekt_id, p_command: rejim === 'ish' ? 'replacement' : 'resurs_zamena',
        p_ota_qator_id: rejim === 'ish' ? asl.ota_id : null, p_almashtirilayotgan_qator_id: asl.id, p_ish: ishArg, p_resurslar: resurslar,
        p_fakt_hajm: rejim === 'ish' ? faktHajm : null, p_sana: a.sana ?? null, p_sabab: a.sabab, p_operation_id: uuidHosila(asos, 'zamena'), p_kutilgan_versiya: versiya,
      }, aktor);
      const yangiId = res.qator_id == null ? null : Number(res.qator_id);
      if (yangiId == null) throw new Error('t2_ish_abc_saqla_v1: qator_id qaytmadi');
      const resIds = (Array.isArray(res.resurs_ids) ? res.resurs_ids : Array.isArray(res.resurs_idlar) ? res.resurs_idlar : []).map(Number);
      if (a.almashtirish_hajm != null) {
        await rpcOk(m, 't2_zamena_almashtirish_belgila_v1', { p_actor_id: aktor, p_kompaniya_id: kompaniya, p_qator_id: yangiId, p_hajm: a.almashtirish_hajm }, aktor);
      }

      // 6) joylashuv: asl qator TAGIDA (asl daraxtining oxirgi tartibidan keyin)
      const anchor = (await m.query<{ t: number | null }>('select max(tartib) as t from public.t2_qator where id = any($1::bigint[])', [[...avlodlar(daraxt, asl.id)]])).rows[0]?.t;
      let joylashdi = false;
      if (anchor != null) {
        await m.query('update public.t2_qator set tartib = $1 where id = any($2::bigint[]) and obyekt_id = $3', [Number(anchor), [yangiId, ...resIds], a.obyekt_id]);
        joylashdi = true;
      } else ogoh.push('asl qator tartibi aniqlanmadi — zamena joyi (tartib) o\'zgarmadi.');
      const yangiTur = (await m.query<{ tur: string }>('select tur from public.t2_qator where id = $1', [yangiId])).rows[0]?.tur ?? null;

      // 7) F-2 qoralama: asl → zamena (bitta server chaqiruvi)
      let f2: Record<string, unknown> | undefined;
      if (aktInfo) {
        const { akt, oldin, aslIdlar, aslF2, aktQ } = aktInfo;
        if (rejim === 'resurs' && yangiId != null && faktHajm != null) {
          if (yangiTur === 'rs') {
            ogoh.push(`fakt_hajm (${faktHajm}) e'tiborga olinmadi: norma asosidagi resurs (rs) fakti ota ish (bl) orqali hisoblanadi; faqat mustaqil material/uskuna (mat/ob) ga to'g'ridan fakt yoziladi.`);
          } else {
            await faktYozOk(m, {
              p_obyekt_id: a.obyekt_id, p_sana: a.sana ?? new Date().toISOString().slice(0, 10), p_qatorlar: [{ qator_id: yangiId, hajm: faktHajm }], p_actor_id: aktor,
              p_operation_id: uuidHosila(asos, 'fakt'), p_izoh: `zamena: ${a.sabab}`.slice(0, 500), p_raqam: null, p_actor_label: `mcp:actor:${aktor}`,
            }, aktor);
          }
        }
        const nomzod = [yangiId, ...resIds];
        const mumkin = new Set((await mumkinOl(m, a.obyekt_id, nomzod)).rows.map((r) => r.qator_id));
        const qosh = nomzod.filter((x) => mumkin.has(x));
        const otmadi = nomzod.filter((x) => !mumkin.has(x));
        if (!mumkin.has(yangiId)) {
          ogoh.push(`ZAMENA F-2 ga O'TMADI: yangi qatorda fakt qoldig'i yo'q (fakt_hajm ni tekshiring). F-2 #${akt.id} o'zgarmadi, asl qator F-2 da qoldi.`);
          f2 = { akt_id: akt.id, otdi: false };
        } else {
          if (otmadi.length) ogoh.push(`F-2 ga fakt qoldig'i yo'q zamena resurslari o'tmadi: ${otmadi.join(', ')}`);
          const aktdagi = new Map(aktQ.map((x) => [x.qator_id, x]));
          const aslF2Idlar = aslIdlar.filter((x) => aktdagi.has(x));
          const toliq = ulush >= 1 - 1e-9;
          // transport (t·km) qatori asl materialga bog'langan bo'lsa u ham F-2 dan chiqadi — zamena materialiga transport o'zingiz belgilanadi
          const tkm = (await m.query<{ id: number }>("select id from public.t2_qator where id = any($1::bigint[]) and upper(coalesce(kod, '')) like 'Т·КМ%'", [aslF2Idlar])).rows.map((r) => Number(r.id));
          if (tkm.length) ogoh.push(`asl bilan t·km transport qatori(lari) (${tkm.join(', ')}) ham ${toliq ? 'F-2 dan chiqdi' : 'ulush bo\'yicha kamayadi'}; zamena materiali uchun transportni transport_belgila / transport_tekshir bilan tekshiring (tkm usuli ikki marta olinmasin).`);
          const ozgartir = toliq ? undefined : aslF2Idlar.map((x) => { const q = aktdagi.get(x)!; return { qator_id: x, hajm: y6((q.certified_quantity ?? q.hajm ?? 0) * (1 - ulush)) }; });
          const r = await f2TahrirYadro(m, aktor, {
            akt_id: akt.id, ...(toliq ? { olib_tashla: aslF2Idlar } : { ozgartir }), qosh_mumkindan: qosh, operation_id: uuidHosila(asos, 'f2'),
          });
          const keyin = await aktSummaServer(m, akt.id, aktor);
          f2 = {
            akt_id: akt.id, otdi: true, rejim: toliq ? 'asl_toliq_zamenaga' : 'asl_qisman_zamenaga', asl_f2_hajm_oldin: y6(aslF2), ...(toliq ? {} : { asl_f2_hajm_keyin: y6(aslF2 * (1 - ulush)) }), zamena_f2_hajm: faktHajm,
            asl_f2_dan_chiqdi: toliq ? aslF2Idlar.length : 0, zamena_f2_ga_qoshildi: qosh.length, qator_soni: { oldin: r.oldin.qatorlar, keyin: r.keyin.qatorlar }, f2_summa: farqQur(oldin, keyin),
          };
        }
      }

      const aslKeyin = await holatOl();
      const keyinSmeta = await smetaSummaServer(m, a.obyekt_id);
      return {
        rejim, asl: { qator_id: asl.id, tur: asl.tur, kod: asl.kod, nom: qisqa(asl.nom, 70), birlik: asl.birlik, hajm: asl.hajm }, yangi: { qator_id: yangiId, tur: yangiTur, nom: qisqa(nom, 80), birlik, ...(rejim === 'ish' ? { hajm: ishHajm } : {}), ...(kod ? { kod } : {}) },
        resurs_ids: resIds, ...(nusxa ? { nusxa: { qator_id: nusxa.id, nom: qisqa(nusxa.nom, 60) } } : {}), ...(res.qayta_ishlatildi || res.takror ? { qayta_ishlatildi: true } : {}),
        tekshiruv: { material_bir_xil: false, nom_oxshashlik: nomFarq.oxshashlik, ...(rejim === 'ish' ? { resurs_soni: resurslar.length } : {}) },
        joylashuv: { asl_tagida: joylashdi, asl_ota_id: asl.ota_id, bolim: aslOta ? qisqa(aslOta.nom, 60) : null },
        ...(tarkibF ? { tarkib: tarkibQoladi(tarkibF) } : {}),
        asl_holat: { oldin: aslOldin, keyin: aslKeyin }, smeta_summa: farqQur(oldinSmeta, keyinSmeta), ...(f2 ? { f2 } : {}),
        tasirlangan_qatorlar: [asl.id, yangiId, ...resIds], change_id: res.change_id ?? null,
        eslatma: `Asl qator #${asl.id} o'zgarmadi (const). Smeta summasi: zamena qo'shiladi, asl qoldig'i «almashtirilgan» qatlam orqali kamayadi (F-2/fakt kelgan sari).`,
      };
    });
  },
});

export const ZAMENA_TOOLLAR = [zamena];
