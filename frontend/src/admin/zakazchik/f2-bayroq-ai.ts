/**
 * f2-bayroq-ai.ts — F-2 qizil bayroq paneli uchun AI izohi (egasi 2026-12-05: «AI eng kuchli tomon, F-2 bayroqlarini AI izohlasin»).
 * Sof yordamchilar (DOM/fetch yo'q): AI ga beriladigan kontekst va brauzerdagi o'qish vositasi.
 * Mavjud: `AiYordamchiPanel` + `agentSikli` (`/api/smeta-ai` `sahifa_suhbat`). Oraliq: 'f2' sahifa turi ishlatiladi —
 * Platforma 'nazorat' turini bergach (P15) faqat `sahifa` almashtiriladi. Buyurtmachi ko'rinishida yozuv amali YO'Q.
 */
import type { TaqdimQisqa } from '../../api/t2-tomon';
import type { F2Muammo, F2Tekshiruv } from '../../api/t2-nazorat';
import type { OqishSorovi, SahifaAmal } from '../../lib/ai-yordamchi/protokol';

export type BayroqAiNatija = { taqdim: Pick<TaqdimQisqa, 'id' | 'nom' | 'obyekt_nom' | 'qarshi_nom' | 'oy'>; tekshiruv: F2Tekshiruv | null; xato: string | null };

const MUAMMO_NOMI: Record<F2Muammo, string> = {
  akt_yoq: 'yashirin ish, АОСР yo‘q',
  akt_kutmoqda: 'АОСР hali tasdiqlanmagan',
  hajm_oshgan: 'F-2 hajmi fakt hajmidan katta',
};

/** Kontekstda har akt uchun ko'rsatiladigan muammoli qatorlar soni (qolgani `tekshir` vositasi bilan o'qiladi). */
export const KONTEKST_QATOR = 8;
/** `tekshir` vositasi bitta akt uchun qaytaradigan qatorlar chegarasi. */
export const OQISH_QATOR = 40;

const son = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : String(v));

function qatorMatn(m: F2Tekshiruv['muammolar'][number]): string {
  const nom = [m.kod, m.nom].filter(Boolean).join(' ') || `#${m.qator_id}`;
  return `- [#${m.qator_id}] ${nom} (${m.birlik ?? '—'}): ${MUAMMO_NOMI[m.muammo]}; F-2 hajmi ${son(m.f2_hajm)}, fakt ${son(m.fakt_hajm)}${m.akt_holat ? `, АОСР holati: ${m.akt_holat}` : ''}`;
}

function aktSarlavha(n: BayroqAiNatija): string {
  const q = n.taqdim;
  return `АКТ [${q.id}] «${q.nom}» · ${q.qarshi_nom ?? '—'} · ${q.obyekt_nom ?? '—'} · ${q.oy ?? '—'}`;
}

function xulosaMatn(x: F2Tekshiruv['xulosa']): string {
  const fakt = x.fakt_korinadi ? `hajm faktdan katta: ${son(x.hajm_oshgan)}, fakt yozilmagan: ${son(x.fakt_yoq)}` : 'pudratchi fakt hajmini ochmagan (faqat АОСР qamrovi tekshirildi)';
  return `jami qator ${x.jami_qator}, yashirin ish qatori ${x.yashirin_qator}; АОСР tasdiqlangan ${x.akt_tasdiqlangan}, kutmoqda ${x.akt_kutmoqda}, yo‘q ${x.akt_yoq}; ${fakt}`;
}

