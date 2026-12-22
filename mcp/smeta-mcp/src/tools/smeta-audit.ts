/**
 * `smeta_audit` — obyektning FAOL smetasini tekshirish (faqat o'qish, READ ONLY tranzaksiya).
 *
 * Nima qiladi: narxsiz (null) va ongli nol (0) resurslarni ajratadi, minus-normani qayd qiladi, bir xil nom+birlikdagi
 * resurslarning ichki narx ziddiyatini topadi, va narxlarni kompaniya narx manbalari (reestr/KP/faktura) hamda platforma
 * katalogi bilan solishtiradi. Taqqoslash MAVJUD yagona manba — `t2_narx_taklif` view (faqat faol qatorlar, kompaniya yoki
 * platforma manbasi, nom/kod+birlik mosligi) orqali. Yangi pul formulasi YO'Q: jami summa `smetaSummaServer` dan
 * (ustamasiz + ustamali, QQS siz), qolgani — birlik narxlarining foizli farqi. Foyda/rentabellik hisoblanmaydi.
 * Faqat `nds_siz` narxlar solishtiriladi; QQS holati noma'lum manbalar sanaladi, lekin taqqoslanmaydi.
 */
import { z } from 'zod';
import { birlikKalit, nomKalit } from '../frontend';
import { obyektBormi, qatorlarOl, smetaSummaServer } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { savepoint } from '../db';
import { azoTekshir, ruxsatTekshir } from './ish-oqimi';

const r2 = (n: number) => Math.round(n * 100) / 100;
const BARG = new Set(['rs', 'mat', 'ob']);
const TASHLA_KAT = new Set(['ЧЕЛ', 'МАШ']);

type Taklif = {
  qator_id: number; smeta_narx: number | null; birlik: string | null; manba_birlik: string | null; manba_narx: number | null;
  manba_tur: string | null; manba_nom: string | null; yil: number | null; kvartal: number | null; region: string | null;
  nds_holati: string | null; moslik: string | null; platforma: boolean | null;
};

/** Bir qator uchun nomzodlar tartibi: o'z kompaniya manbasi > platforma; kod mosligi > nom+birlik; yangi yil/chorak. */
const nomzodTartibi = (a: Taklif, b: Taklif): number =>
  Number(a.platforma === true) - Number(b.platforma === true)
  || Number(b.moslik === 'kod') - Number(a.moslik === 'kod')
  || (Number(b.yil ?? 0) * 10 + Number(b.kvartal ?? 0)) - (Number(a.yil ?? 0) * 10 + Number(a.kvartal ?? 0));

