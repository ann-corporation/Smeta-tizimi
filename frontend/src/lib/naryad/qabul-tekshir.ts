/**
 * Prorab qabulidan oldingi tekshiruv: har ishda qabul hajmi KO'RINIB turishi kerak (bo'sh maydon o'rniga
 * reja hajmi jim yuborilmaydi). Bajarilmagan ishga 0 yoziladi, lekin hammasi 0 bo'lsa qabul qilinadigan narsa yo'q.
 */
export type QabulXato = 'bosh' | 'nol';

export const QABUL_XATO_MATNI: Record<QabulXato, string> = {
  bosh: 'Har bir ishga qabul hajmini yozing (bajarilmagan bo‘lsa 0). Bo‘sh yoki noto‘g‘ri hajm bilan qabul qilinmaydi.',
  nol: 'Qabul hajmi 0 dan katta bo‘lishi kerak — hozir hamma ishda 0.',
};

/** `hajmlar` — maydonlarda ko'rinib turgan qiymatlar (o'qilgan son; bo'sh/noto'g'ri — null). */
export function qabulTekshir(hajmlar: readonly (number | null)[]): QabulXato | null {
  if (!hajmlar.length || hajmlar.some((h) => h == null || h < 0)) return 'bosh';
  return hajmlar.some((h) => (h as number) > 0) ? null : 'nol';
}
