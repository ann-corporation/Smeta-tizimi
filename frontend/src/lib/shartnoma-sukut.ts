/** «Yangi shartnoma» sukut qiymatlari (sof): keyingi shartnoma raqami = mavjud (bekor qilinmagan) raqamlardagi eng katta son + 1. */
export function keyingiShartnomaRaqam(shartnomalar: ReadonlyArray<{ raqam?: string | null; holat?: string | null }>): string {
  let eng = 0;
  for (const s of shartnomalar) {
    if (s.holat === 'bekor') continue;
    const m = /(\d+)\s*$/.exec(String(s.raqam ?? '').trim());
    if (m) eng = Math.max(eng, Number(m[1]));
  }
  return String(eng + 1);
}

type Sh = {
  holat?: string | null; taraf?: string | null; loyiha_id?: number | null; yaratildi?: string | null;
  summa_bez_nds?: number | null; nds?: number | null; zakazchik_kompaniya_id?: number | null;
};
const ZAMONAVIY = (a?: string | null) => Date.parse(a ?? '') || 0;

/**
 * QQS sukut foizi. Kompaniyada QQS sozlamasi YO'Q (tekshirilgan), shuning uchun kompaniyaning O'ZIDAGI oxirgi shartnomasidan
 * olinadi (nds — SUMMA, foiz = nds / summa_bez_nds × 100); mantiqiy bo'lmasa yoki shartnoma yo'q bo'lsa — qonuniy 12.
 * Bu faqat YANGI qoralamadagi bo'sh maydon uchun; saqlangan shartnomaga tegmaydi.
 */
export function qqsSukut(shartnomalar: ReadonlyArray<Sh>): { foiz: string; manba: 'oxirgi_shartnoma' | 'sukut' } {
  const nomzod = [...shartnomalar]
    .filter((s) => s.holat !== 'bekor' && Number(s.summa_bez_nds) > 0 && Number(s.nds) > 0)
    .sort((a, b) => ZAMONAVIY(b.yaratildi) - ZAMONAVIY(a.yaratildi))[0];
  if (nomzod) {
    const f = (Number(nomzod.nds) / Number(nomzod.summa_bez_nds)) * 100;
    const yaxlit = Math.round(f * 2) / 2;   // 12, 15, 7.5 kabi oddiy foizlar; boshqasi — ishonchsiz, 12 ga qaytadi
    if (Math.abs(f - yaxlit) < 0.05 && yaxlit > 0 && yaxlit <= 30) return { foiz: String(yaxlit), manba: 'oxirgi_shartnoma' };
  }
  return { foiz: '12', manba: 'sukut' };
}

type Kg = { id: number; nom: string; mavqe?: string | null };

/**
 * Yangi shartnomada buyurtmachi: shu LOYIHADAGI oxirgi shartnomaning tarafi (kontragentlar orasida bo'lsa) → yagona 'buyurtmachi'
 * kontragent → bo'sh. Taxmin qilinmaydi: bir nechta nomzod bo'lsa bo'sh qoladi.
 */
export function buyurtmachiSukut(
  kontragentlar: ReadonlyArray<Kg>, shartnomalar: ReadonlyArray<Sh>, loyihaId: number | null | undefined,
): { id: number; manba: 'loyiha_shartnomasi' | 'yagona_buyurtmachi' } | null {
  const nomKalit = (x: string | null | undefined) => String(x ?? '').trim().toLowerCase();
  if (loyihaId != null) {
    const oxirgi = [...shartnomalar]
      .filter((s) => s.holat !== 'bekor' && s.loyiha_id === loyihaId && nomKalit(s.taraf))
      .sort((a, b) => ZAMONAVIY(b.yaratildi) - ZAMONAVIY(a.yaratildi))[0];
    if (oxirgi) {
      const mos = kontragentlar.filter((k) => nomKalit(k.nom) === nomKalit(oxirgi.taraf));
      if (mos.length === 1) return { id: mos[0].id, manba: 'loyiha_shartnomasi' };
    }
  }
  const b = kontragentlar.filter((k) => k.mavqe === 'buyurtmachi');
  return b.length === 1 ? { id: b[0].id, manba: 'yagona_buyurtmachi' } : null;
}

/** Kontragent kartasi → shartnomaning zaxira matn rekvizitlari (faqat mavjud, bo'sh narsa to'qilmaydi). */
export function zakazchikRekvizitKontragentdan(k: { nom: string; inn?: string | null; manzil?: string | null; mfo?: string | null; hisob_raqam?: string | null }) {
  const t = (x: string | null | undefined) => (String(x ?? '').trim() || null);
  return { toliqNom: t(k.nom), inn: t(k.inn), manzil: t(k.manzil), mfo: t(k.mfo), hisobRaqam: t(k.hisob_raqam) };
}

/** Loyiha obyektdan: obyekt tanlangan bo'lsa uning loyihasi (forma loyihani qayta so'ramaydi). */
export function loyihaObyektdan(obyektlar: ReadonlyArray<{ id: number; loyiha_id?: number | null }>, obyektId: number | null | undefined): number | null {
  if (obyektId == null) return null;
  const o = obyektlar.find((x) => x.id === obyektId);
  return o?.loyiha_id != null ? o.loyiha_id : null;
}
