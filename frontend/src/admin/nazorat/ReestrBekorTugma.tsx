/**
 * ReestrBekorTugma.tsx — «Bekor qilingan akt reestrda hali faol» topilmasi uchun bitta tugma: «Reestrda bekor qilish».
 * Tugma bosilganda kichik inline tasdiq: reestr raqami, obyekt, summa va bitta sabab maydoni («Akt bekor qilingan», tahrirlanadi).
 * Server funksiyasi hali yo'q (HTTP_501) yoki ruxsat yo'q (403) bo'lsa — hech narsa chizilmaydi; yopsa bo'lmaydigan qator uchun ham.
 * Summa o'zgartirilmaydi: server faqat holatni «bekor» qiladi (t2_f2_reestr_bekor_v1).
 */
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import { reestrBekorQil, useReestrBekorKorish } from '../../api/t2-document-control';
import { raqamSon } from './raqam-nazorat-matn';

/** Server rad kodi -> odam tilidagi qisqa xabar (xom kod ko'rsatilmaydi). */
export function reestrBekorXabari(code: string | undefined): string {
  switch (code) {
    case 'VERSIYA_ZIDDIYAT': return t('Reestr qatori o‘zgargan. Ro‘yxat yangilandi — qayta urinib ko‘ring.');
    case 'ALLAQACHON_BEKOR': return t('Bu reestr qatori allaqachon bekor qilingan.');
    case 'F3_BOGLANGAN': return t('Qator F-3 ga bog‘langan: avval F-3 bog‘ini ajrating.');
    case 'AKT_FAOL': return t('Akt hali bekor qilinmagan, qatorni bu yerda yopib bo‘lmaydi.');
    case 'SABAB_YOQ': return t('Sababni yozing.');
    case 'REESTR_BEKOR_YOQILMAGAN': case 'HTTP_501': return t('Bu amal serverda hali yoqilmagan.');
    case 'FORBIDDEN': case 'PERMISSION_DENIED': return t('Reestrni o‘zgartirish uchun ruxsatingiz yo‘q.');
    default: return t('Reestrda bekor qilib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.');
  }
}

export function ReestrBekorTugma({ kompaniyaId, aktId }: { kompaniyaId: number | null | undefined; aktId: number | null | undefined }) {
  const q = useReestrBekorKorish(kompaniyaId, aktId);
  const qc = useQueryClient();
  const [ochiq, setOchiq] = useState(false);
  const [sabab, setSabab] = useState(t('Akt bekor qilingan'));
  const [band, setBand] = useState(false);
  const [xabar, setXabar] = useState<string | null>(null);
  const operatsiya = useRef<string | null>(null);   // bir ochilish = bitta operation_id: qayta bosish ikki marta yozmaydi

  const qator = q.data?.qatorlar.find((x) => x.mumkin);
  if (!kompaniyaId || !aktId || !qator) return null;   // yuklanmoqda / 501 / 403 / yopib bo'lmaydi: hech narsa

  const yangila = () => Promise.all([qc.invalidateQueries({ queryKey: ['raqamNazorat'] }), qc.invalidateQueries({ queryKey: ['reestrBekorKorish'] })]);
  const tasdiq = async () => {
    if (band) return;
    setBand(true); setXabar(null);
    operatsiya.current ??= crypto.randomUUID();
    const r = await reestrBekorQil({ kompaniyaId, reestrId: qator.reestr_id, versiya: qator.versiya, sabab, operationId: operatsiya.current });
    setBand(false);
    if (r.ok) { setOchiq(false); await yangila(); return; }
    const kod = (r as { code?: string }).code;
    if (kod === 'VERSIYA_ZIDDIYAT' || kod === 'ALLAQACHON_BEKOR') { operatsiya.current = null; await yangila(); }
    setXabar(reestrBekorXabari(kod));
  };

  return (
    <div className="flex flex-col gap-1" data-testid="reestr-bekor">
      {!ochiq ? (
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => setOchiq(true)} data-testid="reestr-bekor-tugma">{t('Reestrda bekor qilish')}</button>
      ) : (
        <form className="flex flex-col gap-1 rounded border border-border p-2 text-[13px]" data-testid="reestr-bekor-forma"
          onSubmit={(e) => { e.preventDefault(); void tasdiq(); }}>
          <div><span className="text-text-dim">{t('Reestr №')}</span> <b data-testid="reestr-bekor-raqam">{qator.raqam}</b></div>
          {(qator.obyekt_nom || qator.obyekt_ish) && <div><span className="text-text-dim">{t('Obyekt')}:</span> {qator.obyekt_nom ?? qator.obyekt_ish}</div>}
          <div><span className="text-text-dim">{t('Reestrdagi summa (QQS siz)')}:</span> <b data-testid="reestr-bekor-summa">{raqamSon(qator.qqssiz) == null ? t('Summa noma’lum') : pulMatni(raqamSon(qator.qqssiz))}</b></div>
          <label className="flex flex-col gap-0.5">
            <span className="text-text-dim">{t('Sabab')}</span>
            <input className="fz-input" value={sabab} maxLength={500} onChange={(e) => setSabab(e.target.value)} data-testid="reestr-bekor-sabab" />
          </label>
          <p className="text-[12px] text-text-dim">{t('Faqat holat o‘zgaradi («Аннулировано»); summalar va akt bog‘i o‘zgarmaydi.')}</p>
          {xabar && <p role="alert" className="fz-note fz-note--danger" data-testid="reestr-bekor-xato">{xabar}</p>}
          <div className="flex gap-2">
            <button type="submit" className="fz-btn fz-btn--sm" disabled={band || !sabab.trim()} data-testid="reestr-bekor-tasdiq">{band ? t('Bajarilmoqda…') : t('Tasdiqlash')}</button>
            <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => { setOchiq(false); setXabar(null); }}>{t('Bekor')}</button>
          </div>
        </form>
      )}
    </div>
  );
}
