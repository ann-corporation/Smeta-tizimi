/**
 * HujjatTugmalari — jurnal hujjati: ekranda ko'rish, Excel va PDF. Yuklab olish faqat `hujjatTokenBilan` orqali;
 * token kaliti egasi tomonidan belgilanmagan turda (tokenKalit: null) yuklab olish o'chiq va sababi ko'rinadi.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { HUJJAT_TURLARI } from '../../../lib/hujjat-dvigatel/reestr';
import type { HujjatKalit, HujjatTuri } from '../../../lib/hujjat-dvigatel/turlar';
import { hujjatTokenBilan } from '../../../lib/token-hujjat';
import { HujjatKorinish } from '../../../umumiy/hujjat/HujjatKorinish';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';
import { tugma, tugmaAsosiy } from '../tomon-yordam';
import type { JurnalFayl } from '../../../lib/jurnallar/hujjat';

export function HujjatTugmalari({ kalit, yasa, kompaniyaId, obyektId, sabab, disabled }: {
  kalit: HujjatKalit; yasa(): Promise<JurnalFayl>; kompaniyaId: number; obyektId: number; sabab: string; disabled?: boolean;
}) {
  const tur = HUJJAT_TURLARI[kalit] as HujjatTuri;
  const yopiq = tur.tokenKalit == null ? t('Yuklab olish o‘chirilgan: token kaliti qarori kutilmoqda.') : undefined;
  const [korish, setKorish] = useState<JurnalFayl | null>(null);
  const [band, setBand] = useState(false);

  const bajar = async (f: { (): Promise<void> }) => {
    setBand(true);
    try { await f(); } catch { toast(t('Hujjatni tayyorlab bo‘lmadi'), 'danger'); } finally { setBand(false); }
  };
  const yuklab = (pdf: boolean) => bajar(async () => {
    if (tur.tokenKalit == null) return;
    const f = await yasa();
    let bytes = f.bytes; let nom = f.faylNomi; let mime: string | undefined;
    if (pdf) {
      const [{ korinishdanPdf }, { hujjatKorinishi }] = await Promise.all([import('../../../lib/hujjat-pdf/pdf'), import('../../../lib/hujjat-yozuvchi')]);
      nom = f.faylNomi.replace(/\.xlsx$/i, '') + '.pdf'; mime = 'application/pdf';
      bytes = await korinishdanPdf(hujjatKorinishi(f.bytes), { faylNomi: nom, sarlavha: tur.nomRu });
    }
    const { downloadBlob } = await import('../../../lib/construction-document-control/export/download-helper');
    const tk = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: tur.tokenKalit, sabab, obyekt: obyektId }, () => downloadBlob(bytes, nom, mime));
    if (!tk.ok) toast(tk.xabar, 'danger'); else toast(t('Hujjat yuklandi'), 'ok');
  });

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${tugmaAsosiy} min-h-[44px]`} disabled={disabled || band} onClick={() => void bajar(async () => setKorish(await yasa()))}>{t('Hujjatni ko‘rish')}</button>
        <button type="button" className={`${tugma} min-h-[44px]`} disabled={disabled || band || !!yopiq} title={yopiq} onClick={() => void yuklab(false)}>{t('Hujjatni yuklab olish (.xlsx)')}</button>
        <button type="button" className={`${tugma} min-h-[44px]`} disabled={disabled || band || !!yopiq} title={yopiq} onClick={() => void yuklab(true)}>{t('PDF yuklab olish')}</button>
      </div>
      {yopiq && <p className="text-xs text-text-dim" data-testid="token-kutilmoqda">{yopiq}</p>}
      {/* body'ga: kartaning ichida qolsa yon menyu oynani to'sib qo'yadi */}
      {korish && createPortal(<HujjatKorinish bytes={korish.bytes} faylNomi={korish.faylNomi} yuklabOlishYoq={yopiq} onClose={() => setKorish(null)} />, document.body)}
    </div>
  );
}
