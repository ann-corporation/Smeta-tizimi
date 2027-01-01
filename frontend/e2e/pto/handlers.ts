import { KOMPANIYA_ID, OBYEKT_ID, toshkentOyi, type MockHolat, type MockSozlama, type Qator } from './mock-bff';
import { daraxt, holat, obyekt } from './fixtures';

/** Sintetik ustama koeffitsientlari (haqiqiy obyekt emas) — lib/hisob-yadro testlaridagi bilan bir xil. */
export const NK = { ТРАНСПОРТ_МАТЕРИАЛ: 5, СКЛАДСКИЕ_МАТЕРИАЛ: 2, СКЛАДСКИЕ_МК: 0.75, ТРАНСПОРТ_КАБЕЛЬ: 1.5, ПРОЧИЕ_ПОДРЯДЧИК: 18, ТРАНСПОРТ_ОБОРУД: 2, ЗАГОТ_СКЛАД_ОБОРУД: 1.2, СТРАХОВАНИЕ: 0.32, РИСК: 0, НДС: 12 } as Record<string, number>;
const bosh = { ok: true, qatorlar: [] as unknown[] };
/** Soxta server oyi (oy boshi): sinov soatidan, qotirilmagan. */
const oyBoshi = (h: MockHolat) => `${toshkentOyi(h.soat)}-01`;

const jadval = (h: MockHolat, nom: string) => h.jadvallar[nom] as Qator[];
const num = (v: unknown) => Number(v ?? 0);
const yaxlit2 = (v: number) => Math.round(v * 100) / 100;
const holatOl = (h: MockHolat, id: number) => jadval(h, 't2_qator_holat').find((x) => x.qator_id === id)!;

/** Akt (fakt yoki F-2) sarlavhasi `t2_akt` da; reestr o'qishi (`akt_reestr_obyekt_v1`) shundan hosil bo'ladi. */
function aktQosh(h: MockHolat, a: Partial<Qator> & { id: number; tur: string }): Qator {
  const q: Qator = {
    obyekt_id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, obyekt: 'Sinov obyekti', raqam: null, oy: oyBoshi(h), holat: 'qoralama', lifecycle_status: 'draft',
    fayl_id: null, izoh: null, yaratildi: h.soat, hujjat_jami: null, yozilgan_jami: 0, qator_soni: 0, narxsiz_qator: 0, manba_qator: null,
    manfiy_qator: 0, farq: 0, reestr_holat: 'mos', versiya: 1, manba: null, ...a,
  };
  jadval(h, 't2_akt').push(q);
  return q;
}

/** Qator fakti: hajm qo'shiladi; summa = hajm × narx, narx noma'lum bo'lsa summa YOZILMAYDI (null — 0 emas). */
function faktQosh(h: MockHolat, id: number, hajm: number, narx: number | null) {
  const hol = holatOl(h, id);
  hol.fakt_hajm = yaxlit2(num(hol.fakt_hajm) + hajm);
  if (narx != null) hol.fakt_summa = yaxlit2(num(hol.fakt_hajm) * narx);
  hol.f2_mumkin_hajm = yaxlit2(num(hol.fakt_hajm) - num(hol.f2_hajm));
  hol.f2_mumkin_summa = narx == null ? null : yaxlit2(num(hol.f2_mumkin_hajm) * narx);
}

/** ISH (bl) summalari = resurslar (bolalar) yig'indisi; bolada narx noma'lum bo'lsa ISH ning «F2 mumkin» summasi noma'lum (null). */
function bolaYigish(h: MockHolat, ishId: number) {
  const bolalar = jadval(h, 't2_daraxt').filter((x) => x.ota_id === ishId).map((x) => holatOl(h, x.id as number));
  const ish = holatOl(h, ishId);
  ish.fakt_summa = yaxlit2(bolalar.reduce((s, b) => s + num(b.fakt_summa), 0));
  ish.f2_summa = yaxlit2(bolalar.reduce((s, b) => s + num(b.f2_summa), 0));
  if (ish.smeta_summa != null) ish.qoldiq_summa = yaxlit2(num(ish.smeta_summa) - num(ish.f2_summa));
  const mumkin = bolalar.map((b) => b.f2_mumkin_summa as number | null);
  ish.f2_mumkin_summa = mumkin.some((x) => x == null) ? null : yaxlit2(mumkin.reduce<number>((s, x) => s + (x ?? 0), 0));
}

