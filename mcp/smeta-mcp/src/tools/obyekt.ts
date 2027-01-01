/**
 * Obyekt, qator, F2 va pereraschet o'qishlari. Hisob frontend sof mantig'idan (bolimSummalari, jurnalQur, pereraschetYagona,
 * ustamaliHisobla) — UI ko'rsatadigan raqamlar bilan bir xil. Pul: NDS siz; ustamasiz + ustamali (NDS alohida).
 */
import { z } from 'zod';
import { byudjetBilan, savepoint } from '../db';
import { bolimSummalari, bosKatKesim, jurnalQur, katKesimgaQosh, pereraschetYagona, YAGONA_HOLAT_USTUNLAR, YAGONA_QATOR_USTUNLAR, type BolimSumma, type JurnalHolat, type PNatijaQator } from '../frontend';
import { pul, qatorTozala, sahifala, son, summaJuft } from '../format';
import { holatlarOl, kesimJami, obyektBormi, qatorlarOl, serverPaket, ustamaOl, type HolatRow, type QatorRow, type Ustama } from '../malumot';
import { sozMuqobil } from '../qidiruv';
import { obyektIdS, tool } from '../tool';
import { bolimlarHolati, DARAJA, farqSom, obyektSolishtir } from '../yagona-raqam';

type T2QatorFE = Parameters<typeof jurnalQur>[0][number];
const fe = (rows: QatorRow[]) => rows as unknown as T2QatorFE[];
const holatFe = (h: HolatRow[]) => h as unknown as JurnalHolat[];

export const obyektlar = tool({
  nom: 'obyektlar',
  tavsif: 'Obyektlar ro\'yxati (t2_obyekt + t2_obyekt_jami): id, nom, kompaniya, holat, loyiha, qator soni, smeta jami (ustamasiz, NDS siz). namuna=true — uydirma namuna obyekt: jamiga QO\'SHILMAYDI.',
  kirish: { kompaniya_id: z.number().int().positive().optional(), qidir: z.string().optional(), limit: z.number().int().positive().max(2000).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const r = await m.query(`select o.id, o.nom, o.kompaniya_id, k.nom as kompaniya, o.holat, o.namuna, o.loyiha_id, j.qator_soni, j.jami as smeta_jami_ustamasiz, j.narxsiz
                               from public.t2_obyekt o left join public.t2_kompaniya k on k.id = o.kompaniya_id left join public.t2_obyekt_jami j on j.id = o.id
                              where ($1::bigint is null or o.kompaniya_id = $1) and ($2::text is null or o.nom ilike '%'||$2||'%')
                                and ($4::bigint[] is null or o.kompaniya_id = any($4::bigint[]))
                              order by o.kompaniya_id, o.id limit $3`, [a.kompaniya_id ?? null, a.qidir ?? null, a.limit ?? 500, mu.kompaniyaDoira]);
    return { soni: r.rows.length, obyektlar: r.rows.map(qatorTozala) };
  }),
});

function juftlar(b: BolimSumma | undefined, u: Ustama) {
  if (!b) return null;
  const j = (k: BolimSumma['smeta']) => summaJuft(k.ustamasiz ?? kesimJami(k.kesim), u.hisobla(k.kesim));
  // qoshimcha — qo'shimcha/zamena ishlar smetasi («smeta» ga kirmaydi; Nakopitelniy smeta = smeta + qoshimcha).
  return { smeta: j(b.smeta), qoshimcha: b.qoshimcha ? j(b.qoshimcha) : null, f2: j(b.f2), fakt: j(b.fakt), qoldiq: j(b.qoldiq) };
}

/** Yadro paketi — juftlar() bilan bir xil shaklda; nds yadroning o'z QQS qiymati (qayta hisob yo'q). */
function yadroJuft(y: NonNullable<Awaited<ReturnType<typeof serverPaket>>>) {
  const nds = farqSom(y.qqs_bilan, y.ustamali);
  return { ustamasiz: y.ustamasiz, ustamali: y.ustamali, nds, matn: `${pul(y.ustamasiz) ?? '—'} / ustamali ${pul(y.ustamali) ?? '—'}${nds != null ? ` (+NDS ${pul(nds)})` : ''}` };
}

