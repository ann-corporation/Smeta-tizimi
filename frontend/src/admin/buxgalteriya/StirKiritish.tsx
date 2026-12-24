import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { sbKontragentlarOl, sbKontragentSaqla, type Kontragent } from '../../api/t2-kontragent';
import { kirit } from './yordamchi';

const bir = (s: string) => s.trim().toLocaleLowerCase('ru');

/**
 * Akt sverka STIR juftligi topilmaganda: qarshi tomon STIR ini shu yerda kiritish. Saqlash STIR bo'yicha upsert —
 * shu nomli kontragent STIRsiz allaqachon bor bo'lsa, ikkinchi nusxa yaratmaslik uchun daftarga yo'naltiramiz.
 */
export function StirKiritish({ kid, nom, onSaqlandi }: { kid: number; nom: string; onSaqlandi: () => void }) {
  const [royxat, setRoyxat] = useState<Kontragent[] | null>(null);
  const [inn, setInn] = useState('');
  const [band, setBand] = useState(false);
  useEffect(() => {
    let tirik = true;
    void sbKontragentlarOl(kid).then((r) => { if (tirik && r.ok && Array.isArray(r.qatorlar)) setRoyxat(r.qatorlar as Kontragent[]); }).catch(() => undefined);
    return () => { tirik = false; };
  }, [kid]);
  const bor = royxat?.find((x) => bir(x.nom) === bir(nom)) ?? null;
  const daftar = <Link className="fz-btn fz-btn--sm" to="/admin/kontragentlar">{t('Kontragentlar daftarini ochish')}</Link>;
  if (royxat == null) return daftar;
  if (bor) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span>{bor.inn ? t('Sizda «{nom}» STIR bilan kiritilgan. Endi ikkinchi tomon sizni STIR bilan kiritishi kerak.', { nom }) : t('«{nom}» daftaringizda STIRsiz turibdi: STIR ni daftarda kiriting.', { nom })}</span>
        {daftar}
      </div>
    );
  }
  const saqla = async () => {
    setBand(true);
    const r = await sbKontragentSaqla({ kompaniyaId: kid, nom, inn });
    setBand(false);
    if (!r.ok) { toast(r.error || t('Saqlab bo‘lmadi.'), 'danger'); return; }
    toast(t('STIR saqlandi'), 'ok'); onSaqlandi();
  };
  return (
    <form className="flex flex-wrap items-center gap-2 text-[12.5px]" onSubmit={(e) => { e.preventDefault(); if (/^\d{9}$/.test(inn)) void saqla(); }}>
      <label className="flex flex-wrap items-center gap-2">{t('«{nom}» STIR i', { nom })}
        <input inputMode="numeric" maxLength={9} className={`${kirit} w-36`} value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, ''))} placeholder="123456789" />
      </label>
      <button type="submit" className="fz-btn" disabled={band || !/^\d{9}$/.test(inn)}>{t('Saqlash')}</button>
    </form>
  );
}