/**
 * Nakopitelniy vedomost (GET /api/hujjat-nazorat?amal=nakopitelniy): qator holati va aktlar xotirasidan hosil bo'ladi (server hisobining taqlidi).
 * Faqat TASDIQLANGAN F-2 joriy/jami ga kiradi; qoralama alohida (joriy_qoralama_summa). Narxi noma'lum qator summasi — null (0 emas).
 */
function nakopitelniyJavob(h: MockHolat) {
  const holatlar = jadval(h, 't2_qator_holat');
  const aktlar = jadval(h, 't2_akt').filter((a) => a.tur === 'f2');
  const qoralama = (qid: number) => yaxlit2(jadval(h, 't2_f2_tafsilot').filter((t) => t.qator_id === qid && t.akt_holat === 'qoralama').reduce((s, t) => s + num(t.summa), 0));
  const qatorlar = jadval(h, 't2_daraxt').map((d) => {
    const hol = holatlar.find((x) => x.qator_id === d.id)!;
    const noma = num(hol.f2_summa_yoq) > 0;
    const smetaSumma = d.summa as number | null;
    return {
      qator_id: d.id, tartib: d.tartib, kod: d.kod, nom: d.nom, birlik: d.birlik, tur: d.tur, kat: d.kat, qoshimcha: false, zamena: false, ota_id: d.ota_id, daraja: d.daraja, norma: d.norma ?? null,
      smeta_hajm: d.hajm, smeta_narx: d.narx, smeta_summa: smetaSumma,
      fakt_hajm: hol.fakt_hajm, fakt_summa: d.narx == null && d.tur !== 'bl' && d.tur !== 'rz' ? null : hol.fakt_summa,
      oldingi_hajm: 0, oldingi_summa: 0,
      joriy_hajm: hol.f2_hajm, joriy_summa: noma ? null : hol.f2_summa, joriy_qoralama_summa: qoralama(d.id as number),
      jami_hajm: hol.f2_hajm, jami_summa: noma ? null : hol.f2_summa,
      f2_mumkin_hajm: hol.f2_mumkin_hajm, f2_mumkin_summa: hol.f2_mumkin_summa,
      qoldiq_hajm: hol.qoldiq_hajm, qoldiq_summa: hol.qoldiq_summa,
      jami_baseline_summa: null, jami_actual_summa: null, narx_variance_summa: null,
      bajarilish_foiz: d.hajm ? yaxlit2(num(hol.f2_hajm) / num(d.hajm) * 100) : null,
    };
  });
  const barglar = jadval(h, 't2_daraxt').filter((d) => d.tur !== 'rz' && d.tur !== 'bl').map((d) => holatlar.find((x) => x.qator_id === d.id)!);
  const yig = (k: string) => yaxlit2(barglar.reduce((s, b) => s + num(b[k]), 0));
  const davrlar = aktlar.map((a) => ({ oy: a.oy, akt_id: a.id, raqam: a.raqam, holat: a.holat, hujjat_jami: a.hujjat_jami, davr_muhr: null, revision_id: null, joriy: true, oldingi: false, certified: a.holat === 'tasdiqlangan' }));
  return {
    ok: true, generated_at: h.soat, obyekt: { id: OBYEKT_ID, nom: 'Sinov obyekti', kompaniya_id: KOMPANIYA_ID, loyiha_id: null },
    davr: oyBoshi(h), joriy_revision_id: null, qatorlar, qatorlar_jami: qatorlar.length, qatorlar_korsatildi: qatorlar.length, truncated: false, offset: 0, limit: 5000, keyingi_offset: null,
    jami: {
      smeta_summa: 59_880_000, fakt_summa: yig('fakt_summa'), oldingi_summa: 0, joriy_tasdiqlangan_summa: yig('f2_summa'), joriy_qoralama_summa: yaxlit2(qatorlar.filter((q) => q.tur !== 'bl' && q.tur !== 'rz').reduce((s, q) => s + q.joriy_qoralama_summa, 0)),
      jami_tasdiqlangan_summa: yig('f2_summa'), qoldiq_summa: yaxlit2(59_880_000 - yig('f2_summa')), f2_mumkin_summa: yig('f2_mumkin_summa'), baseline_summa: null, narx_variance_summa: null,
      pending_ozgarish_delta: 0, bajarilish_foiz: null, smeta_summa_asos: 'barglar', smeta_summa_nomalum: 1, smeta_nakrutka: null,
    },
    davrlar,
  };
}

