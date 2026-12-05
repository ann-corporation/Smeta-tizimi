import type { NarxJoriyNatija, NarxJoriyTopildi, NarxYorliq } from './tiplar';

/** Ustuvorlik darajalari (kichigi ustun). SQL t2_narx_joriy_v1 bilan bir xil tartib. */
export const NARX_USTUVORLIK = ['protokol', 'xarid', 'kp_katalog', 'indeks'] as const;

/** Narx noma'lummi (NULL). 0 hech qachon «bor narx» emas. */
export function narxNomalum(r: NarxJoriyNatija): boolean {
  return !r.ok || r.narx === null;
}

export function topildimi(r: NarxJoriyNatija): r is NarxJoriyTopildi {
  return r.ok && r.narx !== null;
}

/** Ekran yorlig'i uchun kalit (matn i18n da, UI fazasida). */
export function narxYorliq(r: NarxJoriyNatija): NarxYorliq {
  return r.ok ? r.yorliq : 'nomalum';
}

/**
 * Hisobotda jami: faqat ma'lum narxlar; noma'lumlar soni alohida (NULL != 0).
 * `jami` — ustamasiz, QQS siz; ustama/QQS faqat hisob yadrosi orqali (bu yerda hisoblanmaydi).
 */
export function joriyYigindi(qatorlar: ReadonlyArray<{ hajm: number; joriy: NarxJoriyNatija }>) {
  let jami = 0;
  let nomalum = 0;
  let taxminiy = 0;
  for (const { hajm, joriy } of qatorlar) {
    if (!topildimi(joriy)) { nomalum += 1; continue; }
    jami += hajm * joriy.narx;
    if (joriy.taxminiy) taxminiy += 1;
  }
  return { jami, nomalum, taxminiy };
}