/** obyekt_holat umumiy statement_timeout (26 000 qatorli obyektda qator+holat+yadro+nakopitelniy 12-25 s). */
const OBYEKT_HOLAT_TIMEOUT_MS = 30_000;

export const obyektHolat = tool({
  nom: 'obyekt_holat',
  tavsif: 'Obyekt holati bo\'lim (rz) daraxti bo\'yicha: smeta / fakt / F2 / qoldiq / almashtirilgan — har biri ustamasiz va ustamali (ИТОГО-4, NDS siz; NDS alohida), '
    + 'bajarilish ulushi, ish soni. Manba: t2_qator + t2_qator_holat (frontend bolimSummalari/jurnalQur bilan bir xil) va Nakopitelniy jami (t2_nakopitelniy_v2) solishtirish uchun. '
    + '`daraja` — ildiz/`bolim_id` dan necha daraja pastgacha (standart 1; 0 — bo\'limlar so\'ralmagan, `bolimlar_holati` da yoziladi). '
    + 'Obyekt jami smeta/F2/fakt — BITTA raqam: `jami` va `yadro_jami` bir manbadan (_t2_summa_paket_v1, har akt o\'z podvali bilan). Bo\'lim daraxti yig\'indisi (obyektning bitta podvali) — `daraxt_jami`, faqat `solishtirish` uchun (farq va sababi).',
  kirish: {
    obyekt_id: obyektIdS, daraja: z.number().int().min(0).max(10).optional(), bolim_id: z.number().int().positive().optional(),
    nakopitelniy: z.boolean().optional().describe('false — Nakopitelniy jami o\'qilmaydi (katta obyektda eng og\'ir qism: 4–11 s)'),
    timeout_ms: z.number().int().min(1000).max(30000).optional().describe('umumiy vaqt chegarasi, ms (standart 30000: 26 000 qatorli obyektda qator + holat + yadro + nakopitelniy 15 s dan oshadi)'),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const ob = await obyektBormi(m, a.obyekt_id);
    const [rows, states] = await Promise.all([qatorlarOl(m, a.obyekt_id), holatlarOl(m, a.obyekt_id)]);
    const u = await ustamaOl(m, a.obyekt_id, mu.aktorId);
    // Svod yaxlit bo'limlariga ustama YO'Q (UI: FaktJurnal/IshVaraq `bolimSummalari(..., svodYaxlit)` bilan bir xil) — oldin bu yerda uzatilmagan edi
    // va ОБ qatorli svod bo'limiga (Stella bronza) ustama qo'shilib jami server/kesh dan oshib ketardi.
    const sum = bolimSummalari(fe(rows), holatFe(states), undefined, u.svod ?? null);
    // Yagona yadro (SQL _t2_summa_paket_v1) — kesh va ekran jami shu; yuqoridagi daraxt jami u bilan tiyingacha mos bo'lishi kerak.
    const yadro = { smeta: await serverPaket(m, a.obyekt_id, 'smeta'), f2: await serverPaket(m, a.obyekt_id, 'f2'), fakt: await serverPaket(m, a.obyekt_id, 'fakt') };
    const { bolimlar } = jurnalQur(fe(rows), holatFe(states));
    // Almashtirilgan (zamena qoplagan) summa — bo'limlar bo'yicha (bolimSummalari da yo'q ko'rsatkich).
    const byId = new Map(rows.map((r) => [r.id, r]));
    const holat = new Map(states.map((s) => [s.qator_id, s]));
    const alm = new Map<number, ReturnType<typeof bosKatKesim>>();
    for (const r of rows) {
      if (!['rs', 'mat', 'ob'].includes(r.tur ?? '')) continue;
      const v = son(holat.get(r.id)?.almashtirilgan_summa);
      if (v == null || v === 0) continue;
      const ids = [0];
      let p = r.ota_id != null ? byId.get(r.ota_id) : undefined; let n = 0;
      while (p && n++ < 60) { if (p.tur === 'rz') ids.push(p.id); p = p.ota_id != null ? byId.get(p.ota_id) : undefined; }
      for (const id of ids) { const k = alm.get(id) ?? bosKatKesim(); katKesimgaQosh(k, r.kat, v); alm.set(id, k); }
    }
    const almJuft = (id: number) => { const k = alm.get(id); return k ? summaJuft(kesimJami(k), u.hisobla(k)) : null; };
    const ildiz = a.bolim_id ?? null;
    const dar = a.daraja ?? 1;
    const chuqur = new Map<number | null, number>([[ildiz, 0]]);
    const tanlangan = [] as Array<{ id: number; nom: string; daraja: number; ulush: number | null; ishSoni: number; tugaganSoni: number }>;
    for (const b of bolimlar) {
      const ota = b.otaId ?? null;
      if (b.id === ildiz) continue;
      if (!chuqur.has(ota)) continue;
      const d = chuqur.get(ota)! + 1;
      chuqur.set(b.id, d);
      if (d <= dar) tanlangan.push({ id: b.id, nom: b.nom, daraja: d, ulush: b.ulush, ishSoni: b.ishSoni, tugaganSoni: b.tugaganSoni });
    }
    let nak: unknown;
    if (a.nakopitelniy !== false && mu.aktorId != null) {
      // Nakopitelniy jami — eng og'ir qism (katta obyektda sovuq keshda ≈11 s): alohida byudjet; oshsa butun javob yiqilmaydi.
      const jami = Math.min(a.timeout_ms ?? OBYEKT_HOLAT_TIMEOUT_MS, 30000);
      const b = await byudjetBilan(m, 'obyekt_holat_nak', Math.max(5000, jami - 8000), jami, () =>
        m.query<{ n: { ok?: boolean; jami?: unknown; code?: string } }>('select public.t2_kesh_nakopitelniy_v1(p_obyekt_id => $1::bigint, p_actor_id => $2::bigint, p_davr => null, p_limit => 1, p_faqat_faol => true, p_offset => 0) as n', [a.obyekt_id, mu.aktorId]));
      if (b.ok) nak = b.natija.rows[0]?.n?.ok ? b.natija.rows[0].n.jami : { xato: b.natija.rows[0]?.n?.code ?? 'o\'qilmadi' };
      else nak = { xato: b.vaqtOshdi ? 'VAQT_OSHDI' : 'o\'qilmadi', maslahat: b.vaqtOshdi ? 'Nakopitelniy jami katta obyektda og\'ir — alohida `nakopitelniy` tooli bilan (davr bo\'yicha) so\'rang yoki qayta urinib ko\'ring (ikkinchi urinish keshdan tezroq).' : String((b.xato as { message?: string })?.message ?? b.xato).slice(0, 200) };
    }
    const ildizKalit = ildiz ?? 0;
    const ildizB = ildiz != null ? bolimlar.find((b) => b.id === ildiz) : null;
    if (ildiz != null && !ildizB) throw new Error(`Bo'lim #${ildiz} bu obyektda topilmadi (rz bo'lishi kerak).`);
    const ildizJuft = juftlar(sum.get(ildizKalit), u);
    // Bitta savol — bitta raqam: butun obyekt smeta/F2/fakt jami YADRODAN. Daraxt F-2 ga obyektning bitta podvalini qo'llaydi, yadro esa har aktning
    // o'z podvalini — ustamali jami farq qilardi. Yadro o'qilmasa daraxt qoladi (manbasi yoziladi). Bo'lim so'ralsa yadro kesimi yo'q — daraxt.
    const yadrodan = ildiz == null ? (['smeta', 'f2', 'fakt'] as const).filter((k) => yadro[k] != null) : [];
    const rasmiyJuft = Object.fromEntries(yadrodan.map((k) => [k, yadroJuft(yadro[k]!)]));
    // R-04: F-2 bor, fakt summasi noma'lum barg qatorlar — «fakt − F-2» ularda noma'lum (0 deb ayirilmaydi).
    const faktNomalum = states.filter((s) => ['rs', 'mat', 'ob'].includes(s.tur ?? '') && s.fakt_summa == null && s.f2_summa != null).length;
    return {
      obyekt: ob, ustama: u.holat === 'tayyor' ? (u.izoh ?? 'standart kaskad') : u.izoh,
      qatorlar_soni: rows.length,
      [ildiz != null ? 'bolim' : 'jami']: { ...(ildizB ? { id: ildizB.id, nom: ildizB.nom, ulush: ildizB.ulush } : {}), ...ildizJuft, ...rasmiyJuft, almashtirilgan: almJuft(ildizKalit),
        manba: yadrodan.length ? `yadro:_t2_summa_paket_v1 (${yadrodan.join(', ')}) — yadro_jami bilan bir xil; qolgan maydonlar — bo'lim daraxti (daraxt_jami)` : 'daraxt: bolimSummalari (t2_qator_holat, faol smeta) — yadro bu kesimni bermadi',
        qoldiq_izoh: 'qoldiq — daraxt: smeta − F-2 qator bo\'yicha (ustamasiz kesim); yadroda alohida qoldiq o\'lchovi yo\'q' },
      ...(yadrodan.length ? { daraxt_jami: { smeta: ildizJuft?.smeta ?? null, f2: ildizJuft?.f2 ?? null, fakt: ildizJuft?.fakt ?? null, manba: 'daraxt: bolimSummalari, obyektning bitta podvali — bo\'limlar yig\'indisi; javob sifatida keltirilmaydi' } } : {}),
      bolimlar: tanlangan.map((b) => ({ ...b, ...juftlar(sum.get(b.id), u), almashtirilgan: almJuft(b.id) })),
      bolimlar_holati: bolimlarHolati(dar, tanlangan.length, bolimlar.filter((b) => b.id !== ildiz).length),
      yadro_jami: { ...yadro, manba: 'yadro:_t2_summa_paket_v1 (rasmiy; kesh va ekran jami shu)', darajalar: DARAJA },
      // Bir javobda ikki jami bo'lsa — nomlanadi va tiyingacha solishtiriladi (R-02, R-03). Faqat butun obyekt uchun: yadro bo'lim kesimini bermaydi.
      ...(ildiz == null ? { solishtirish: obyektSolishtir({ smeta: ildizJuft?.smeta, f2: ildizJuft?.f2, fakt: ildizJuft?.fakt }, yadro, u.holat === 'tayyor' ? (u.izoh ?? 'standart kaskad') : (u.izoh ?? 'ustama yo\'q')) } : {}),
      ...(faktNomalum ? { fakt_nomalum: { soni: faktNomalum, izoh: 'F-2 bor, fakt summasi noma\'lum barg qatorlar: «fakt − F-2» bu qatorlarda noma\'lum (0 deb ayirilmaydi, soxta minus yo\'q).' } } : {}),
      ...(nak !== undefined ? { nakopitelniy_jami: nak, nakopitelniy_izoh: 'Nakopitelniy (t2_kesh_nakopitelniy_v1) — o\'z ta\'rifi: smeta_asl (qo\'shimcha/zamenasiz) va smeta_joriy; yuqoridagi «smeta» bilan bir xil ta\'rif emas.' } : {}),
      izoh: 'summalar NDS siz; «ustamali» — ИТОГО-4 (kat noma\'lum qism ustamasiz qo\'shilgan); nds — alohida. null — noma\'lum (0 emas).',
    };
  }, { sqlTimeoutMs: a.timeout_ms ?? OBYEKT_HOLAT_TIMEOUT_MS }),
});

