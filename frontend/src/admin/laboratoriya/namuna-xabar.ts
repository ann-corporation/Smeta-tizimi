import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import type { NamunaSaqla } from './useLabNavbat';

/** Saqlash natijasini odamga aytadi; true — forma yopilsin. */
export async function namunaXabari(saqla: NamunaSaqla, n: Parameters<NamunaSaqla>[0]): Promise<boolean> {
  const r = await saqla(n);
  if (r.h === 'rad') { toast(r.matn, 'danger'); return false; }
  toast(r.h === 'ketdi' ? t('Namuna yozildi — sinov kuni navbatda ko‘rinadi') : t('Internet yo‘q. Namuna telefonda saqlandi, aloqa kelganda o‘zi ketadi.'), r.h === 'ketdi' ? 'ok' : 'warn');
  return true;
}
