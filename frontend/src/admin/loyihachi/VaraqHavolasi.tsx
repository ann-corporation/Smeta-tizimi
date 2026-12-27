/** Savolga javobda chizma varag'i va revizyasiga havola: tanlagich (javob beruvchi) va havola (o'quvchi). */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { chizmalarOl, type ToplamKorinishi } from '../../api/t2-loyihachi';
import { joriyRevizyasi } from '../../lib/loyihachi/chizma-yadro';
import { amalToplam } from '../../lib/loyihachi/chizma-ruxsat';
import { varaqBelgisi, varaqBelgisiniOqi } from '../../lib/loyihachi/varaq-belgi';
import { inp } from '../zakazchik/tomon-yordam';

/** Shu obyektning amaldagi revizyali varaqlari. Reyestr o'qilmasa — sababi aytiladi (javob havolasiz ham yuboriladi). */
export function VaraqTanlagich({ kompaniyaId, obyektNom, savol, qiymat, onTanla }: { kompaniyaId: number; obyektNom: string | null; savol: string; qiymat: string; onTanla: (belgi: string) => void }) {
  const [royxat, setRoyxat] = useState<ToplamKorinishi[] | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    let bekor = false;
    void (async () => {
      try {
        const x = await chizmalarOl(kompaniyaId, null);
        if (bekor) return;
        if (x.ok) setRoyxat(x.natija.toplamlar); else setXato(x.error);
      } catch (e) { if (!bekor) setXato(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { bekor = true; };
  }, [kompaniyaId]);
  /* «Loyihachiga savol» tugmasi sarlavhaga «КЖ-1 rev. 2» yozadi: shu varaq o'zi tanlanadi (amaldagi revizyasi bilan).
     Sarlavhada bunday belgi bo'lmasa hech narsa tanlanmaydi. */
  const soralgan = /^(.{1,80}?) rev\. \d+/.exec(savol)?.[1] ?? null;
  useEffect(() => {
    if (!soralgan || qiymat) return;
    const mos = (royxat ?? []).filter((x) => (!obyektNom || x.obyekt_nom === obyektNom) && `${x.marka}-${x.varaq}` === soralgan);
    const j = mos.length === 1 ? joriyRevizyasi(amalToplam(mos[0]).revizyalar) : null;
    if (j) onTanla(varaqBelgisi(soralgan, j.revizya));
    // Faqat ro'yxat kelganda bir marta: foydalanuvchi «varaqsiz» ni tanlasa qayta qo'yilmaydi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [royxat]);
  if (xato) return <p className="text-[11px] text-text-dim">{t('Chizma ro‘yxati olinmadi')}: {xato}</p>;
  const bandlar = (royxat ?? []).filter((x) => !obyektNom || x.obyekt_nom === obyektNom).flatMap((x) => {
    const j = joriyRevizyasi(amalToplam(x).revizyalar);
    return j ? [{ id: x.id, matn: `${x.marka}-${x.varaq} rev. ${j.revizya}`, belgi: varaqBelgisi(`${x.marka}-${x.varaq}`, j.revizya) }] : [];
  });
  if (!bandlar.length) return null;
  return (
    <label className="block text-xs text-text-dim">{t('Javob qaysi varaqda? (ixtiyoriy)')}
      <select className={`${inp} mt-1 block w-full max-w-md`} value={qiymat} onChange={(e) => onTanla(e.target.value)}>
        <option value="">{t('— varaqsiz —')}</option>{bandlar.map((b) => <option key={b.id} value={b.belgi}>{b.matn}</option>)}
      </select></label>
  );
}

/** Javob matni: boshida varaq belgisi bo'lsa — reyestrga havola. */
export function JavobMatni({ matn }: { matn: string }) {
  const b = varaqBelgisiniOqi(matn);
  if (!b) return <>{matn}</>;
  return <><Link className="font-semibold text-accent underline" to={`/admin/chizmalar?varaq=${encodeURIComponent(b.varaq)}`}>{b.varaq} rev. {b.revizya}</Link> {b.qolgan}</>;
}