const QATOR_TO_LIQ = `select q.*, h.smeta_hajm, h.smeta_narx, h.smeta_summa, h.fakt_hajm, h.fakt_summa, h.f2_hajm, h.f2_summa, h.qoldiq_hajm, h.qoldiq_summa,
       h.f2_mumkin_hajm, h.almashtirilgan_hajm, h.almashtirilgan_summa, h.fakt_manbasi
  from public.t2_qator q left join public.t2_qator_holat h on h.qator_id = q.id`;

export const qator = tool({
  nom: 'qator',
  tavsif: 'Bitta smeta qatori: to\'liq maydonlar + holat (smeta/fakt/F2/qoldiq), ota zanjiri (ildizgacha), bolalari (holati bilan), fakt va F2 tarixi (t2_akt_qator × t2_akt).',
  kirish: { id: z.number().int().positive(), tarix_limit: z.number().int().positive().max(1000).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const q = (await m.query(`${QATOR_TO_LIQ} where q.id = $1`, [a.id])).rows[0];
    if (!q) throw new Error(`Qator #${a.id} topilmadi.`);
    const [zanjir, bolalar, tarix] = await Promise.all([
      m.query(`with recursive z as (select id, ota_id, tur, kod, nom, daraja, 0 as n from public.t2_qator where id = (select ota_id from public.t2_qator where id = $1)
                 union all select p.id, p.ota_id, p.tur, p.kod, p.nom, p.daraja, z.n + 1 from public.t2_qator p join z on p.id = z.ota_id where z.n < 60)
               select id, tur, kod, nom, daraja from z order by n desc`, [a.id]),
      m.query(`${QATOR_TO_LIQ} where q.ota_id = $1 order by q.tartib nulls last, q.id limit 500`, [a.id]),
      m.query(`select k.id as akt_id, k.tur, k.raqam, k.oy, k.sana, k.holat, k.lifecycle_status, aq.id as akt_qator_id, aq.hajm, aq.narx, aq.summa,
                      aq.certified_quantity, aq.certified_unit_price, aq.certified_amount, aq.izoh, aq.change_type
                 from public.t2_akt_qator aq join public.t2_akt k on k.id = aq.akt_id where aq.qator_id = $1 order by coalesce(k.sana, k.oy) desc nulls last, k.id desc limit $2`, [a.id, a.tarix_limit ?? 200]),
    ]);
    const ogoh = q.replaces_line_id == null && !q.qoshimcha && !q.zamena ? undefined : 'qo\'shimcha/zamena qatori (asl smeta emas)';
    return { qator: qatorTozala(q), ...(ogoh ? { belgi: ogoh } : {}), ota_zanjiri: zanjir.rows, bolalar: bolalar.rows.map(qatorTozala), tarix: tarix.rows.map(qatorTozala) };
  }),
});

