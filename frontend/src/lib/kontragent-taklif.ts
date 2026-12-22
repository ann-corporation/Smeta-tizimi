/**
 * Kontragent formasi: 9 xonali STIR terilganda mavjud ma'lumotdan oldindan to'ldirish (sof mantiq).
 * Manba tartibi: (1) shu kompaniyaning o'z kontragentlari ro'yxati (to'liq karta — o'zining ma'lumoti);
 *                (2) platformadagi ochiq profil (FAQAT nom — bank/manzil/hisob BERILMAYDI, serverda ham kesilgan).
 * Qo'lda terilgan qiymat HECH QACHON ustiga yozilmaydi. Bilinmagan narsa bo'sh qoladi.
 */
export type KontragentForma = { nom: string; rahbar: string; manzil: string; mfo: string; hisobRaqam: string; qqsTolovchi: boolean; mavqe: string };
type Karta = { inn: string | null; nom: string; rahbar: string | null; manzil: string | null; mfo: string | null; hisob_raqam: string | null; qqs_tolovchi: boolean | null; mavqe: string | null };
type Ochiq = { nom: string; hudud?: string | null; stir_holat?: string | null };

export type TaklifNatija = {
  forma: KontragentForma;
  manba: 'royxat' | 'platforma' | null;
  /** To'ldirilgan maydon kalitlari (UI «qayerdan» yozuvi uchun). */
  toldirildi: Array<keyof KontragentForma>;
};

export const stirToliqMi = (s: string) => /^[0-9]{9}$/.test(s);

export function royxatdanTopish<T extends { inn: string | null }>(royxat: ReadonlyArray<T>, inn: string): T | null {
  return stirToliqMi(inn) ? royxat.find((k) => (k.inn ?? '').trim() === inn) ?? null : null;
}

export function taklifQoyish(forma: KontragentForma, mavjud: Karta | null, ochiq: Ochiq | null): TaklifNatija {
  const yangi: KontragentForma = { ...forma };
  const toldirildi: Array<keyof KontragentForma> = [];
  const bosh = (x: string) => !x.trim();
  const qoy = (k: 'nom' | 'rahbar' | 'manzil' | 'mfo' | 'hisobRaqam', v: string | null | undefined) => {
    const s = String(v ?? '').trim();
    if (s && bosh(yangi[k])) { yangi[k] = s; toldirildi.push(k); }
  };
  if (mavjud) {
    qoy('nom', mavjud.nom); qoy('rahbar', mavjud.rahbar); qoy('manzil', mavjud.manzil); qoy('mfo', mavjud.mfo); qoy('hisobRaqam', mavjud.hisob_raqam);
    return { forma: yangi, manba: toldirildi.length ? 'royxat' : null, toldirildi };
  }
  if (ochiq) {
    qoy('nom', ochiq.nom);
    return { forma: yangi, manba: toldirildi.length ? 'platforma' : null, toldirildi };
  }
  return { forma: yangi, manba: null, toldirildi };
}