export function ptoSozlama(): MockSozlama {
  return {
    jadvallar: {
      t2_daraxt: daraxt, t2_qator_holat: holat, t2_obyekt_jami: [obyekt], t2_qator: [], t2_akt_qator: [], t2_usta_fakt_qoralama: [], t2_kompaniya_logo: [], t2_loyiha_royxat: [],
      t2_shartnoma: [], t2_shartnoma_bog: [], t2_nakrutka_podval_royxat: [], t2_akt: [], t2_aosr_coverage: [], t2_aosr_qator_holat: [], t2_narx_protokol_qator: [], t2_f2_tafsilot: [],
      t2_kompaniya: [{ id: KOMPANIYA_ID, f2_tasdiq_rejimi: 'shaxsiy' }], t2_kontragent_royxat: [],
      // F-2 narx signali o'qiydigan jadvallar (soxta serverda bo'sh).
      t2_narx_kuzatuv: [], t2_sklad_harakat: [],
    },
    soro: {
      price_control_v1: () => bosh,
      /** Tugmadagi token narxi (TokenNarx) va faollashtirish cheklisti: e2e da narx jadvali bo'sh (etiket chiqmaydi), cheklist tayyor (yashirin). */
      token_holat_v1: () => ({ ok: true, balans: 100, narxlar: [], sozlama: null }),
      faollik_holat_v1: () => ({ ok: true, obyekt: true, smeta: true, telefon: true, f2: true, taklif: true, keyingi: null, tayyor: true, namuna_obyekt_id: null, namuna_nom: null }),
      shartnoma_oylik_paket_tekshir_v1: () => ({ ok: true, paketlar: [] }),
      akt_podval_ol_v1: () => ({ ok: true, podvallar: [] }),
      // Obyekt F-2 jami yagona yadrodan o'qiladi; soxta serverda bo'sh javob (egasi tasdig'i 23.12.2026).
      obyekt_f2_paket_v1: () => ({ ok: true }),
      f2_ogoh_v1: () => ({ ok: true, akt_id: null, shu_f2_qqs_bilan: null, tekshirilmadi: [], ogohlar: [] }),
      akt_podval_nomzod_v1: () => ({ ok: true, aktlar: [] }),
      f2_versiya_kochirma_v1: () => ({ ok: true, obyekt_id: OBYEKT_ID, versiyalar: [], qatorlar: [], moslanmagan: [], jami: { eski_soni: 0, eski_summa: 0, eski_summa_nomalum: 0, kochdi_soni: 0, kochdi_summa: 0, kutilmoqda_soni: 0, kutilmoqda_summa: 0, moslanmagan_soni: 0, moslanmagan_summa: 0, sabablar: {} } }),
      akt_reestr_obyekt_v1: (tana, h) => ({ ok: true, qatorlar: jadval(h, 't2_akt').filter((a) => !tana.tur || a.tur === tana.tur) }),
      f2_import_job_royxat_v1: () => bosh,
      naryad_ol_v1: () => ({ ok: true, qatorlar: [], royxat: [] }),
      bajarilmadi_royxat_v1: () => bosh,
      shartnoma_liniya_v1: () => ({ ok: true, loyihalar: [], shartnomalar: [], obyektlar: [{ id: OBYEKT_ID, nom: 'Sinov obyekti', loyiha_id: null, asosiy_shartnoma_id: null }], rollar: [], turlar: [] }),
      obyekt_nakrutka_v1: () => ({ ok: true, obyekt_id: OBYEKT_ID, shartnoma_id: null, cats: { chel: 6_600_000, mash: 0, mat: 53_280_000, ob: 0, mk: 0, kab: 0, bez: 0 }, koeffitsientlar: NK, nakrutka: {}, jadval: {}, nk_manba: 'kompaniya', nakrutka_podval_id: null }),
    },
    yol: {
      '/api/tomon': (_t, url) => url.searchParams.get('bolim') === 'imzochi_tarix' ? { ok: true, tarix: [] } : { ok: true, natija: { obyekt_id: OBYEKT_ID, loyiha_id: null, razdel_id: null, mening_tomonim: null, egasi: true, imzochilar: [] } },
      '/api/hujjat-nazorat': (_t, url, h) => (url.searchParams.get('amal') === 'nakopitelniy' ? nakopitelniyJavob(h) : { ok: true }),
      /**
       * Saqlanmagan F-2 qoralama jami (server yadrosi t2_f2_qoralama_preview_v1 taqlidi, faqat o'qish): yuborilgan qatorlar summasi.
       * Narxi noma'lum qator (priceIntentionallyAbsent / summa yo'q) jamiga kirmaydi va narxsiz_soni da sanaladi (null — 0 emas).
       * Ustama/QQS bu yerda taqlid qilinmaydi: paketdagi uchlik ustamasiz yig'indiga teng, QQS 0 (haqiqiy hisob pglite testlarida).
       */
      '/api/f2-qoralama-preview': (tana) => {
        const qatorlar = ((tana?.qatorlar as Array<{ qatorId: number; certifiedQuantity: number; certifiedAmount?: number }>) ?? []);
        const summa = yaxlit2(qatorlar.reduce((s, q) => s + num(q.certifiedAmount), 0));
        const narxsiz = qatorlar.filter((q) => q.certifiedAmount == null).length;
        const kesim = { chel: 0, mash: 0, mat: 0, ob: 0, subpudrat: 0, svod: 0, ustamasiz: summa, nomalum: 0 };
        return { ok: true, natija: { ok: true, qator_soni: qatorlar.length,
          paket: { qqs_bilan: summa, qqs: 0, ustamali: summa, ustamasiz: summa, qqs_foiz: 0, ustamasiz_qism: summa, kesim, soat: { chel: 0, mash: 0, mashinist: 0 }, subpudratchilar: [], narxsiz_soni: narxsiz, qator_soni: qatorlar.length },
          qatorlar: qatorlar.map((q) => ({ qator_id: q.qatorId, hajm: q.certifiedQuantity, narx: null, summa: q.certifiedAmount ?? null })) } };
      },
      /** Manba QR / diskka nusxa: e2e da o'chiq (fayl baribir yuklab beriladi, QR siz). */
      '/api/imzo': () => ({ ok: false, code: 'E2E_MOCK' }),
      '/api/hujjat-yukla': () => ({ ok: false, code: 'E2E_MOCK' }),
      '/api/kompaniya-sozlama': () => ({ ok: true, kompaniya_id: KOMPANIYA_ID, mavqe: 'pudratchi', f2_tasdiq_rejimi: 'shaxsiy', sozlamalar: {}, yozish_mumkin: true }),
    },
    yoz: {
      /** Token (billing) saga: F-2 hujjat/qoralama amali oldidan yechiladi — soxta balans, haqiqiy to'lov yo'q. */
      token_sarfla_v1: () => ({ ok: true, sarflandi: 1, balans: 99 }),
      token_yakunla_v1: () => ({ ok: true }),
      token_qaytar_v1: () => ({ ok: true }),
      /** Fakt yozish: ISH fakti resurslarga norma bo'yicha taqsimlanadi; narx noma'lum — summa yozilmaydi (null, 0 emas). */
      fakt_yoz_v2: (tana, h) => {
        const qatorlar = (tana.qatorlar as Array<{ qator_id: number; hajm: number }>) ?? [];
        let narxsiz = 0;
        for (const q of qatorlar) {
          const ish = jadval(h, 't2_daraxt').find((x) => x.id === q.qator_id)!;
          faktQosh(h, ish.id as number, q.hajm, ish.narx as number | null);
          for (const b of jadval(h, 't2_daraxt').filter((x) => x.ota_id === ish.id)) {
            faktQosh(h, b.id as number, q.hajm * num(b.hajm) / num(ish.hajm), b.narx as number | null);
            if (b.narx == null) narxsiz++;
          }
          bolaYigish(h, ish.id as number);
        }
        aktQosh(h, { id: 5001, tur: 'fakt', raqam: 'F-E2E-1', holat: 'tasdiqlangan', lifecycle_status: 'approved', qator_soni: qatorlar.length });
        return { ok: true, akt_id: 5001, raqam: 'F-E2E-1', qator_soni: qatorlar.length, narxsiz_soni: narxsiz, toliq: true };
      },
      /** F-2 qoralama: akt sarlavhasi (draft) + qator tafsiloti. Summa noma'lum (narxsiz) bo'lsa hujjat_jami = null. */
      akt_yarat_v2: (tana, h) => {
        const qatorlar = (tana.qatorlar as Array<{ qator_id: number; certified_quantity: number; certified_unit_price?: number; certified_amount?: number }>) ?? [];
        const aktId = 6001;
        let jami: number | null = 0; let narxsiz = 0;
        qatorlar.forEach((q, i) => {
          const d = jadval(h, 't2_daraxt').find((x) => x.id === q.qator_id)!;
          const summa = q.certified_amount ?? (q.certified_unit_price != null ? yaxlit2(q.certified_quantity * q.certified_unit_price) : null);
          if (summa == null) { narxsiz++; if (d.tur !== 'bl') jami = null; } else if (jami != null) jami = yaxlit2(jami + summa);
          jadval(h, 't2_f2_tafsilot').push({
            akt_id: aktId, obyekt_id: OBYEKT_ID, kompaniya_id: KOMPANIYA_ID, tur: 'f2', oy: oyBoshi(h), akt_holat: 'qoralama', raqam: (tana.raqam as string) || 'F-2/1', akt_kim: null, akt_sana: oyBoshi(h),
            akt_qator_id: 7000 + i, qator_id: q.qator_id, kod: d.kod, nom: d.nom, birlik: d.birlik, kat: d.kat, qator_tur: d.tur, hajm: q.certified_quantity,
            narx: q.certified_unit_price ?? null, summa, izoh: null, certified_quantity: q.certified_quantity, certified_unit_price: q.certified_unit_price ?? null, certified_amount: summa,
          });
        });
        aktQosh(h, { id: aktId, tur: 'f2', raqam: (tana.raqam as string) || 'F-2/1', hujjat_jami: jami, yozilgan_jami: jami ?? 0, qator_soni: qatorlar.length, narxsiz_qator: narxsiz });
        return { ok: true, akt_id: aktId, raqam: (tana.raqam as string) || 'F-2/1', oy: oyBoshi(h), tur: 'f2', holat: 'qoralama', qator_soni: qatorlar.length, narxsiz, jami, toliq: true };
      },
      /** Lifecycle: draft → submitted → checked → approved. Tasdiqda qator holati (F2 hajm/summa, qoldiq) yangilanadi. */
      akt_lifecycle_transition_v1: (tana, h) => {
        const akt = jadval(h, 't2_akt').find((a) => a.id === tana.akt_id);
        if (!akt) return { ok: false, code: 'AKT_TOPILMADI', error: 'akt yo‘q' };
        if (num(tana.kutilgan_versiya) !== num(akt.versiya)) return { ok: false, code: 'STALE_VERSION', error: 'versiya eskirgan' };
        const from = akt.lifecycle_status as string;
        akt.lifecycle_status = tana.to_status; akt.versiya = num(akt.versiya) + 1;
        if (tana.to_status === 'approved') {
          akt.holat = 'tasdiqlangan';
          const ishlar = new Set<number>();
          for (const t of jadval(h, 't2_f2_tafsilot').filter((x) => x.akt_id === akt.id)) {
            t.akt_holat = 'tasdiqlangan';
            const hol = holatOl(h, t.qator_id as number);
            hol.f2_hajm = yaxlit2(num(hol.f2_hajm) + num(t.hajm));
            if (t.qator_tur === 'bl') { ishlar.add(t.qator_id as number); }
            else if (t.summa == null) hol.f2_summa_yoq = num(hol.f2_summa_yoq) + 1;
            else hol.f2_summa = yaxlit2(num(hol.f2_summa) + num(t.summa));
            hol.qoldiq_hajm = yaxlit2(num(hol.smeta_hajm) - num(hol.f2_hajm));
            hol.f2_mumkin_hajm = yaxlit2(num(hol.fakt_hajm) - num(hol.f2_hajm));
            if (t.qator_tur !== 'bl') { hol.qoldiq_summa = hol.smeta_summa == null ? null : yaxlit2(num(hol.smeta_summa) - num(hol.f2_summa)); hol.f2_mumkin_summa = hol.smeta_narx == null ? null : yaxlit2(num(hol.f2_mumkin_hajm) * num(hol.smeta_narx)); }
          }
          for (const id of ishlar) bolaYigish(h, id);
        }
        return { ok: true, akt_id: akt.id, status: tana.to_status, from_status: from, version: akt.versiya, history_id: 1 };
      },
    },
  };
}