export const qatorQidir = tool({
  nom: 'qator_qidir',
  tavsif: 'Obyekt ichida qator qidirish: `matn` (nom, bo\'shliqlar bo\'yicha har so\'z; lotin/kirill va qisqartma muqobillari bilan: beton = бетон, жб = железобетон; yaxshiroq qidiruv — `ish_top`),`kod` (prefiks/ilike), `tur` (rz/bl/rs/mat/ob). Standart faqat faol smeta (`faqat_faol:false` — almashtirilganlar ham). Holat summalari bilan.',
  kirish: { obyekt_id: obyektIdS, matn: z.string().optional(), kod: z.string().optional(), tur: z.enum(['rz', 'bl', 'rs', 'mat', 'ob']).optional(), faqat_faol: z.boolean().optional(), limit: z.number().int().positive().max(1000).optional(), offset: z.number().int().min(0).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const sozlar = (a.matn ?? '').split(/\s+/).filter(Boolean).slice(0, 8);
    const params: unknown[] = [a.obyekt_id];
    const shart = ['q.obyekt_id = $1'];
    if (a.faqat_faol !== false) shart.push("coalesce(q.versiya_holat, 'faol') = 'faol'");
    for (const s of sozlar) {
      const mq = sozMuqobil(s);
      const andoza = [...new Set([s, ...mq.ru, ...mq.yaqin].map((x) => x.replace(/[%_\\]/g, '').toUpperCase().replace(/Ё/g, 'Е')).filter((x) => x.length >= 2))].map((x) => `%${x}%`);
      params.push(andoza); shart.push(`(upper(replace(coalesce(q.nom, ''), 'Ё', 'Е')) like any($${params.length}::text[]))`);
    }
    if (a.kod) { params.push(`%${a.kod}%`); shart.push(`q.kod ilike $${params.length}`); }
    if (a.tur) { params.push(a.tur); shart.push(`q.tur = $${params.length}`); }
    const limit = a.limit ?? 50, offset = a.offset ?? 0;
    const r = await m.query(`${QATOR_TO_LIQ} where ${shart.join(' and ')} order by q.tartib nulls last, q.id limit ${limit + 1} offset ${offset}`, params);
    const yana = r.rows.length > limit;
    return { qatorlar: r.rows.slice(0, limit).map(qatorTozala), yana_bor: yana, keyingi_offset: yana ? offset + limit : null };
  }),
});

