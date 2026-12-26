/**
 * Bepul sonli savollarning brauzer o'ramasi: yadro (tez-savol-yadro.ts) + ekranlar o'qiydigan API mijozlari.
 */
import { buxKontragentOl, buxOsvOl } from '../../api/t2-bux-hisob';
import { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { omborKontekst, omborQoldiq } from '../../api/t2-ombor';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { t } from '../../i18n/til';
import { tezSavolHisobla, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

export { BEPUL_SAVOLLAR, tezSavolTani, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

async function obyektlar(kompaniyaId: number) {
  const r = await sbT2ObyektlarOlKomp(kompaniyaId);
  if (!r.ok || !Array.isArray(r.qatorlar)) return { ok: false as const, error: t('Obyektlar ro‘yxatini o‘qib bo‘lmadi.') };
  return { ok: true as const, jami: r.qatorlar.length, nomlar: r.qatorlar.map((o) => o.nom) };
}

export const tezSavolJavob = (n: TezNiyat, k: TezKontekst): Promise<TezJavob> =>
  tezSavolHisobla(n, k, { buxOsvOl, buxKontragentOl, rahbarPanelOl, omborKontekst, omborQoldiq, obyektlar });
