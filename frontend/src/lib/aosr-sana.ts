/**
 * aosr-sana.ts — АОСР sana qoidasi (bazadagi `_t2_aosr_sana_qorovul` triggeri bilan AYNAN bir xil, klientda oldindan tekshirish uchun).
 * Qoida: boshlanish <= tugash; boshlanish <= akt sanasi; hech biri kelajakda emas (Toshkent sanasi).
 * Server (trigger) har holda qayta tekshiradi — bu yerda faqat foydalanuvchiga tez va tushunarli xabar.
 */
export type AosrSanalar = { sana?: string | null; boshlanish_sana?: string | null; tugash_sana?: string | null };
export type AosrSanaXatosi = 'teskari' | 'kelajak';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const kun = (s: string | null | undefined): string | null => (s && ISO.test(s.slice(0, 10)) ? s.slice(0, 10) : null);

/** Bugungi sana Toshkent vaqti bilan (YYYY-MM-DD). */
export function bugunToshkent(now: Date = new Date()): string {
  return new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

/** Bugungi oy YYYY-MM Toshkent vaqti bilan (oy boshi/oxiridagi UTC siljishsiz). */
export function bugungiOyToshkent(now: Date = new Date()): string {
  return bugunToshkent(now).slice(0, 7);
}

/** Birinchi topilgan xato (yoki null). ISO sanalar matn sifatida solishtiriladi (YYYY-MM-DD tartibi to'g'ri). */
export function aosrSanaXatosi(a: AosrSanalar, bugun: string = bugunToshkent()): AosrSanaXatosi | null {
  const s = kun(a.sana), b = kun(a.boshlanish_sana), t = kun(a.tugash_sana);
  if (b && t && b > t) return 'teskari';
  if (b && s && b > s) return 'teskari';
  if ((s && s > bugun) || (b && b > bugun) || (t && t > bugun)) return 'kelajak';
  return null;
}

export const AOSR_SANA_XATO_MATNI: Readonly<Record<AosrSanaXatosi, string>> = {
  teskari: 'Ish boshlanishi tugashidan yoki akt sanasidan keyin bo‘lishi mumkin emas',
  kelajak: 'Sana kelajakda bo‘lishi mumkin emas',
};

export type SanaMuammoQator = {
  id: number; raqam: string | null; obyekt_id: number; holat: string;
  sana: string | null; boshlanish_sana: string | null; tugash_sana: string | null; muammo: Array<'teskari' | 'kelajak' | 'sanasiz'>;
};
export type SanaMuammoJavob = {
  ok: boolean; error?: string; tur?: string;
  soni?: { jami: number; teskari: number; kelajak: number; sanasiz: number };
  aktlar?: SanaMuammoQator[];
};