export const smetaAudit = tool({
  nom: 'smeta_audit',
  tavsif: 'Obyekt FAOL smetasini audit qiladi (faqat o\'qish): narxsiz (null) va ongli nol (0) resurslar, minus-norma, ichki dublikat narx ziddiyatlari, '
    + 'kompaniya narx manbalari/platforma katalogi (`t2_narx_taklif`) bilan birlik narxi taqqoslash (faqat QQS siz manbalar) va narxsiz resurslarga manba narxi TAKLIFI. '
    + 'Jami summa serverdan (ustamasiz + ustamali, QQS siz); foyda/rentabellik HISOBLANMAYDI. Narxni qo\'llash — `smeta_versiya_boshqar` (amal `res_narxla`, dry_run standart).',
  kirish: {
    obyekt_id: obyektIdS,
    chegara_foiz: z.number().min(1).max(200).optional().describe('birlik narxi tafovuti chegarasi, % (standart 15)'),
    limit: z.number().int().positive().max(100).optional().describe('har ro\'yxatdan nechta qator (standart 20)'),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    const chegara = a.chegara_foiz ?? 15;
    const limit = a.limit ?? 20;
    const ob = await obyektBormi(m, a.obyekt_id);
    const kid = ob.kompaniya_id == null ? null : Number(ob.kompaniya_id);
    if (kid == null) throw new Error('RUXSAT_YOQ: obyekt kompaniyasi aniqlanmadi.');
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, kid, aktor);
    await ruxsatTekshir(m, kid, aktor, ['smeta.read']);

    const qatorlar = await qatorlarOl(m, a.obyekt_id); // faqat faol versiya
    const barglar = qatorlar.filter((q) => BARG.has(String(q.tur)));
    const narxsiz = barglar.filter((q) => q.narx == null);
    const ongliNol = barglar.filter((q) => q.narx === 0);
    const minusHajm = qatorlar.filter((q) => q.hajm != null && Number(q.hajm) < 0);

    // Ichki ziddiyat: bir nom+birlik, turli narx (null va 0 hisobga olinmaydi — ular alohida sanaladi).
    const guruh = new Map<string, typeof barglar>();
    for (const b of barglar) {
      const nk = nomKalit(b.nom);
      if (!nk) continue;
      const k = `${nk}|${birlikKalit(b.birlik)}`;
      const l = guruh.get(k) ?? [];
      l.push(b);
      guruh.set(k, l);
    }
    const ichki: Array<{ nom: string | null; birlik: string | null; min_narx: number; max_narx: number; farq_foiz: number; qator_soni: number }> = [];
    for (const g of guruh.values()) {
      const narxlar = g.filter((x) => x.narx != null && Number(x.narx) > 0).map((x) => Number(x.narx));
      if (narxlar.length < 2) continue;
      const mn = Math.min(...narxlar), mx = Math.max(...narxlar);
      const f = r2(((mx - mn) / mn) * 100);
      if (f > chegara) ichki.push({ nom: g[0].nom, birlik: g[0].birlik, min_narx: mn, max_narx: mx, farq_foiz: f, qator_soni: g.length });
    }
    ichki.sort((x, y) => y.farq_foiz - x.farq_foiz);

    // Narx manbalari: mavjud view (faol qatorlar, o'z kompaniya + platforma). View yiqilsa — tranzaksiya buzilmaydi.
    const sp = await savepoint(m, 'sp_narx_taklif', async () => (await m.query<Taklif>(
      `select qator_id, smeta_narx::float8 as smeta_narx, birlik, manba_birlik, manba_narx::float8 as manba_narx, manba_tur, manba_nom,
              yil::int as yil, kvartal::int as kvartal, region, nds_holati, moslik, platforma
         from public.t2_narx_taklif where obyekt_id = $1 and kompaniya_id = $2 limit 20000`,
      [a.obyekt_id, kid])).rows);
    const taklifOlindi = sp.ok;
    const hammasi = sp.ok ? sp.natija : [];
    const bilibQqsSiz = hammasi.filter((t) => t.nds_holati === 'nds_siz' && t.manba_narx != null && Number(t.manba_narx) > 0);
    const qqsNomalum = hammasi.filter((t) => t.nds_holati !== 'nds_siz' && t.nds_holati !== 'nds_bilan').length;
    const qqsBilan = hammasi.filter((t) => t.nds_holati === 'nds_bilan').length;

    const qatorMap = new Map(barglar.map((q) => [Number(q.id), q]));
    const nomzodlar = new Map<number, Taklif[]>();
    for (const t of bilibQqsSiz) {
      const q = qatorMap.get(Number(t.qator_id));
      if (!q || TASHLA_KAT.has(String(q.kat ?? '').toUpperCase())) continue;
      const bq = birlikKalit(q.birlik), bm = birlikKalit(t.manba_birlik);
      if (bq && bm && bq !== bm) continue; // birlik boshqa — taqqoslanmaydi
      const l = nomzodlar.get(Number(t.qator_id)) ?? [];
      l.push(t);
      nomzodlar.set(Number(t.qator_id), l);
    }

    const manbaQisqa = (t: Taklif) => ({ narx: t.manba_narx, manba: t.manba_nom, tur: t.manba_tur, platforma: t.platforma === true, yil: t.yil, kvartal: t.kvartal, region: t.region, moslik: t.moslik });
    const taklifQilinadi: Array<Record<string, unknown>> = [];
    const farqlar: Array<Record<string, unknown> & { _a: number }> = [];
    let solishtirildi = 0, qimmat = 0, arzon = 0;
    for (const [id, l] of nomzodlar) {
      const q = qatorMap.get(id)!;
      const sorted = [...l].sort(nomzodTartibi);
      const eng = sorted[0];
      if (q.narx == null) {
        taklifQilinadi.push({ qator_id: id, nom: q.nom, birlik: q.birlik, hajm: q.hajm, taklif: sorted.slice(0, 3).map(manbaQisqa) });
        continue;
      }
      const narx = Number(q.narx);
      if (narx <= 0 || eng.manba_narx == null) continue;
      solishtirildi += 1;
      const f = r2(((narx - Number(eng.manba_narx)) / Number(eng.manba_narx)) * 100);
      if (Math.abs(f) > chegara) {
        if (f > 0) qimmat += 1; else arzon += 1;
        const bozorNarxlari = sorted.map((x) => Number(x.manba_narx));
        farqlar.push({
          _a: Math.abs(f), qator_id: id, nom: q.nom, birlik: q.birlik, smeta_narx: narx, bozor_narx: eng.manba_narx, farq_foiz: f,
          manba: manbaQisqa(eng), nomzod_soni: sorted.length,
          manbalar_orasida_farq_foiz: bozorNarxlari.length > 1 ? r2(((Math.max(...bozorNarxlari) - Math.min(...bozorNarxlari)) / Math.min(...bozorNarxlari)) * 100) : null,
        });
      }
    }
    farqlar.sort((x, y) => y._a - x._a);
    taklifQilinadi.sort((x, y) => Number(y.hajm ?? 0) - Number(x.hajm ?? 0));

    const summa = await smetaSummaServer(m, a.obyekt_id);
    const tavsiyalar: string[] = [];
    if (narxsiz.length) tavsiyalar.push(`${narxsiz.length} ta narxsiz (null) resurs bor${taklifQilinadi.length ? `; ${taklifQilinadi.length} tasiga QQS siz manba narxi taklif qilindi — \`smeta_versiya_boshqar\` (res_narxla, dry_run) bilan qo'llang` : ''}.`);
    if (ichki.length) tavsiyalar.push(`${ichki.length} ta bir xil resursda >${chegara}% ichki narx tafovuti bor.`);
    if (qimmat) tavsiyalar.push(`${qimmat} ta pozitsiya manba narxidan >${chegara}% qimmat.`);
    if (arzon) tavsiyalar.push(`${arzon} ta pozitsiya manba narxidan >${chegara}% arzon.`);
    if (!taklifOlindi) tavsiyalar.push('Narx manbalari bilan taqqoslab bo\'lmadi (t2_narx_taklif o\'qilmadi) — faqat ichki audit.');
    if (!tavsiyalar.length) tavsiyalar.push('Jiddiy og\'ish topilmadi.');

    return {
      obyekt: { id: Number(ob.id), nom: ob.nom, kompaniya_id: kid },
      summa_qqs_siz: summa,
      tuzilma: {
        jami_qator: qatorlar.length, resurs_soni: barglar.length, narxsiz_soni: narxsiz.length, ongli_nol_soni: ongliNol.length,
        minus_hajm_soni: minusHajm.length, ichki_ziddiyat_soni: ichki.length,
      },
      narx_manbalari: {
        olindi: taklifOlindi, solishtirildi, qimmat_soni: qimmat, arzon_soni: arzon,
        qqs_holati_nomalum_nomzod: qqsNomalum, qqs_bilan_nomzod_tashlandi: qqsBilan,
        eslatma: 'Faqat QQS siz (nds_siz) manba narxlari solishtirildi; ЧЕЛ/МАШ va birligi mos kelmaganlar tashlandi.',
      },
      ichki_ziddiyatlar: ichki.slice(0, limit),
      narx_farqlari: farqlar.slice(0, limit).map(({ _a, ...q }) => q),
      narxsiz_taklif: taklifQilinadi.slice(0, limit),
      minus_hajm_namunalar: minusHajm.slice(0, 5).map((q) => ({ qator_id: Number(q.id), nom: q.nom, hajm: q.hajm })),
      tavsiyalar,
    };
  }),
});

export const SMETA_AUDIT_TOOLLAR = [smetaAudit];
