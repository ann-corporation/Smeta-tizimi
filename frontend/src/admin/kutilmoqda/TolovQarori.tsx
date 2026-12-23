/** Buyurtmachi «pul o'tkazdim» xabari bo'yicha qaror — ro'yxatning o'zida. Yozuv yo'li mavjud (tolovXabarQarori → t2_tolov); summa bu yerda hisoblanmaydi. */
import { useState } from 'react';
import { tolovXabarQarori } from '../../api/t2-tomon';
import { tasdiqSora, matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

export function TolovQarori({ kompaniyaId, tolovId, tayyor }: { kompaniyaId: number; tolovId: number; tayyor: () => void }) {
  const [band, setBand] = useState(false);
  const yoz = async (q: 'tasdiq' | 'rad', sabab?: string) => {
    setBand(true); const r = await tolovXabarQarori(kompaniyaId, tolovId, q, sabab); setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(q === 'tasdiq' ? t('To‘lov yozildi') : t('Xabar rad etildi'), 'ok'); tayyor();
  };
  const tasdiq = async () => { if (await tasdiqSora({ matn: t('Pul hisobingizga kelganini tasdiqlaysizmi? To‘lov qarz hisobiga yoziladi.'), tasdiqMatni: t('Ha, pul keldi') })) await yoz('tasdiq'); };
  const rad = async () => { const s = await matnSora({ matn: t('Nega rad etasiz? Buyurtmachi shu izohni ko‘radi.'), majburiy: true, minUzunlik: 3, tasdiqMatni: t('Rad etish') }); if (s != null) await yoz('rad', s); };
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void tasdiq()}>{t('Pul keldi, tasdiqlayman')}</button>
      <button type="button" className="fz-btn fz-btn--danger" disabled={band} onClick={() => void rad()}>{t('Pul kelmadi')}</button>
    </div>
  );
}
