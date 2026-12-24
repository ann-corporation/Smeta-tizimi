import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { obyektUstaBiriktir, obyektUstalarOl, type UstalarNatija } from '../../api/t2-obyekt-usta';
import { rolNomi } from '../../components/mindmap/jamoa-nomlar';
import { OmborVaraq } from '../../components/ombor/OmborVaraq';
import { BoshYuza } from '../../umumiy/ui/Yuza';

/** Prorab: «bu obyektda kim ishlaydi?» — kompaniyada bor ustalar; bir bosish = qo'shildi, yana bir bosish = olindi. Yangi odam qo'shish va idora xodimlari — rahbar ishi. */
export function ObyektUstalar({ kid, oid, obyektNom, yop }: { kid: number; oid: number; obyektNom: string; yop: () => void }) {
  const [n, setN] = useState<UstalarNatija | null>(null);
  const [band, setBand] = useState<number | null>(null);
  const [xato, setXato] = useState(false);
  const yukla = useCallback(async () => { setN(await obyektUstalarOl(kid, oid)); }, [kid, oid]);
  useEffect(() => { void yukla(); }, [yukla]);
  const bos = async (id: number, bor: boolean) => { setBand(id); setXato(false); const ok = await obyektUstaBiriktir(kid, oid, id, bor); setXato(!ok); await yukla(); setBand(null); };
  const kod = n && !n.ok ? n.code : undefined;
  const soni = n?.ok ? n.odamlar.filter((o) => o.bor).length : 0;
  return (
    <OmborVaraq sarlavha={t('Obyektdagi ustalar')} yop={yop} band={band != null}>
      <p className="dz-izoh">{obyektNom}</p>
      {!n && <div className="skel h-40 rounded-xl" role="status"><span className="sr-only">{t('Yuklanmoqda…')}</span></div>}
      {n && !n.ok && <p role="alert" className="dz-matn">{kod === 'PERMISSION_DENIED' ? t('Siz bu obyektga biriktirilmagansiz. Rahbar sizni biriktirsa, ustalarni o‘zingiz qo‘yasiz.')
        : kod === 'FUNKSIYA_YOQ' ? t('Biriktirishni direktor yoki administrator qiladi.') : <>{t('Odamlar ro‘yxati ochilmadi.')} <button type="button" className="dz-havola" onClick={() => void yukla()}>{t('Qayta urinish')}</button></>}</p>}
      {n?.ok && n.odamlar.length === 0 && <BoshYuza matn={<p className="dz-sarlavha">{t('Kompaniyada hali usta yo‘q.')}</p>} izoh={t('Yangi odamni rahbar qo‘shadi.')} />}
      {n?.ok && n.odamlar.length > 0 && <>
        <p className="dz-sarlavha">{soni ? t('Bu obyektda {n} usta ishlaydi.', { n: soni }) : t('Bu obyektga hali usta qo‘yilmagan.')}</p>
        <ul className="dz-royxat">{n.odamlar.map((o) => <li key={o.id}><button type="button" aria-pressed={o.bor} disabled={band != null} onClick={() => void bos(o.id, !o.bor)} className="dz-qator w-full border-0 bg-transparent text-left text-text">
          <span className="dz-qator__o"><span className="dz-matn block break-words">{o.ism}</span><span className="dz-izoh block">{rolNomi(o.rol)}</span></span>
          <span className={`dz-belgi shrink-0 ${o.bor ? 'dz-belgi--ok' : 'dz-belgi--accent'}`}>{o.bor ? t('Shu obyektda') : t('Qo‘shish')}</span></button></li>)}</ul></>}
      {xato && <p role="alert" className="dz-matn text-danger">{t('Saqlanmadi. Qayta urinib ko‘ring.')}</p>}
    </OmborVaraq>
  );
}
