/**
 * t2-kamchilik.ts - yagona kamchilik ro'yxati o'quvchisi (FAQAT O'QISH, yangi endpoint yo'q).
 * Har manba mavjud o'qish funksiyasi bilan BIR MARTA o'qiladi; biri o'qilmasa (ruxsat/xato) qolgani ko'rsatiladi
 * va yetishmagan manba aytiladi - hech qachon «kamchilik yo'q» ko'rinishidagi bo'sh ro'yxat emas.
 */
import { useEffect, useState } from 'react';
import { eslatmalarOl } from './t2-nazorat';
import { bitimlarOl } from './t2-bitim';
import { nuqsonlarOl } from './t2-uk-topshirish';
import { obyektKafolatNuqsonlari } from './t2-kafolat-nuqson';
import { hseKengaytmaOl, hseQollanmagan } from './t2-hse';
import { birlashtir, eslatmaDan, hseChoraDan, kafolatDan, nuqsonDan, type Kamchilik, type KamchilikToplam, type YetishmaydiManba } from '../lib/nuqson/royxat';

const ESLATMA_LIMIT = 200; // t2_tomon_eslatmalar_v1 yuqori chegarasi (tomon.ts)
const NUQSON_LIMIT = 100;  // t2_bitim_nuqsonlar_v1 chegarasi
const KAFOLAT_LIMIT = 200; // t2_bitim_nuqson_shartnoma_obyekt_v1 (uk-topshirish.ts)

const xatoMatni = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function kamchiliklarOl(kompaniyaId: number, obyektId: number): Promise<KamchilikToplam> {
  const yetishmaydi: YetishmaydiManba[] = [];
  const qismlar: Kamchilik[][] = [];
  let toliqEmas = false;

  const [esl, bit, nuq, kaf] = await Promise.all([
    eslatmalarOl(kompaniyaId, { obyektId }).catch((e: unknown) => ({ ok: false as const, error: xatoMatni(e) })),
    bitimlarOl(kompaniyaId, obyektId).catch((e: unknown) => ({ ok: false as const, error: xatoMatni(e) })),
    nuqsonlarOl(kompaniyaId).catch((e: unknown) => ({ ok: false as const, error: xatoMatni(e) })),
    obyektKafolatNuqsonlari(kompaniyaId, obyektId),
  ]);

  if (esl.ok && Array.isArray((esl.natija as { eslatmalar?: unknown } | null)?.eslatmalar)) {
    const l = esl.natija.eslatmalar;
    qismlar.push(l.map((e) => eslatmaDan(e, obyektId)));
    if (l.length >= ESLATMA_LIMIT) toliqEmas = true;
  } else yetishmaydi.push({ manba: 'eslatmalar', sabab: esl.ok ? 'Server javobi notoʻgʻri' : esl.error });

  if (bit.ok && nuq.ok) {
    const rol = new Map(bit.natija.map((b) => [b.id, b.mening_rolim] as const));
    const l = nuq.natija.filter((n) => n.bitim_id != null && rol.has(n.bitim_id));
    qismlar.push(l.map((n) => nuqsonDan(n, rol.get(n.bitim_id as number) ?? null, obyektId)));
    if (nuq.natija.length >= NUQSON_LIMIT) toliqEmas = true;
  } else yetishmaydi.push({ manba: 'nuqsonlar', sabab: !bit.ok ? bit.error : !nuq.ok ? nuq.error : '' });

  // Bazada hali yoqilmagan bo'lsa jim (bu manba hali yo'q); boshqa xato «yetishmaydi» bo'lib aytiladi.
  if (kaf.ok) {
    qismlar.push(kaf.natija.map(kafolatDan));
    if (kaf.natija.length >= KAFOLAT_LIMIT) toliqEmas = true;
  } else if (kaf.code !== 'FUNKSIYA_YOQ') yetishmaydi.push({ manba: 'kafolat', sabab: kaf.error });

  if (qismlar.length === 0) {
    // Hech narsa o'qilmadi: xato sifatida ko'tariladi (bo'sh ro'yxat «kamchilik yo'q» bo'lib ko'rinmasin).
    throw Object.assign(new Error(yetishmaydi[0].sabab), { code: /403|ruxsat/i.test(yetishmaydi[0].sabab) ? 'HTTP_403' : undefined });
  }
  return birlashtir(qismlar, yetishmaydi, toliqEmas);
}

