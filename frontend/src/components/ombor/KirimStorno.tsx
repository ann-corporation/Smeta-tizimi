/**
 * Saqlangan kirimni KEYIN ham bekor qilish (storno): kirim qatoridan (tugma yoki o'ng tugma) ochiladi.
 * Qoida saqlagan zahotdagi bilan bir xil: sabab majburiy, asl yozuv o'chirilmaydi (teskari yozuv),
 * zayavka holati va kirish nazorati yozuvi server orqali qaytadi (t2_ombor_zayavka_qaytar_v1).
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { omborTuzat, omborZayavkaQaytar } from '../../api/t2-ombor';
import { toast } from '../../umumiy/ui/Toast';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { omborXatoMatni } from './ombor-xato';

/** Kirim qabul zayavka bo'yicha yozilgan bo'lsa — izohdagi raqam. Izoh noma'lum bo'lsa null (server yozuvdan o'zi o'qiydi). */
export const zayavkaRaqami = (izoh: string | null | undefined): number | null => {
  const m = /заявка №(\d{1,15})/.exec(izoh ?? '');
  return m ? Number(m[1]) : null;
};

/** Omborchi kirimi (bu manbalarni t2_ombor_tuzat_v1 qabul qiladi). Hujjat (c11) kirimi o'z stornosida qoladi. */
export const OMBOR_KIRIM_MANBA: ReadonlySet<string> = new Set(['ombor_prixod_v1', 'ombor_prixod_sinxron_v1']);

export type StornoQator = { id: number; nomi: string; izoh?: string | null };

export function KirimStornoOyna({ kompaniyaId, skladId, qator, onYop, onTayyor }: {
  kompaniyaId: number; skladId: number; qator: StornoQator; onYop: () => void; onTayyor: () => void;
}) {
  const [sabab, setSabab] = useState('');
  const [op] = useState(() => yangiOperationId());
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);

  const yubor = async () => {
    if (!sabab.trim()) { setXato(t('Bekor qilish sababini yozing.')); return; }
    setBand(true); setXato(null);
    const r = await omborTuzat(kompaniyaId, skladId, { harakat_id: qator.id, yangi: null, sabab: sabab.trim(), operation_id: op });
    if (!r.ok) { setBand(false); setXato(omborXatoMatni(r.code, r.xabar)); return; }
    toast(t('Kirim storno qilindi.'), 'ok');
    const zid = zayavkaRaqami(qator.izoh);
    const q = await omborZayavkaQaytar(kompaniyaId, skladId, qator.id, zid).catch(() => null);
    if (q?.ok && q.status) toast(t('Zayavka holati qaytdi — u yana kutilayotganlar ro‘yxatida.'), 'ok');
    else if (!q?.ok && zid != null) toast(t('Zayavka holati qaytmadi (server hali yangilanmagan yoki holat o‘zgargan) — Ta’minotda tekshiring.'), 'warn');
    onTayyor();
    onYop();
  };

  return (
    <OpsOyna ochiq sarlavha={t('Kirimni storno qilish')} onYop={onYop} band={band}
      amallar={<>
        <button type="button" className="fz-btn min-h-[48px] px-4" disabled={band} onClick={onYop}>{t('Yopish')}</button>
        <button type="button" className="fz-btn fz-btn--danger min-h-[48px] px-4" disabled={band} onClick={() => void yubor()}>{t('Storno qilish')}</button>
      </>}>
      <p className="m-0 text-[13px] text-text">{qator.nomi}</p>
      <p className="m-0 text-[12px] text-text-dim">{t('Asl qator o‘chirilmaydi — teskari yozuv qo‘shiladi.')}</p>
      <label className="block text-[12px] font-medium text-text-dim">{t('Sabab (majburiy)')}
        <textarea value={sabab} maxLength={500} onChange={(e) => { setSabab(e.target.value); setXato(null); }}
          className="mt-1 min-h-[96px] w-full rounded-md border border-[var(--border-strong)] bg-bg p-3 text-[13px] text-text" />
      </label>
      {xato && <p className="m-0 text-[12px] text-danger" role="alert">{xato}</p>}
    </OpsOyna>
  );
}
