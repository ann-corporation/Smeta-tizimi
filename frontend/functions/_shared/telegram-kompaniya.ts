/** telegram-kompaniya.ts — bot DOIRASI (faol a'zolik kompaniyalari) va xabarlarda «Kompaniya · Obyekt» yozuvi. */
import { SESSIYA_MUDDAT_MS, type Sess } from './auth';
import { azoKompaniyalarKeshdan, roleAuthority } from './role-authority';
import { type TgTil, tgT } from './telegram';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
const ichkiSess = (uid: number): Sess => ({ rol: 'prorab', email: 'telegram-bot', foydalanuvchi_id: uid, kompaniyalar: [], doira: 'azolik', exp: Date.now() + SESSIYA_MUDDAT_MS, jti: 'telegram-bot' });
/** Bot chaqiruvchisining vakolati: faqat faol a'zolik kompaniyalari (superadmin ham). null — aniqlab bo'lmadi (yopiq). */
export const botVakolati = (env: Env, uid: number) => roleAuthority(ichkiSess(uid), { SUPABASE_URL: String(env.SUPABASE_URL ?? ''), SUPABASE_KEY: String(env.SUPABASE_KEY ?? '') });


/** Bir nechta ish joyida ishlaydigan odam uchun kompaniya nomlari (id → nom). Bitta ish joyi bo'lsa bo'sh: takror yozuv kerak emas. */
export async function kompaniyaNomlari(env: Env, uid: number): Promise<Map<number, string>> {
  const a = azoKompaniyalarKeshdan(uid) ?? (await botVakolati(env, uid) ? azoKompaniyalarKeshdan(uid) : null) ?? [];
  return new Map(a.length > 1 ? a.map((k) => [k.kompaniya_id, k.nom.replace(/\s+/g, ' ').trim().slice(0, 24) || '#' + k.kompaniya_id] as const) : []);
}
/** Bot bir javobda cheklangan sondagi kompaniyani o'qiydi (tashqi so'rov byudjeti) — qolgani JIM tashlanmaydi: qatorlar ro'yxati (bo'sh yoki bitta qator). */
export const yanaQatori = (til: TgTil, yana: number): string[] => (yana > 0 ? [tgT('Yana {n} kompaniya bu yerga kirmadi — to‘liq ro‘yxat tizim ekranida.', til, { n: yana })] : []);
/** «Kompaniya · Obyekt» (kompaniya faqat bir nechta ish joyi bo'lsa). */
export const obNomi = (o: { nom: string; kompaniya?: string }) => (o.kompaniya ? o.kompaniya + ' · ' + o.nom : o.nom);
