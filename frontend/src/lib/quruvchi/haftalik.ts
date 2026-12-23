/**
 * quruvchi/haftalik.ts — rahbar uchun HAFTALIK holat xulosasi (obyekt bo'yicha): bajarilgan ishlar, odam-kun, brigadalar, texnika reyslari,
 * kelgan materiallar, АОСР, laboratoriya, remarklar, grafik kechikishi. Pul yo'q.
 *
 * «Bir marta hisobla» (egasi qoidasi): natija manba izi (fingerprint) bilan saqlanadi. Yopilgan hafta (oxiri bugundan oldin) keshdan
 * O'QILADI — manbalar qayta so'ralmaydi; joriy hafta manbalari o'qiladi, lekin iz o'zgarmagan bo'lsa natija qayta hisoblanmaydi (kesh).
 * «Qayta tekshirish» — majburiy qayta o'qish. Iz — manba ma'lumotining FNV-1a xeshi (o'qilmagan manba sababi ham izga kiradi).
 */
import { jurnalYigish, type ManbaToplam } from '../ish-jurnali/yigish';
import { kun10, type BirlikJami } from './umumiy';

export type Haftalik = {
  dan: string; gacha: string;
  ish: { kunlar: number; qatorlar: number; jami: BirlikJami[] } | null;
  odam: { odamKun: number; ortacha: number | null; eng: number } | null;
  brigada: { soni: number } | null;
  texnika: { reys: number; mashina: number } | null;
  material: { kirim: number; turlar: number } | null;
  aosr: { yangi: number; tasdiqlangan: number } | null;
  lab: { jami: number; mosEmas: number } | null;
  remark: { berildi: number; yopildi: number; ochiqMuddatiOtgan: number } | null;
  grafik: { kechikmoqda: number } | null;
  /** Faqat to'xtalish manbasi berilganda (server yangilangan): soat va eng ko'p sabab. null — manba o'qilmadi. */
  prostoy?: { soni: number; soat: number; sabablar: Array<{ sabab: string; soat: number }> } | null;
  yoq: Array<{ bolim: string; sabab: string }>;
};

const MOS_EMAS = /не соответ|mos emas|mos_emas/i;

export function haftalikHisobla(m: ManbaToplam, dan: string, gacha: string, grafik: { ok: true; kechikmoqda: number } | { ok: false; sabab: string }): Haftalik {
  const j = jurnalYigish(m, dan, gacha);
  const yoq: Haftalik['yoq'] = j.yoq.map((x) => ({ bolim: x.bolim, sabab: x.sabab }));
  if (!grafik.ok) yoq.push({ bolim: 'grafik', sabab: grafik.sabab });
  const ishKunlari = j.kunlar.filter((k) => k.ishlar.length > 0);
  const odamlarKun = j.kunlar.map((k) => k.odamlar.length).filter((n) => n > 0);
  const odamKun = odamlarKun.reduce((a, b) => a + b, 0);
  const remark = m.murojaat.ok ? (() => {
    const l = m.murojaat.qatorlar;
    const ichida = (s: string | null) => { const k = kun10(s); return k != null && k >= dan && k <= gacha; };
    return {
      berildi: l.filter((x) => ichida(x.berildi)).length,
      yopildi: l.filter((x) => ichida(x.yopildi)).length,
      ochiqMuddatiOtgan: l.filter((x) => x.holat !== 'yopildi' && x.holat !== 'bekor' && kun10(x.muddat) != null && kun10(x.muddat)! <= gacha).length,
    };
  })() : null;
  return {
    dan, gacha,
    ish: m.fakt.ok ? { kunlar: ishKunlari.length, qatorlar: new Set(m.fakt.qatorlar.filter((f) => f.sana >= dan && f.sana <= gacha).map((f) => f.qatorId)).size, jami: j.jami } : null,
    odam: m.odam.ok ? { odamKun, ortacha: odamlarKun.length ? Math.round((odamKun / odamlarKun.length) * 10) / 10 : null, eng: odamlarKun.length ? Math.max(...odamlarKun) : 0 } : null,
    brigada: m.naryad.ok ? { soni: new Set(j.kunlar.flatMap((k) => k.brigadalar.map((b) => `${b.usta}|${b.brigada ?? ''}`))).size } : null,
    texnika: m.texnika.ok ? { reys: j.kunlar.reduce((a, k) => a + k.texnika.length, 0), mashina: new Set(j.kunlar.flatMap((k) => k.texnika.map((x) => x.raqam ?? x.nom))).size } : null,
    material: m.material.ok ? { kirim: j.kunlar.reduce((a, k) => a + k.materiallar.length, 0), turlar: new Set(j.kunlar.flatMap((k) => k.materiallar.map((x) => `${x.nomi}|${x.birlik}`))).size } : null,
    aosr: m.aosr.ok ? { yangi: j.kunlar.reduce((a, k) => a + k.aosr.filter((x) => x.holat === 'yangi').length, 0), tasdiqlangan: j.kunlar.reduce((a, k) => a + k.aosr.filter((x) => x.holat === 'tasdiqlangan' || x.holat === 'qogoz').length, 0) } : null,
    lab: m.lab.ok ? { jami: j.kunlar.reduce((a, k) => a + k.lab.length, 0), mosEmas: j.kunlar.reduce((a, k) => a + k.lab.filter((x) => MOS_EMAS.test(x.natija)).length, 0) } : null,
    remark,
    grafik: grafik.ok ? { kechikmoqda: grafik.kechikmoqda } : null,
    ...(m.prostoy ? { prostoy: prostoyHafta(m.prostoy, dan, gacha) } : {}),
    yoq,
  };
}

