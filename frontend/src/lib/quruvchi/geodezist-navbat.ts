/**
 * Geodezist navbati: yozuv AVVAL telefonga saqlanadi, keyin yuboriladi (usta va darvoza navbati bilan bir mexanizm, alohida ombor).
 * Fayl navbatda turadi va bir marta yuklanadi (fotoOperationId — server takrorni taniydi); yozuv o'z operation_id bilan, ikki marta yozilmaydi.
 * Umumiy telefon: har yozuvda egasi (aktorId) bor — boshqa odam nomidan yuborilmaydi.
 */
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { yangiOperationId } from '../../api/supabase';
import { geodezYoz, ijroSxemaYoz, type SifatYozNatija } from '../../api/t2-sifat';
import { chokishYoz, hajmYoz, type ChokishYuki, type HajmYuki } from '../../api/t2-geodezist';
import type { GeodezTur } from './sifat';
import { navbatOmbori, navbatniYubor, type NavbatOmbor, type NavbatYozuv, type SyncHisobot, type YuborNatija } from '../usta/navbat';

export const GEODEZIST_DB = 'qurai-geodezist-navbat';
type SxemaForma = Parameters<typeof ijroSxemaYoz>[0]['forma'];
type GeodezForma = Parameters<typeof geodezYoz>[0]['forma'];
export type GeodezYuk = { aktorId: number; aosrId: number | null; qatorId: number | null; ish: string | null; navbatKaliti: string }
  & ({ shakl: 'sxema'; forma: SxemaForma } | { shakl: 'geodez'; forma: GeodezForma & { tur: GeodezTur } } | { shakl: 'hajm'; forma: HajmYuki } | { shakl: 'chokish'; forma: ChokishYuki });

export const ombor = (): NavbatOmbor => navbatOmbori(GEODEZIST_DB);
export const yukOl = (y: NavbatYozuv): GeodezYuk => y.payload as unknown as GeodezYuk;

export function yangiGeodezYozuvi(p: { kompaniyaId: number; obyektId: number; yuk: GeodezYuk; fayl: File | null }): NavbatYozuv {
  return { id: yangiOperationId(), tur: 'geodez', kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, payload: { ...p.yuk, faylNom: p.fayl?.name ?? null } as unknown as Record<string, unknown>,
    foto: p.fayl, fotoOperationId: p.fayl ? yangiOperationId() : undefined, yaratildi: Date.now(), urinish: 0, xato: null };
}

/** Yuborilgan cho'kish siklidagi chegaradan oshgan markalar (yozuv id -> soni). */
export const OSHGAN = new Map<string, number>();

/** Fayl yuklashda qat'iy rad: qayta urinish foydasiz. Qolgani (tarmoq, reyestr, sessiya) — vaqtinchalik. */
const FAYL_RAD = /^(GEODEZ_FAQAT_SXEMA|OBYEKT_BIRIKTIRILMAGAN|FILE_TOO_LARGE|MIME_REJECTED|EMPTY_FILE|PERMISSION_DENIED|DOCUMENT_CONT.*|TARGET_SCOPE_INVALID|SIZE_MISMATCH|HASH_FAILED|DISK_KVOTA.*)$/;

export function geodezistYuboruvchi(o: NavbatOmbor) {
  return async (y: NavbatYozuv): Promise<YuborNatija> => {
    const p = yukOl(y);
    if (y.foto && y.fotoHujjatId == null) {
      const nom = String((y.payload as { faylNom?: unknown }).faylNom ?? 'sxema');
      const f = await hujjatYukla({ file: y.foto instanceof File ? y.foto : new File([y.foto], nom, { type: y.foto.type }), kompaniyaId: y.kompaniyaId, obyektId: y.obyektId,
        documentType: p.shakl === 'sxema' ? 'ijro_sxema' : 'geodezik_akt', operationId: y.fotoOperationId });
      if (!f.ok) return { ok: false, qayta: !FAYL_RAD.test(f.code), xato: f.xato || f.code };
      /* Fayl ketdi: keyingi urinishda qayta yuklanmaydi (navbatniYubor shu obyektni saqlaydi). Baytlar yozuv ketguncha qoladi — rad bo'lsa «Tuzatish»da kerak. */
      y.fotoHujjatId = f.data.document_id; await o.yangila(y);
    }
    const asos = { kompaniyaId: y.kompaniyaId, obyektId: y.obyektId, aosrId: p.aosrId, qatorId: p.qatorId, documentId: y.fotoHujjatId ?? null, operationId: y.id };
    const r: SifatYozNatija = p.shakl === 'sxema' ? await ijroSxemaYoz({ ...asos, forma: p.forma }) : p.shakl === 'hajm' ? await hajmYoz({ ...asos, forma: p.forma })
      : p.shakl === 'chokish' ? await chokishYoz({ ...asos, forma: p.forma }) : await geodezYoz({ ...asos, forma: p.forma });
    /* Chegaradan oshgan marka soni ekranga qaytsin (yozuv navbatdan o'chadi). */
    if (r.ok && typeof r.xom?.oshgan === 'number' && r.xom.oshgan > 0) OSHGAN.set(y.id, r.xom.oshgan);
    return r.ok ? { ok: true } : { ok: false, qayta: r.vaqtincha === true || r.yoq, xato: r.xato };
  };
}

/** Faqat shu odamning yozuvlari. */
export function geodezistYubor(o: NavbatOmbor, aktorId: number): Promise<SyncHisobot> {
  const faqat: NavbatOmbor = { ...o, hammasi: async () => (await o.hammasi()).filter((y) => yukOl(y).aktorId === aktorId) };
  return navbatniYubor(faqat, geodezistYuboruvchi(o), undefined, `geodezist:${aktorId}`);
}
