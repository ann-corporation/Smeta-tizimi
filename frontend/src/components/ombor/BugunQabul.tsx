/**
 * «Bugun» ekranidan «Qabul qilish»: ombor ekranidagi AYNAN o'sha qabul (QabulQilish), ombor obyektga qarab o'zi tanlanadi.
 * Yopiq holatda hech narsa o'qilmaydi. Yozish huquqi bo'lmasa — tugma o'chiq va sababi yozilgan.
 */
import { useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { t } from '../../i18n/til';
import { sbSkladlarOl } from '../../api/t2-resurs';
import { skladTanla } from '../../lib/xarid-avto';
import type { DarvozaKirgan } from '../../lib/darvoza/tur';
import { DarvozaKutmoqda } from './DarvozaKutmoqda';
import { QabulQilish } from './QabulQilish';

type Sklad = { id: number; nomi: string; obyektlar?: readonly { id?: number; obyekt_id?: number }[] | null };

export function BugunQabul({ kompaniyaId, obyektId, mumkin }: { kompaniyaId: number; obyektId: number; mumkin: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  const [mashina, setMashina] = useState<DarvozaKirgan | null>(null);
  const [skladlar, setSkladlar] = useState<Sklad[] | null>(null);
  const [skladId, setSkladId] = useState<number | null>(null);
  const [xato, setXato] = useState<string | null>(null);

  const och = async () => {
    if (ochiq) { setOchiq(false); setMashina(null); return; }
    setOchiq(true); setXato(null);
    const r = await sbSkladlarOl(kompaniyaId).catch(() => null);
    if (!r?.ok) { setXato(t('Omborlar ro‘yxati o‘qilmadi.')); return; }
    const q = (r.qatorlar ?? []) as unknown as Sklad[];
    setSkladlar(q); setSkladId(skladTanla(q, obyektId));
  };
  const sklad = skladlar?.find((s) => s.id === skladId);

  return (
    <section className="flex flex-col gap-2" aria-label={t('Mol qabul qilish')}>
      {mumkin && !ochiq && <DarvozaKutmoqda kompaniyaId={kompaniyaId} obyektId={obyektId} onTanla={(e) => { setMashina(e); void och(); }} />}
      <button type="button" className="fz-btn fz-btn--primary min-h-[56px] w-full justify-center text-[15px]" disabled={!mumkin} aria-expanded={ochiq} onClick={() => void och()}>
        <PackageCheck size={20} aria-hidden="true" />{t('Qabul qilish')}
      </button>
      {!mumkin && <p className="m-0 text-[12px] text-text-mute">{t('Qabulni omborga yozish huquqi bilan qilinadi — omborchiga ayting.')}</p>}
      {ochiq && mumkin && <>
        {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
        {skladlar && !skladlar.length && <p className="m-0 text-[13px] text-text-mute">{t('Ombor hali ochilmagan — «Ombor» bo‘limida ombor yarating.')}</p>}
        {skladlar && skladlar.length > 1 && <label className="text-[12px] text-text-dim">{t('Ombor')}
          <select className="fz-input mt-1 min-h-[48px] w-full" value={skladId ?? ''} onChange={(e) => setSkladId(Number(e.target.value))}>
            {skladlar.map((s) => <option key={s.id} value={s.id}>{s.nomi}</option>)}
          </select></label>}
        {sklad && <QabulQilish key={sklad.id} kompaniyaId={kompaniyaId} skladId={sklad.id} skladNomi={sklad.nomi} boshObyektId={obyektId} boshMashina={mashina} onYozildi={() => {}} />}
      </>}
    </section>
  );
}
