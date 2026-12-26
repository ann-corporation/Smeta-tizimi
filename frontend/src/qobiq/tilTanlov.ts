/** Yangi qobiqdagi til almashtirish: brauzer sozlamasi darhol, profildagi til ham shu amalda (saqlanmasa — haqiqiy sabab). */
import { profilYangila, xatoMatn, type ProfilTil } from '../api/profil';
import { t, tilQoy, type Til } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';

export const profilTili = (til: Til): ProfilTil => (til === 'uz-Cyrl' ? 'uz' : til);

/** Server xatosining haqiqiy sababi: notanish kod bo'lsa kod va HTTP holati ham ko'rsatiladi. */
export function profilXatoSababi(r: { code: string; status: number }): string {
  const m = xatoMatn(r.code);
  return m === xatoMatn('NOMA_LUM') ? `${m} (${r.code} · HTTP ${r.status})` : m;
}

export function tilAlmashtir(til: Til): void {
  tilQoy(til);
  void profilYangila({ til: profilTili(til) }).then(
    (r) => { if (r && !r.ok) toast(`${t('Til profilga saqlanmadi')}: ${profilXatoSababi(r)}`, 'warn'); },
    () => toast(`${t('Til profilga saqlanmadi')}: ${xatoMatn('TARMOQ')}`, 'warn'));
}

/** Qidiruv so'rovi tilni so'rayaptimi (uch tilda). */
export function tilSoroviMi(q: string): boolean {
  return q.trim().toLocaleLowerCase().split(/\s+/).some((s) => s === 'til' || s === 'tili' || s === 'tilni' || s === 'тил'
    || (s.length >= 3 && ('язык'.startsWith(s) || 'language'.startsWith(s))));
}
