/**
 * Bepul sonli savollarning brauzer o'ramasi: yadro (tez-savol-yadro.ts) + ekranlar o'qiydigan API mijozlari.
 */
import { buxKontragentOl, buxOsvOl } from '../../api/t2-bux-hisob';
import { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { omborKontekst, omborQoldiq } from '../../api/t2-ombor';
import { tezSavolHisobla, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

export { BEPUL_SAVOLLAR, tezSavolTani, type TezJavob, type TezKontekst, type TezNiyat } from './tez-savol-yadro';

export const tezSavolJavob = (n: TezNiyat, k: TezKontekst): Promise<TezJavob> =>
  tezSavolHisobla(n, k, { buxOsvOl, buxKontragentOl, rahbarPanelOl, omborKontekst, omborQoldiq });
