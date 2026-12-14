/** /api/telefon-tasdiq klienti: telefonni tasdiqlash (Telegram Gateway kodi yoki Telegram bot kontakti) va sinov bonusi holati. Actor serverda sessiyadan. */
export type BonusHolat = 'berilgan' | 'kutmoqda' | 'keyin' | 'rad' | 'yoq' | 'berildi';
export type TelefonHolat = { yoqilgan: boolean; telegramYoqilgan: boolean; telefon_tasdiqlangan: boolean; bonus: BonusHolat; miqdor: number };
export type TelefonXato = { ok: false; code: string };
export type TgBoshla = { ok: true; nonce: string; sir: string; belgi: string; havola: string } | TelefonXato;
export type TgHolat = { ok: true; holat: 'kutmoqda' | 'tayyor'; bonus?: BonusHolat } | TelefonXato;

const yuborish = async (body: Record<string, unknown>): Promise<{ ok: true; bonus?: BonusHolat; kod_uzunlik?: number; [k: string]: unknown } | TelefonXato> => {
  try {
    const r = await fetch('/api/telefon-tasdiq', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string } & Record<string, unknown> | null;
    if (j?.ok === true) return j as { ok: true };
    return { ok: false, code: j?.code ?? 'HTTP_' + r.status };
  } catch { return { ok: false, code: 'TARMOQ' }; }
};

/** Holat: tarmoq/server xatosida null (karta ko'rsatilmaydi). */
export async function telefonHolat(): Promise<TelefonHolat | null> {
  try {
    const r = await fetch('/api/telefon-tasdiq');
    const j = await r.json().catch(() => null) as { ok?: boolean; yoqilgan?: boolean; telegram_yoqilgan?: boolean; holat?: { telefon_tasdiqlangan?: boolean; bonus?: BonusHolat; miqdor?: number } } | null;
    if (!r.ok || !j?.ok || !j.holat?.bonus) return null;
    return { yoqilgan: j.yoqilgan === true, telegramYoqilgan: j.telegram_yoqilgan === true, telefon_tasdiqlangan: j.holat.telefon_tasdiqlangan === true, bonus: j.holat.bonus, miqdor: Number(j.holat.miqdor) || 0 };
  } catch { return null; }
}
export const telefonKodYubor = (telefon: string) => yuborish({ amal: 'yubor', telefon, operation_id: crypto.randomUUID() });
export const telefonKodTasdiq = (kod: string) => yuborish({ amal: 'tasdiq', kod });
export const telegramBoshla = () => yuborish({ amal: 'tg_boshla' }) as Promise<TgBoshla>;
export const telegramHolat = (nonce: string, sir: string) => yuborish({ amal: 'tg_holat', nonce, sir }) as Promise<TgHolat>;