/* Obyekt bo'yicha BIR MARTA o'qiladi: 60 s xotira keshi + bir vaqtdagi so'rovlar birlashadi (ro'yxat va sonlar bitta o'qishni baham ko'radi).
   QueryClientProvider talab qilinmaydi (F-2 va boshqa sahifalarda provider yo'q). */
const KESH_MS = 60_000;
const kesh = new Map<string, { t: number; p: Promise<KamchilikToplam> }>();
export function kamchiliklarKeshdan(kompaniyaId: number, obyektId: number, hozir: number = Date.now()): Promise<KamchilikToplam> {
  const kalit = `${kompaniyaId}:${obyektId}`;
  const bor = kesh.get(kalit);
  if (bor && hozir - bor.t < KESH_MS) return bor.p;
  const p = kamchiliklarOl(kompaniyaId, obyektId);
  kesh.set(kalit, { t: hozir, p });
  p.catch(() => { if (kesh.get(kalit)?.p === p) kesh.delete(kalit); }); // xato keshlanmaydi
  return p;
}
export const kamchilikKeshiniTozala = () => kesh.clear();

/* Mehnat muhofazasi choralari (20270212014300, t2_hse_chora) — alohida manba, o'z keshi bilan (asosiy ikki manba o'qishiga qo'shilmaydi).
   Baza yoqilmagan bo'lsa — jim (bu manba hali yo'q); boshqa xato — «yetishmaydi» bo'lib aytiladi. */
export type HseChoraManba = { royxat: Kamchilik[]; yetishmaydi: YetishmaydiManba | null };
const hseKesh = new Map<string, { t: number; p: Promise<HseChoraManba> }>();
export function hseChoralarKeshdan(kompaniyaId: number, obyektId: number, hozir: number = Date.now()): Promise<HseChoraManba> {
  const kalit = `${kompaniyaId}:${obyektId}`;
  const bor = hseKesh.get(kalit);
  if (bor && hozir - bor.t < KESH_MS) return bor.p;
  const p = hseKengaytmaOl(kompaniyaId, obyektId, 'choralar').then((r): HseChoraManba => (r.ok
    ? { royxat: r.choralar.map((c) => hseChoraDan(c, obyektId)), yetishmaydi: null }
    : { royxat: [], yetishmaydi: r.qollanmagan || hseQollanmagan(r.error) ? null : { manba: 'hse', sabab: r.error } }));
  hseKesh.set(kalit, { t: hozir, p });
  void p.then((x) => { if (x.yetishmaydi && hseKesh.get(kalit)?.p === p) hseKesh.delete(kalit); });
  return p;
}
export function useHseChoralar(kompaniyaId: number | null | undefined, obyektId: number | null | undefined): HseChoraManba | null {
  const [h, setH] = useState<HseChoraManba | null>(null);
  useEffect(() => {
    if (!kompaniyaId || !obyektId) { setH(null); return; }
    let bekor = false;
    void hseChoralarKeshdan(kompaniyaId, obyektId).then((x) => { if (!bekor) setH(x); });
    return () => { bekor = true; };
  }, [kompaniyaId, obyektId]);
  return h;
}
/** Asosiy to'plamga HSE choralarini qo'shadi (sof). */
export const hseBilanBirlashtir = (d: KamchilikToplam, h: HseChoraManba | null): KamchilikToplam =>
  !h ? d : { ...d, royxat: [...d.royxat, ...h.royxat], yetishmaydi: h.yetishmaydi ? [...d.yetishmaydi, h.yetishmaydi] : d.yetishmaydi };

export type KamchilikHolati ={ data: KamchilikToplam | null; isLoading: boolean; isError: boolean; error: unknown };
export function useKamchiliklar(kompaniyaId: number | null | undefined, obyektId: number | null | undefined): KamchilikHolati {
  const [h, setH] = useState<KamchilikHolati>({ data: null, isLoading: true, isError: false, error: null });
  useEffect(() => {
    if (!kompaniyaId || !obyektId) { setH({ data: null, isLoading: false, isError: false, error: null }); return; }
    let bekor = false;
    setH({ data: null, isLoading: true, isError: false, error: null });
    kamchiliklarKeshdan(kompaniyaId, obyektId).then(
      (data) => { if (!bekor) setH({ data, isLoading: false, isError: false, error: null }); },
      (error: unknown) => { if (!bekor) setH({ data: null, isLoading: false, isError: true, error }); },
    );
    return () => { bekor = true; };
  }, [kompaniyaId, obyektId]);
  return h;
}