export const f2Royxat = tool({
  nom: 'f2_royxat',
  tavsif: 'Obyektning aktlari (standart tur=f2; `tur:"fakt"` — fakt hujjatlari): raqam, oy, holat, lifecycle, hujjat jami, qator soni va qatorlar summasi (NDS siz).',
  kirish: { obyekt_id: obyektIdS, tur: z.string().optional(), holat: z.string().optional(), limit: z.number().int().positive().max(5000).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const r = await m.query(`select k.id, k.tur, k.raqam, k.oy, k.sana, k.holat, k.lifecycle_status, k.hujjat_jami, k.manba, k.versiya, k.shartnoma_id, k.correction_of_akt_id,
                                    count(aq.id)::int as qator_soni, sum(coalesce(aq.certified_amount, aq.summa)) as qatorlar_summa
                               from public.t2_akt k left join public.t2_akt_qator aq on aq.akt_id = k.id
                              where k.obyekt_id = $1 and k.tur = $2 and ($3::text is null or k.holat = $3)
                              group by k.id order by k.oy desc nulls last, k.id desc limit $4`, [a.obyekt_id, a.tur ?? 'f2', a.holat ?? null, a.limit ?? 500]);
    return { soni: r.rows.length, aktlar: r.rows.map(qatorTozala) };
  }),
});

