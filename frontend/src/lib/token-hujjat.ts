/**
 * Hujjat chiqarishning YAGONA pullik yo'li (egasi, 2026-10-16: "tizim maksimal pul ishlasin — har xizmat token
 * hisoblasin"). Har rasmiy hujjat (F3, M-29, nakopitelniy, ostatka, slichitelniy, sverka, oferta, AOSR, Studio
 * LRV/RES …) shu orqali beriladi: tizim HISOBLAGAN kataklar sanaladi → token yechiladi → keyin fayl foydalanuvchiga.
 *
 * Nima sanaladi (egasi, 2026-10-17): "tizim faqat o'zi ishlatgan — hisob qilib yozgan narsalarni yozishi kerak;
 * tayyor hujjatlardan olingan narsalarni yacheyka deb hisoblash noto'g'ri". Shuning uchun:
 *   • sanaladi — FORMULA bor katak (tizim hisoblab yozgan: summa, jami, nakrutka, farq, qoldiq…; hujjatlarda
 *     hisob doim formula bilan yoziladi — egasi qoidasi 2026-10-09 "maksimal formula");
 *   • sanalmaydi — matn (ish nomi, sarlavha, imzo), smeta/hujjatdan ko'chirilgan son, foydalanuvchining o'z faylidan
 *     o'zgarmay qolgan katak (`manba` berilsa — masalan oferta asl smetani saqlaydi).
 * Isbot: foydalanuvchi Excel'da «Выделить группу ячеек → Формулы» bilan aynan shu sonni o'zi ko'radi.
 * Aynan shu mazmun qayta yuklansa — bepul (xesh); berish xato bersa — token qaytadi (`tokenBilan`).
 * Hisob yo'q hujjat (AOSR, reestr — faqat kiritilgan maʼlumot) uchun faqat toifaning asosiy narxi olinadi.
 */
import { xlsxYacheykaSoni } from './xlsx-yacheyka';
import { toast } from '../umumiy/ui/Toast';
import { mazmunXeshi, tokenBilan, type NarxTafsilot, type TokenAmal } from '../api/t2-token';
import { qqsBilan, sonMatn } from './kvitansiya/qqs';
import { tilLocale } from '../i18n/til';
import { diskkaSaqla, type DiskSaqlaSoz } from './disk-saqla';

export { varaqYacheykaSoni, xlsxYacheykaSoni } from './xlsx-yacheyka';

export type HujjatTokenNatija =
  | { ok: true; xabar: string; sarflandi: number; yacheykalar: number; bepulTakror: boolean; hisob?: NarxTafsilot; kvitansiyaId?: number | null }
  | { ok: false; xabar: string };

/**
 * Hujjatni token bilan berish. `yetkaz` — faylni yuklab berish yoki ko'rsatish; faqat token muvaffaqiyatli
 * yechilgandan KEYIN chaqiriladi. `yacheykalar` berilmasa fayldan sanaladi (`manba` bilan — asl fayl ayirib).
 */
export async function hujjatTokenBilan(
  p: { kompaniyaId: number; bytes: Uint8Array; hujjat: string; sabab: string; obyekt?: number | string | null; amal?: TokenAmal; yacheykalar?: number; manba?: Uint8Array | null; /** Paket: har fayl hisoblangan katak soni — narx har fayl narxining YIG'INDISI (bitta yechim). */ fayllar?: number[]; /** Paket: har fayl mazmun xeshi (fayllar bilan bir xil uzunlik) - server faqat to'lanmaganlarini yechadi (hujjat bo'yicha dedup). */ xeshlar?: string[];
    /** Disk (A2): hujjat berilgach kompaniya diskiga saqlanadi (kalit/nom lib/disk-hujjat dan). Berilmasa - faqat yuklab berish. Paket (fayllar) uchun ishlatilmaydi. */
    disk?: Omit<DiskSaqlaSoz, 'kompaniyaId' | 'bytes'> & { bytes?: Uint8Array } },
  yetkaz: () => void | Promise<void>,
  d: { tokenBilan: typeof tokenBilan; mazmunXeshi: typeof mazmunXeshi } = { tokenBilan, mazmunXeshi },
): Promise<HujjatTokenNatija> {
  /* Yuklab olish 8–15 s hech narsa ko'rsatmasdi: bosilgan zahoti «tayyorlanmoqda», natija esa chaqiruvchi toast'ida (token narxi bilan). */
  toast('Hujjat tayyorlanmoqda… (token narxi tayyor bo‘lgach ko‘rsatiladi)', 'ok');
  const paketFayllar = p.fayllar && p.fayllar.length ? p.fayllar : null;
  const yacheykalar = paketFayllar ? paketFayllar.reduce((s, x) => s + x, 0) : p.yacheykalar ?? xlsxYacheykaSoni(p.bytes, p.manba);
  const paketXeshlar = paketFayllar && p.xeshlar && p.xeshlar.length === paketFayllar.length ? p.xeshlar : null;
  // Hujjat bo'yicha dedup bo'lsa — butun paket xeshi KERAK EMAS (u birinchi hujjatni noto'g'ri bepul qilardi).
  const meta: Record<string, string | number | string[] | number[]> = { hujjat: p.hujjat, sabab: p.sabab.slice(0, 200), yacheyka: yacheykalar, sanoq: 'formula' };
  if (!paketXeshlar) meta.xesh = await d.mazmunXeshi(p.bytes);
  if (paketFayllar) meta.fayl_yacheykalar = paketFayllar;
  if (paketXeshlar) meta.fayl_xeshlar = paketXeshlar;
  if (p.obyekt != null && p.obyekt !== '') meta.obyekt = p.obyekt;
  const r = await d.tokenBilan({ kompaniyaId: p.kompaniyaId, amal: p.amal ?? 'hujjat', birlikSoni: yacheykalar, meta }, async () => { await yetkaz(); return true; });
  if (!r.ok) return { ok: false, xabar: r.xabar };
  /* Disk: token yechildi va hujjat berildi - endi Diskka (bir xil mazmun - versiya qo'shilmaydi). Xato hujjatni buzmaydi, jim ham emas (toast). */
  if (p.disk) void diskkaSaqla({ ...p.disk, kompaniyaId: p.kompaniyaId, bytes: p.disk.bytes ?? p.bytes, obyektId: p.disk.obyektId ?? (typeof p.obyekt === 'number' ? p.obyekt : Number(p.obyekt) || null) });
  /* Narx QQS bilan (yagona qoida: server qqs_foiz). Narx yoki foiz noma'lum (null) bo'lsa — 0 deb yozilmaydi, so'm ko'rsatilmaydi. */
  const nx = qqsBilan(r.hisob?.yakuniy_som, r.qqsFoiz);
  const til = tilLocale();
  const narxMatn = nx ? ` · ${sonMatn(nx.netto, til)} so‘m + QQS ${sonMatn(nx.foiz, til)}% = ${sonMatn(nx.jami, til)} so‘m`
    : r.hisob?.yakuniy_som != null ? ` · ${Number(r.hisob.yakuniy_som).toLocaleString('ru-RU')} so‘m (QQS siz)` : '';
  const xabar = r.bepulTakror
    ? 'Bu hujjat avval to‘langan — qayta yuklash bepul'
    : r.sarflandi
      ? `${r.sarflandi} token${narxMatn} (${yacheykalar} ta hisoblangan katak)`
      : '';
  return { ok: true, xabar, sarflandi: r.sarflandi, yacheykalar, bepulTakror: r.bepulTakror === true, hisob: r.hisob, kvitansiyaId: r.kvitansiyaId ?? null };
}
