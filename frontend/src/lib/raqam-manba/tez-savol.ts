/**
 * Bepul sonli savollarning brauzer o'ramasi: yadro (tez-savol-yadro.ts) + ekranlar o'qiydigan API mijozlari.
 */
import { buxKontragentOl, buxOsvOl } from '../../api/t2-bux-hisob';
import { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { omborKontekst, omborQoldiq } from '../../api/t2-ombor';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { vaqtliOqish } from '../../api/vaqtli-fetch';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../aosr-sana';
import { haqiqiyObyektlar } from '../namuna';
import { keyingiQadamOl, type Oqi } from './tez-rol';
import { tezSavolHisobla, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

export { BEPUL_SAVOLLAR, tezSavolTani, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

async function obyektlar(kompaniyaId: number) {
  const r = await sbT2ObyektlarOlKomp(kompaniyaId);
  if (!r.ok || !Array.isArray(r.qatorlar)) return { ok: false as const, error: t('Obyektlar ro‘yxatini o‘qib bo‘lmadi.') };
  const q = haqiqiyObyektlar(r.qatorlar);
  return { ok: true as const, jami: q.length, nomlar: q.map((o) => o.nom) };
}

/** Ekranlar chaqiradigan shlyuzlarga o'qish (cookie bilan). Javob JSON bo'lmasa — null. */
const oqi: Oqi = async (s) => {
  const r = 'query' in s
    ? await vaqtliOqish(`/api/${s.api}?${new URLSearchParams(s.query)}`, { credentials: 'same-origin' })
    : await vaqtliOqish(`/api/${s.api}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s.tana) });
  const j: unknown = await r.json().catch(() => null);
  return j && typeof j === 'object' && !Array.isArray(j) ? j as Record<string, unknown> : null;
};

const manba = { buxOsvOl, buxKontragentOl, rahbarPanelOl, omborKontekst, omborQoldiq, obyektlar, oqi };

export const tezSavolJavob = (n: TezNiyat, k: TezKontekst): Promise<TezJavob> => tezSavolHisobla(n, k, manba);

/** Bosh sahifadagi «Keyingi qadam»: o'sha savol-javob manbasidan. */
export const keyingiQadam = (rol: string, kompaniyaId: number) => keyingiQadamOl(rol, { kompaniyaId, bugun: bugunToshkent() }, manba, t);