export const f2 = tool({
  nom: 'f2',
  tavsif: 'Bitta akt (F2 yoki fakt): sarlavha + qatorlar (smeta qatori kodi/nomi/birligi/kat bilan), jami ustamasiz va ustamali (NDS siz). Sahifalash: limit/offset.',
  kirish: { akt_id: z.number().int().positive(), limit: z.number().int().positive().max(20000).optional(), offset: z.number().int().min(0).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const akt = (await m.query('select * from public.t2_akt where id = $1', [a.akt_id])).rows[0] as Record<string, unknown> | undefined;
    if (!akt) throw new Error(`Akt #${a.akt_id} topilmadi.`);
    const r = await m.query<Record<string, unknown> & { kat: string | null; s: number | null }>(
      `select aq.id, aq.qator_id, q.tur, q.kod, q.nom, q.birlik, q.kat, aq.hajm, aq.narx, aq.summa, aq.certified_quantity, aq.certified_unit_price, aq.certified_amount,
              aq.baseline_narx, aq.izoh, aq.change_type, aq.provenance_status, coalesce(aq.certified_amount, aq.summa) as s
         from public.t2_akt_qator aq left join public.t2_qator q on q.id = aq.qator_id where aq.akt_id = $1 order by q.tartib nulls last, aq.id`, [a.akt_id]);
    const kesim = bosKatKesim();
    for (const q of r.rows) katKesimgaQosh(kesim, q.kat, son(q.s));
    const u = await ustamaOl(m, Number(akt.obyekt_id), mu.aktorId, akt.shartnoma_id == null ? null : Number(akt.shartnoma_id));
    const s = sahifala(r.rows.map(({ s: _s, ...x }) => qatorTozala(x)), a.limit ?? 300, a.offset ?? 0);
    // Akt jami — YAGONA yadro (SQL _t2_summa_paket_v1 'aktlar'): akt o'z podvali, svod/yaxlit va ustamasiz qism hisobga olinadi.
    // Oddiy kesim (obyekt podvali) faqat yadro o'qilmasa zaxira.
    const yadro = await serverPaket(m, Number(akt.obyekt_id), 'aktlar', a.akt_id);
    const juft = summaJuft(kesimJami(kesim), u.hisobla(kesim));
    const summa = yadro && yadro.ustamali != null
      ? { ...juft, ustamasiz: yadro.ustamasiz, ustamali: yadro.ustamali, nds: yadro.qqs_bilan != null ? Math.round((yadro.qqs_bilan - yadro.ustamali) * 100) / 100 : juft.nds,
          matn: `${pul(yadro.ustamasiz) ?? '—'} / ustamali ${pul(yadro.ustamali)}${yadro.qqs_bilan != null ? ` (+NDS ${pul(yadro.qqs_bilan - yadro.ustamali)})` : ''}`, manba: 'yadro:_t2_summa_paket_v1', ustamasiz_qism: yadro.ustamasiz_qism }
      : { ...juft, manba: 'zaxira:kesim' };
    // Ixtiyoriy qo'shimcha ma'lumot: SAVEPOINT ichida — xato bo'lsa butun READ ONLY tranzaksiya buzilmasin (oldin `.catch` tranzaksiyani abort qilib, f2 ni butunlay yiqitardi).
    const podvalRes = await savepoint(m, 'f2_podval', () => m.query<Record<string, unknown>>('select blok, manba, yangilandi from public.t2_akt_podval where akt_id = $1 order by blok', [a.akt_id]));
    const tuzatishRes = await savepoint(m, 'f2_tuzatish', () => m.query<Record<string, unknown>>('select id, raqam, holat, lifecycle_status from public.t2_akt where correction_of_akt_id = $1 order by id', [a.akt_id]));
    const podvalRows = podvalRes.ok ? podvalRes.natija.rows : [];
    const tuzatishRows = tuzatishRes.ok ? tuzatishRes.natija.rows : [];
    return {
      akt: qatorTozala(akt), summa,
      ...(podvalRows.length ? { akt_podval: podvalRows.map(qatorTozala) } : {}),
      ...(tuzatishRows.length ? { tuzatish_aktlari: tuzatishRows.map(qatorTozala) } : {}),
      ...s,
    };
  }),
});

