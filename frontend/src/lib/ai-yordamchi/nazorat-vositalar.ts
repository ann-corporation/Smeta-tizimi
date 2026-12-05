/**
 * Nazorat / qabul sahifalari AI yordamchisining o'qish vositalari (P15) — FAQAT O'QISH.
 * Yangi so'rov yo'q: mavjud nazorat o'qishlari natijasini model uchun qisqa matnga aylantiradi.
 *  - tekshir (nazorat): `f2TekshiruvOl` (/api/tomon `f2_tekshiruv`) — АОСР yo'q / kutmoqda / hajm faktdan katta;
 *  - holat (nazorat, qabul): `nazoratUyOl` (/api/tomon `nazorat_uy`);
 *  - tekshir (qabul): yuqoridagi ikkalasi + АОСР ko'rigi laboratoriya protokollari (`aosrKorikOl`) dan chek-list.
 * Ma'lumot ko'rinmasa (null) — «ko'rinmaydi» deb yoziladi, 0 deb emas.
 */
import type { AosrKorik, F2Muammo, F2Tekshiruv, NazoratObyektSon, NazoratUy } from '../../api/t2-nazorat';
import type { OqishSorovi } from './protokol';

const MUAMMO: Record<F2Muammo, string> = {
  akt_yoq: 'АОСР yo‘q (yashirin ish, imzolangan АОСР yo‘q)',
  akt_kutmoqda: 'АОСР kutmoqda (taqdim etilgan, tasdiqlanmagan)',
  hajm_oshgan: 'hajm faktdan katta',
};
const son = (v: number | null | undefined) => (v == null ? 'ko‘rinmaydi' : String(v));

