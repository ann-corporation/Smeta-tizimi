/**
 * O'z parki reyslari (transport_ol_v1) o'qish eshigi. Haydovchida document.read yo'q (faqat logistics.trip), shuning uchun u o'z reysini o'qiy olmasdi.
 * Eshik shu yerda RPC qabul qiladigan huquqlarning o'zi bilan ochiladi; qaysi bo'lim kimga — RPC ichida (haydovchi faqat «bugun», faqat o'z reysi).
 * PUL: reys narxi, tannarx, daromad, foyda, tarif va yoqilg'i narxi faqat logistics.read / logistics.dispatch / financial.read bilan. Qolganlarda maydon olib tashlanadi va `pul_yashirin: true` (0 emas).
 */
export const TRANSPORT_OQISH = 'logistics.read|logistics.dispatch|logistics.trip|machinery.read';
export const transportOqishi = (soro: unknown): string | null => (soro === 'transport_ol_v1' ? TRANSPORT_OQISH : null);

const PUL_HUQUQI = ['logistics.read', 'logistics.dispatch', 'financial.read'];
export const REYS_PUL = ['narx_qqs_siz', 'qqs_foiz', 'tarif_id', 'tannarx', 'yoqilgi_narx_fakt', 'yol_haqi', 'boshqa_xarajat', 'boshqa_izoh'] as const;

/** Hisobot (kpi) va tarif (sozlama) dagi pul: bu yerda maydon qoladi, qiymati null (ekran «—» ko'rsatadi). */
const KPI_PUL = ['xarajat', 'daromad_qqs_siz', 'daromad_qqs_bilan', 'foyda', 'xarajat_daromadli', 'xarajat_tonna_km'];
const TARIF_PUL = ['km_narx', 'tonna_km_narx', 'soat_narx', 'reys_narx', 'minimal_summa', 'marja_foiz'];
const nolla = (royxat: unknown, kalitlar: readonly string[]) => (Array.isArray(royxat)
  ? royxat.map((r) => (r && typeof r === 'object' ? { ...r, ...Object.fromEntries(kalitlar.filter((k) => k in r).map((k) => [k, null])) } : r)) : royxat);

type Sess = { rol?: string; permissionsByCompany?: Record<number, readonly string[]> };
export function transportPulTozala(soro: unknown, natija: unknown, kompaniyaId: number, sess: Sess): unknown {
  if (soro !== 'transport_ol_v1' || sess.rol === 'superadmin' || !sess.permissionsByCompany) return natija;
  const huquq = sess.permissionsByCompany[kompaniyaId] ?? [];
  if (PUL_HUQUQI.some((h) => huquq.includes(h))) return natija;
  const n = natija as { bolim?: unknown; reyslar?: unknown; qatorlar?: unknown; tariflar?: unknown } | null;
  if (n?.bolim === 'kpi') return { ...n, qatorlar: nolla(n.qatorlar, KPI_PUL), pul_yashirin: true };
  if (n?.bolim === 'sozlama') return { ...n, tariflar: nolla(n.tariflar, TARIF_PUL), yoqilgi_narxlari: [], pul_yashirin: true };
  if (!n || typeof n !== 'object' || !Array.isArray(n.reyslar)) return natija;
  const tozala = (r: unknown) => {
    if (!r || typeof r !== 'object') return r;
    const x: Record<string, unknown> = { ...r };
    for (const k of REYS_PUL) delete x[k];
    /* Obyektga taqsimlangan summa ham pul: faqat qaysi obyekt ekani qoladi. */
    if (Array.isArray(x.taqsimot)) x.taqsimot = x.taqsimot.map((q: { obyekt_id?: unknown } | null) => ({ obyekt_id: q?.obyekt_id ?? null }));
    return x;
  };
  return { ...n, reyslar: n.reyslar.map(tozala), pul_yashirin: true };
}