function prostoyHafta(p: NonNullable<ManbaToplam['prostoy']>, dan: string, gacha: string): Haftalik['prostoy'] {
  if (!p.ok) return null;
  const l = p.qatorlar.filter((x) => x.sana >= dan && x.sana <= gacha);
  const m = new Map<string, number>();
  for (const x of l) m.set(x.sabab, Math.round(((m.get(x.sabab) ?? 0) + x.soat) * 1000) / 1000);
  return { soni: l.length, soat: Math.round(l.reduce((a, x) => a + x.soat, 0) * 1000) / 1000, sabablar: [...m].map(([sabab, soat]) => ({ sabab, soat })).sort((a, b) => b.soat - a.soat || a.sabab.localeCompare(b.sabab)) };
}

/** FNV-1a 32-bit (hex). Kriptografik emas — faqat «o'zgardimi» belgisi. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export const manbaIzi = (m: ManbaToplam, grafik: unknown): string => fnv1a(JSON.stringify([m, grafik]));

export type HaftalikKesh = { v: 1; iz: string; hisoblandi: string; natija: Haftalik };
type Ombor = Pick<Storage, 'getItem' | 'setItem'>;
export const keshKaliti = (kompaniyaId: number, obyektId: number, dan: string) => `qurai.quruvchi.hafta.v1:${kompaniyaId}:${obyektId}:${dan}`;

export function keshOqi(o: Ombor | null | undefined, kalit: string): HaftalikKesh | null {
  try {
    const x = JSON.parse(o?.getItem(kalit) ?? 'null') as HaftalikKesh | null;
    return x && x.v === 1 && typeof x.iz === 'string' && x.natija && typeof x.natija.dan === 'string' ? x : null;
  } catch { return null; }
}
export function keshYoz(o: Ombor | null | undefined, kalit: string, k: HaftalikKesh): void {
  try { o?.setItem(kalit, JSON.stringify(k)); } catch { /* kvota / xususiy rejim — kesh yo'q, natija baribir ko'rsatiladi */ }
}

export type HaftalikManba = 'kesh_yopiq_hafta' | 'kesh_iz_mos' | 'hisoblandi';
/**
 * Yagona oqim: kesh -> (kerak bo'lsa) manbalarni o'qish -> iz solishtirish -> (o'zgargan bo'lsa) hisoblash va saqlash.
 * `oqi` faqat zarur bo'lganda chaqiriladi.
 */
export async function haftalikOl(p: {
  ombor: Ombor | null | undefined; kalit: string; dan: string; gacha: string; bugun: string; majburiy?: boolean; hozir?: () => string;
  oqi: () => Promise<{ manba: ManbaToplam; grafik: { ok: true; kechikmoqda: number } | { ok: false; sabab: string } }>;
}): Promise<{ natija: Haftalik; manba: HaftalikManba; hisoblandi: string }> {
  const bor = keshOqi(p.ombor, p.kalit);
  const yopiq = p.gacha < p.bugun;
  // Yopilgan hafta keshdan — faqat to'liq natija bo'lsa (biror manba o'qilmagan bo'lsa qayta urinadi).
  if (bor && yopiq && !p.majburiy && bor.natija.yoq.length === 0) return { natija: bor.natija, manba: 'kesh_yopiq_hafta', hisoblandi: bor.hisoblandi };
  const { manba, grafik } = await p.oqi();
  const iz = manbaIzi(manba, grafik);
  if (bor && bor.iz === iz) return { natija: bor.natija, manba: 'kesh_iz_mos', hisoblandi: bor.hisoblandi };
  const natija = haftalikHisobla(manba, p.dan, p.gacha, grafik);
  const hisoblandi = (p.hozir ?? (() => new Date().toISOString()))();
  // To'liq bo'lmagan natija ham saqlanadi (iz sababni ham o'z ichiga oladi — manba tiklansa iz o'zgaradi va qayta hisoblanadi).
  keshYoz(p.ombor, p.kalit, { v: 1, iz, hisoblandi, natija });
  return { natija, manba: 'hisoblandi', hisoblandi };
}