/** AI ga sahifa xulosasi: rol, vazifa chegarasi va har akt bo'yicha server tekshiruvi (yangi hisob yo'q). */
export function bayroqAiKontekst(natijalar: readonly BayroqAiNatija[]): string {
  const bosh = [
    'KO‘RINISH: BUYURTMACHI / TEXNIK NAZORAT. Bu F-2 tayyorlash EMAS: foydalanuvchi pudratchi yuborgan F-2 aktlari bo‘yicha qaror chiqaradi.',
    'VAZIFA: qizil bayroqlarni oddiy tilda izohlang — har bayroq nimani anglatadi, qaysi ishlar, qanchalik jiddiy, qaror oldidan pudratchidan aynan nima so‘rash kerak (АОСР, ijro sxemasi, fakt).',
    'Faqat quyidagi server tekshiruvi va `tekshir` vositasi natijasiga tayaning; raqam o‘ylab topilmaydi; noma’lum — «—» (0 emas).',
    'AMAL TAKLIF QILMANG (f2_hajm, narx, faktdan_ol yo‘q): bu ko‘rinishda yozuv yo‘q. Bayroq — ogohlantirish, qaror bloklanmaydi.',
    'Vositalar: tekshir (arg: akt id) — aktning barcha muammoli qatorlari; holat — barcha aktlar xulosasi.',
  ].join('\n');
  if (!natijalar.length) return `${bosh}\n\nQaror kutayotgan F-2 akti yo‘q.`;
  const aktlar = natijalar.map((n) => {
    if (!n.tekshiruv) return `${aktSarlavha(n)}\n  tekshiruv ochilmadi${n.xato ? `: ${n.xato}` : ''}`;
    const m = n.tekshiruv.muammolar;
    const qatorlar = m.slice(0, KONTEKST_QATOR).map(qatorMatn).join('\n');
    const qoldi = m.length > KONTEKST_QATOR ? `\n  … yana ${m.length - KONTEKST_QATOR} qator (tekshir ${n.taqdim.id})` : '';
    return `${aktSarlavha(n)}\n  ${xulosaMatn(n.tekshiruv.xulosa)}${m.length ? `\n${qatorlar}${qoldi}` : '\n  muammo yo‘q (toza)'}`;
  });
  return `${bosh}\n\n${aktlar.join('\n\n')}`;
}

/** Brauzerdagi o'qish vositasi: faqat allaqachon olingan tekshiruv ustida (yangi so'rov yo'q). */
export function bayroqAiOqi(natijalar: readonly BayroqAiNatija[], s: OqishSorovi): string {
  if (s.vosita === 'holat') {
    return natijalar.map((n) => `${aktSarlavha(n)}: ${n.tekshiruv ? xulosaMatn(n.tekshiruv.xulosa) : 'tekshiruv ochilmadi'}`).join('\n') || 'Qaror kutayotgan F-2 akti yo‘q.';
  }
  if (s.vosita === 'tekshir') {
    const arg = (s.arg ?? '').trim().toLowerCase();
    const id = Number(arg.replace(/[^\d]/g, ''));
    const n = natijalar.find((x) => (id > 0 && x.taqdim.id === id) || (arg && x.taqdim.nom.toLowerCase().includes(arg)));
    if (!n) return `Akt topilmadi: «${s.arg ?? ''}». Mavjud aktlar: ${natijalar.map((x) => `[${x.taqdim.id}] ${x.taqdim.nom}`).join('; ') || '—'}`;
    if (!n.tekshiruv) return `${aktSarlavha(n)}: tekshiruv ochilmadi${n.xato ? ` (${n.xato})` : ''}`;
    const m = n.tekshiruv.muammolar;
    const qoldi = m.length > OQISH_QATOR ? `\n… yana ${m.length - OQISH_QATOR} qator` : '';
    return `${aktSarlavha(n)}\n${xulosaMatn(n.tekshiruv.xulosa)}\n${m.slice(0, OQISH_QATOR).map(qatorMatn).join('\n') || 'muammo yo‘q'}${qoldi}`;
  }
  return `«${s.vosita}» vositasi buyurtmachi ko‘rinishida yo‘q. Mavjud: tekshir (akt id), holat.`;
}

/** Buyurtmachi ko'rinishida har qanday amal taklifi yaroqsiz (ko'rsatiladi, lekin tanlab bo'lmaydi). */
export const bayroqAiAmalTekshir = (_a: SahifaAmal): string => 'Buyurtmachi ko‘rinishida AI yozuv amalini bajarmaydi — faqat izohlaydi.';
