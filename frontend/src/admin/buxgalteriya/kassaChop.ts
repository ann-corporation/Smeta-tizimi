import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { kassaOrderHujjat } from '../../lib/buxgalteriya/eksport';
import type { KassaKitob } from '../../api/t2-bux-hisob';

export type KassaOrder = KassaKitob['orderlar'][number];
export const orderNomi = (o: Pick<KassaOrder, 'tur' | 'raqam' | 'yil'>): string => `${o.tur === 'kirim' ? 'ПКО' : 'РКО'} № ${o.raqam}/${o.yil}`;

/** Kassa orderini Excel ga chiqarish (token). `diskka` — hujjat yozish huquqi bor odamda kompaniya diskiga ham saqlanadi (kassirda bunday huquq yo'q). */
export async function kassaOrderChop(p: { kid: number; kompaniya: string | null; order: KassaOrder; kassaHisob: string; diskka: boolean }): Promise<void> {
  const { order: o, kid } = p;
  const { bytes, faylNomi } = kassaOrderHujjat({ kompaniya: p.kompaniya, order: o, kassaHisob: p.kassaHisob });
  const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: 'KASSA_ORDER',
    ...(p.diskka ? { disk: diskJoy({ tur: 'kassa_order', kompaniyaId: kid, qism: `${o.tur}-${o.yil}-${o.raqam}`, qismNom: orderNomi(o), faylNomi }) } : {}),
    sabab: `Кассовый ордер ${o.tur} № ${o.raqam}/${o.yil}` }, () => downloadBlob(bytes, faylNomi));
  toast(r.ok ? (r.xabar || t('Order yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
}
