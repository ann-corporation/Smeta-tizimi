/*
 * Jarvis muloqot (JARVIS-MULOQOT-20261203): prompt tartibi, uslub ishorasi, harorat. Hammasi sof funksiya — LLM chaqirilmaydi.
 * Raqam/miqdor qoidasi o'zgarmaydi: pul va miqdorlar FAQAT tizim faktlari/asbob natijalaridan (agent-kasb.ts QOIDALAR 1–2).
 */

/** Statik JSON-javob ko'rsatmasi (har so'rovda bir xil) — prefiks keshi uchun statik qismda turadi. */
export const JAVOB_FORMATI = 'JAVOB FORMATI: faqat JSON: {"javob": "<markdown matn>", "harakatlar": [ ... ], "otish": "<ixtiyoriy: TIZIM BILIMIdagi mavjud sahifa yo‘li>"}. Harakat kerak bo‘lmasa "harakatlar": []. "otish" ni faqat foydalanuvchi sahifani so‘rasa yoki aniq shu sahifa kerak bo‘lsa yoz, yo‘li o‘ylab topma.';

/**
 * Prompt tartibi: avval so'rovdan so'rovga O'ZGARMAS (statik) qismlar, keyin o'zgaruvchan (foydalanuvchi/sahifa/savolga bog'liq) — shunda provayderning
 * prefiks keshi (Gemini/OpenRouter implicit cache) ishlaydi. Mazmun o'zgarmaydi, faqat joylashuv.
 */
export function promptTartibla(statik: readonly string[], dinamik: readonly string[]): string {
  const a = statik.filter(Boolean).join('\n\n');
  const b = dinamik.filter(Boolean).join('\n\n');
  return b ? a + '\n\n' + b : a;
}

/** Uslub ishorasi: standart — tabiiy suhbat; qat'iy «6 gap» chegarasi yo'q (uzunlik savol murakkabligiga qarab). */
export function jarvisUslubIshorasi(uslub: string): string {
  return uslub === 'batafsil'
    ? 'Javobni batafsil yoz: sabablari va hisob-kitobini ham ko‘rsat.'
    : 'Odam bilan gaplashgandek tabiiy yoz: qisqa, lekin to‘liq — uzunlikni savol murakkabligiga qarab tanla (oddiy savolga bir-ikki gap, murakkabiga kerakli tafsilot).';
}

/** Asbobsiz va fakt-blokisiz suhbat navbatida 0.3 (jonliroq); asbob/fakt/aniq raqam ishlatilganda 0.1 (aniqlik). */
export const jarvisTemperature = (faktYokiAsbob: boolean): number => (faktYokiAsbob ? 0.1 : 0.3);