const pQator = (q: PNatijaQator) => ({
  qator_id: q.qatorId, kod: q.kod, nom: q.nom, birlik: q.birlik, kat: q.kat, smeta_hajm: q.smetaHajm, smeta_narx: q.smetaNarx, fakt: q.faktHajm, f2_hajm: q.f2Hajm,
  f2_summa: q.f2Summa, almashtirilgan: q.almashtirilgan, bolim: q.bolimYol.join(' › '), bandlar: q.bandlar, sof: q.sof,
  ...(q.tekshir.length ? { tekshir: q.tekshir } : {}), ...(q.eslatma.length ? { eslatma: q.eslatma } : {}),
});

export const pereraschet = tool({
  nom: 'pereraschet',
  tavsif: 'Pereraschet = slichitelniy hisobi (frontend lib/pereraschet-yagona.ts → slichitelniyModeli; ekran va Excel bilan AYNAN bir son): '
    + 'fakt (tasdiqlangan F-2 narxida) − ilgari F-2 da olingan; plus = к доплате, minus = к снятию (mutlaq qiymat); smeta bilan cheklanmaydi (fakt smetadan oshsa ham к доплате); '
    + 'svod/yaxlit bo\'limi — bitta sof farq. Narx/F-2 summasi noma\'lum qatorlar pulga kirmaydi, `tekshirish` da (NULL ≠ 0). Jami ustamasiz va ustamali (NDS siz). `bolim_id` — filtr.',
  kirish: { obyekt_id: obyektIdS, bolim_id: z.number().int().positive().optional(), limit: z.number().int().positive().max(5000).optional(), offset: z.number().int().min(0).optional() },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    await obyektBormi(m, a.obyekt_id);
    // Slichitelniy hujjati bilan bir xil manbalar: joriy (faol) smeta daraxti + t2_qator_holat + server svod yaxlit.
    const [qs, hs, u] = await Promise.all([
      m.query<Record<string, unknown>>(`select ${YAGONA_QATOR_USTUNLAR} from public.t2_qator where obyekt_id = $1 and versiya_holat = 'faol' order by tartib nulls last, id`, [a.obyekt_id]),
      holatlarOl(m, a.obyekt_id, YAGONA_HOLAT_USTUNLAR),
      ustamaOl(m, a.obyekt_id, mu.aktorId),
    ]);
    const n = pereraschetYagona(qs.rows as unknown as Parameters<typeof pereraschetYagona>[0], hs as unknown as Parameters<typeof pereraschetYagona>[1], { svodYaxlit: u.svod ?? null, bolimId: a.bolim_id ?? null });
    const plus = summaJuft(n.jami.plus, u.hisobla(n.plusKesim));
    const minus = summaJuft(n.jami.minus, u.hisobla(n.minusKesim));
    const limit = a.limit ?? 50, offset = a.offset ?? 0;
    return {
      jami: { ...n.jami, plus_juft: plus, minus_juft: minus, noma_lum_soni: n.nomalum, izoh: 'plus — к доплате; minus — к снятию (mutlaq qiymat); sof = plus − minus. NDS siz. Slichitelniy hujjati bilan bir xil hisob.' },
      tur_boyicha: n.turBoyicha,
      bolimlar: n.bolimlar.slice(0, 40),
      hisobda: sahifala(n.hisobda.map(pQator), limit, offset),
      tekshirish: sahifala(n.tekshirish.map(pQator), limit, offset),
    };
  }),
});