export function nazoratTekshirMatni(d: F2Tekshiruv | null): string {
  if (!d) return 'F-2 tekshiruvi ma’lumoti yo‘q (akt tanlanmagan yoki ochilmagan).';
  const x = d.xulosa;
  const bosh = `F-2 akt [#${d.akt_id}]: qatorlar ${x.jami_qator}, yashirin ${x.yashirin_qator}; АОСР tasdiqlangan ${x.akt_tasdiqlangan}, kutmoqda ${x.akt_kutmoqda}, yo‘q ${x.akt_yoq}; `
    + (x.fakt_korinadi ? `hajmi faktdan katta ${son(x.hajm_oshgan)}, fakti yo‘q ${son(x.fakt_yoq)}.` : 'pudratchi fakt hajmini ochmagan — faqat АОСР qamrovi tekshirildi.');
  if (!d.muammolar.length) return `${bosh}\nOgohlantirish yo‘q.`;
  return `${bosh}\n${d.muammolar.slice(0, 60).map((m) =>
    `[#${m.qator_id}] ${[m.kod, m.nom].filter(Boolean).join(' · ') || '—'} | ${m.birlik ?? '—'} | F-2 ${son(m.f2_hajm)} | fakt ${son(m.fakt_hajm)} | ${MUAMMO[m.muammo]}`).join('\n')}`;
}

const obyektSatr = (o: NazoratObyektSon) =>
  `obyekt [#${o.obyekt_id}]: АОСР kutmoqda ${o.aosr_kutayotgan}, F-2 kutmoqda ${o.f2_kutayotgan}, ochiq predpisaniya ${o.ochiq_pred} (kechikkan ${o.kechikkan}), qayta tekshiruvda ${o.tekshirishda}, oxirgi tekshiruv ${o.oxirgi_tekshiruv ?? 'yo‘q'}`;

export function nazoratHolatMatni(uy: NazoratUy | null, obyektId?: number | null): string {
  if (!uy) return 'Nazorat xulosasi yuklanmadi.';
  const j = uy.jami;
  const obyektlar = obyektId ? uy.obyektlar.filter((o) => o.obyekt_id === obyektId) : uy.obyektlar;
  return [`Jami: АОСР kutmoqda ${j.aosr_kutayotgan}, F-2 kutmoqda ${j.f2_kutayotgan}, ochiq predpisaniya ${j.pred_ochiq}, qayta tekshiruvda ${j.pred_qayta_tekshiruv}, kechikkan ${j.pred_kechikkan}, bugungi tekshiruv ${j.bugungi_tekshiruv}, qoralama ${j.qoralama_tekshiruv}.`,
    ...obyektlar.slice(0, 30).map(obyektSatr)].join('\n');
}

export type QabulManba = { obyekt: NazoratObyektSon | null; f2: F2Tekshiruv | null; lab: AosrKorik['protokollar'] | null };

/** Qabul chek-listi: har band «yopiq» / «ochiq» / «tekshirib bo'lmadi» (ma'lumot yo'q — tayyor deb hisoblanmaydi). */
export function qabulTekshirMatni(m: QabulManba): string {
  const band = (nom: string, ochiq: number | null, tafsil: string) => `- ${nom}: ${ochiq == null ? 'TEKSHIRIB BO‘LMADI' : ochiq === 0 ? 'yopiq' : `OCHIQ (${ochiq})`}${tafsil ? ` — ${tafsil}` : ''}`;
  const o = m.obyekt;
  const f2Muammo = m.f2 ? m.f2.muammolar.length : null;
  const labMosEmas = m.lab ? m.lab.filter((p) => p.natija === 'mos_emas') : null;
  const labKutil = m.lab ? m.lab.filter((p) => p.natija === 'kutilmoqda').length : null;
  const qatorlar = [
    band('АОСР', o ? o.aosr_kutayotgan + (m.f2?.xulosa.akt_yoq ?? 0) : null, o ? `kutmoqda ${o.aosr_kutayotgan}${m.f2 ? `, F-2 dagi АОСР siz yashirin ish ${m.f2.xulosa.akt_yoq}` : ''}` : ''),
    band('F-2', o ? o.f2_kutayotgan + (f2Muammo ?? 0) : null, o ? `tasdiq kutmoqda ${o.f2_kutayotgan}${m.f2 ? `, belgili qator ${f2Muammo}` : ''}` : ''),
    band('Ochiq murojaat (predpisaniya)', o ? o.ochiq_pred + o.tekshirishda : null, o ? `ochiq ${o.ochiq_pred}, qayta tekshiruvda ${o.tekshirishda}, kechikkan ${o.kechikkan}` : ''),
    band('Laboratoriya «mos emas»', labMosEmas ? labMosEmas.length : null,
      labMosEmas ? [...labMosEmas.slice(0, 20).map((p) => `[#${p.id}] ${[p.raqam, p.sinov_turi, p.konstruksiya, p.marka].filter(Boolean).join(' · ')}`), ...(labKutil ? [`natija kutilmoqda ${labKutil}`] : [])].join('; ') : ''),
  ];
  return [`Qabul chek-listi${o ? ` (obyekt [#${o.obyekt_id}])` : ''}:`, ...qatorlar, ...(m.f2?.muammolar.length ? ['F-2 belgilari:', nazoratTekshirMatni(m.f2)] : [])].join('\n');
}

export type NazoratOqishManba = { uy: NazoratUy | null; f2: F2Tekshiruv | null; lab: AosrKorik['protokollar'] | null; obyektId: number | null };

/** Bitta o'qish so'rovini bajaradi (ma'lumot brauzerda allaqachon yuklangan). Noma'lum vosita — bo'sh javob. */
export function nazoratOqi(sahifa: 'nazorat' | 'qabul', d: NazoratOqishManba, s: OqishSorovi): string {
  if (s.vosita === 'holat') return nazoratHolatMatni(d.uy, d.obyektId);
  if (s.vosita !== 'tekshir') return 'Bu vosita bu sahifada yo‘q.';
  if (sahifa === 'nazorat') return nazoratTekshirMatni(d.f2);
  const obyekt = d.uy?.obyektlar.find((o) => o.obyekt_id === d.obyektId) ?? null;
  return qabulTekshirMatni({ obyekt, f2: d.f2, lab: d.lab });
}
