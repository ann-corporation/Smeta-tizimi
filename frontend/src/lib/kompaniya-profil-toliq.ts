/**
 * Kompaniya profilining to'liqligi (sof): qaysi maydon bo'sh va NIMA UCHUN kerak. Foydalanuvchiga «to'ldiring» deb emas,
 * «bu hujjatda ishlatiladi» deb aytiladi — shunda bir marta kiritadi va tizim hamma joyda ishlatadi.
 * Bilmagan narsa to'qilmaydi: bo'sh qolgan maydon ro'yxatda ko'rinadi.
 */
export type ProfilMaydonlari = {
  nom?: string | null; toliq_nom?: string | null; inn?: string | null; manzil?: string | null; rahbar?: string | null;
  rahbar_lavozimi?: string | null; bosh_hisobchi?: string | null; telefon?: string | null; bank?: string | null;
  hisob_raqam?: string | null; mfo?: string | null; oked?: string | null;
};

export type ProfilYetishmaydi = { kalit: keyof ProfilMaydonlari; nom: string; nimaUchun: string };

const bos = (x: string | null | undefined) => !String(x ?? '').trim();

/** Maydon tavsifi: (kalit, nomi, nima uchun). Matnlar t() ga o'tkaziladi (kalit sifatida o'zbek lotin). */
export const PROFIL_TALAB: ReadonlyArray<{ kalit: keyof ProfilMaydonlari; nom: string; nimaUchun: string; faqatYangi?: boolean }> = [
  { kalit: 'toliq_nom', nom: 'To‘liq nom', nimaUchun: 'Barcha hujjat sarlavhalarida' },
  { kalit: 'inn', nom: 'STIR', nimaUchun: 'F-2, F-3 va shartnomalarda; tender va katta to‘lovlar uchun' },
  { kalit: 'manzil', nom: 'Manzil', nimaUchun: 'F-3 sarlavhasi va shartnomada' },
  { kalit: 'rahbar', nom: 'Rahbar F.I.Sh.', nimaUchun: 'Hujjatlardagi imzo blokida' },
  { kalit: 'rahbar_lavozimi', nom: 'Rahbar lavozimi', nimaUchun: 'Imzo blokida lavozim sifatida (Direktor, Boshqaruvchi…)', faqatYangi: true },
  { kalit: 'bosh_hisobchi', nom: 'Bosh hisobchi F.I.Sh.', nimaUchun: 'F-3 dagi «Гл. бухгалтер» imzosida — ikkala tomon uchun ham shu yerdan olinadi', faqatYangi: true },
  { kalit: 'bank', nom: 'Bank', nimaUchun: 'F-3 titulida to‘lov rekvizitlari sifatida' },
  { kalit: 'hisob_raqam', nom: 'Hisob raqam', nimaUchun: 'F-3 titulida va schyotlarda' },
  { kalit: 'mfo', nom: 'MFO', nimaUchun: 'F-3 titulida to‘lov rekvizitlari sifatida' },
  { kalit: 'oked', nom: 'OKED', nimaUchun: 'F-3 (счет-фактура) titulida', faqatYangi: true },
];

/**
 * @param yangiMaydonlarBor — server yangi ustunlarni (rahbar_lavozimi, bosh_hisobchi, oked) qaytarayotgan bo'lsa true.
 *   Migratsiya qo'llanmagan bo'lsa bu maydonlar so'ralmaydi (ularni saqlab bo'lmaydi).
 */
export function profilYetishmaydi(p: ProfilMaydonlari | null | undefined, yangiMaydonlarBor = true): ProfilYetishmaydi[] {
  if (!p) return [];
  return PROFIL_TALAB
    .filter((m) => yangiMaydonlarBor || !m.faqatYangi)
    // To'liq nom bo'sh, lekin kompaniya nomi bor bo'lsa — hujjatlarda nom ishlatiladi; bo'sh deb hisoblanmaydi.
    .filter((m) => bos(p[m.kalit]) && !(m.kalit === 'toliq_nom' && !bos(p.nom)))
    .map(({ kalit, nom, nimaUchun }) => ({ kalit, nom, nimaUchun }));
}

/** Hujjatlarda ishlatiladigan to'liq nom: profildagi to'liq nom; bo'sh bo'lsa — kompaniya nomi (bir marta yozilgan). */
export const profilToliqNom = (p: { toliq_nom?: string | null; nom?: string | null } | null | undefined): string | null =>
  (bos(p?.toliq_nom) ? (bos(p?.nom) ? null : String(p?.nom).trim()) : String(p?.toliq_nom).trim());
