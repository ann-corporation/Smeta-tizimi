/**
 * Eski to'g'ri chiziqli masofani yo'l bo'yicha qayta hisoblash — bitta yuk, egasi bosganda (ommaviy yozuv yo'q). Faqat qoralama (server shuni ruxsat etadi).
 * Narx formulasi o'zgarmaydi: tizim narxi server tomonida yangi km dan qayta yoziladi; egasi yozgan qat'iy narxga tegilmaydi.
 */
import { ybXato, ybYoz, type YukToliq } from '../../api/t2-yuk-birjasi';
import { narxYoz } from '../../api/t2-yuk-narx';
import { lgBekatlar } from '../../api/t2-logistika';
import { GEO_PROVAYDER } from '../../lib/yuk-tashish/geo';

export async function yolQaytaHisobla(kompaniyaId: number, yuk: YukToliq): Promise<{ ok: true; km: number } | { ok: false; xato: string }> {
  const topilmadi = { ok: false as const, xato: 'Yo‘l masofasi hisoblanmadi — qayta urinish' };
  if (yuk.a_lat == null || yuk.a_lng == null || yuk.b_lat == null || yuk.b_lng == null) return topilmadi;
  const a = { lat: Number(yuk.a_lat), lng: Number(yuk.a_lng) }, b = { lat: Number(yuk.b_lat), lng: Number(yuk.b_lng) };
  /* Ko'p bekatli yuk: yo'l oraliq bekatlardan o'tadi. Bekatlar serveri hali yo'q bo'lsa — bekat ham yo'q; boshqa xatoda taxmin qilinmaydi. */
  const bk = await lgBekatlar([yuk.id]);
  if (!bk.ok && bk.code !== 'SERVER_YANGILANMAGAN') return topilmadi;
  const orqali = bk.ok ? bk.natija.filter((x) => x.yuk_id === yuk.id).slice(0, -1).flatMap((x) => (x.p ? [x.p] : [])) : [];
  const r = await (orqali.length ? GEO_PROVAYDER.marshrut(a, b, orqali) : GEO_PROVAYDER.marshrut(a, b));
  if (r?.manba !== 'yol') return topilmadi;
  const s = await ybYoz(kompaniyaId, 'saqla', {
    id: yuk.id, versiya: yuk.versiya, nom: yuk.nom, yuk_turi: yuk.yuk_turi, a_nom: yuk.a_nom, a_lat: a.lat, a_lng: a.lng, a_obyekt_id: yuk.a_obyekt_id,
    b_nom: yuk.b_nom, b_lat: b.lat, b_lng: b.lng, b_obyekt_id: yuk.b_obyekt_id, masofa_km: r.km, tonna: yuk.tonna, hajm_m3: yuk.hajm_m3, sana_dan: yuk.sana_dan?.slice(0, 10) ?? null,
    sana_gacha: yuk.sana_gacha?.slice(0, 10) ?? null, tolov_shakli: yuk.tolov_shakli, escrow: yuk.escrow, narx_taklif_qqs_siz: yuk.narx_taklif_qqs_siz,
    /* Eski tavsiya to'g'ri chiziqdan chiqqan — saqlanmaydi. */
    narx_tavsiya_qqs_siz: null, narx_hisob: { masofa_km: r.km, manba: 'yol' }, qqs_foiz: yuk.qqs_foiz, izoh: yuk.izoh,
  });
  if (!s.ok) return { ok: false, xato: ybXato(s) };
  const k = (yuk as { tizim_narx_hisob?: { kirish?: Record<string, unknown> } | null }).tizim_narx_hisob?.kirish ?? {};
  const w = await narxYoz(kompaniyaId, { yuk_id: yuk.id, km_manba: 'yol', ...(typeof k.sinf === 'string' ? { sinf: k.sinf as never } : {}),
    ...(k.qaytish === 'true' || k.qaytish === true ? { qaytish: true } : {}), ...(k.yuklash === 'true' || k.yuklash === true ? { yuklash: true } : {}),
    ...(Number(k.kutish_soat) > 0 ? { kutish_soat: Number(k.kutish_soat) } : {}) });
  if (!w.ok && w.code !== 'SERVER_YANGILANMAGAN') return { ok: false, xato: 'Tizim narxi yukka yozilmadi.' };
  return { ok: true, km: r.km };
}
