/**
 * Prorabning telefonda qolgan yozuvlari: fakt (usta navbati) va tabel/to'xtalish/so'rov (maydon navbati) bitta qatorda. Sahifa ochilganda, aloqa
 * qaytganda va kutayotgan yozuv bo'lsa har 30 soniyada o'zi yuboriladi; server rad etgani sababi bilan ko'rinadi - jim yo'qolmaydi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { maydonHammasiniYubor, maydonNavbati, maydonOchir, maydonQayta, navbatKuzat, navbatOzgardi, prorabFakti, prorabFaktiniYubor, prorabOmbori } from '../../lib/quruvchi/maydon-navbat';
import type { NavbatYozuv } from '../../lib/usta/navbat';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { t } from '../../i18n/til';

const QAYTA_MS = 30_000;
const TUR: Readonly<Record<string, string>> = { fakt: 'Fakt', tabel: 'Obyekt tabeli', prostoy: 'To‘xtalish', talab: 'Material so‘rovi' };
const turi = (y: NavbatYozuv): string => (y.tur === 'fakt' ? 'fakt' : String(y.payload.maydon));
const sanasi = (y: NavbatYozuv): string => { const s = String(y.payload.sana ?? (y.payload.yozuv as { sana?: string } | undefined)?.sana ?? ''); return /^\d{4}-\d\d-\d\d$/.test(s) ? `${s.slice(8)}.${s.slice(5, 7)}` : ''; };
const nomi = (y: NavbatYozuv): string => [t(TUR[turi(y)] ?? 'Yozuv'), typeof y.payload.nom === 'string' ? t(y.payload.nom) : '', sanasi(y)].filter(Boolean).join(' · ');

export function NavbatHolati({ kompaniyaId, uid, faktYoza, ketdi }: { kompaniyaId: number; uid: number | null; faktYoza: boolean; ketdi: () => void }) {
  const [l, setL] = useState<NavbatYozuv[]>([]);
  const ketdiRef = useRef(ketdi);
  useEffect(() => { ketdiRef.current = ketdi; }, [ketdi]);
  const oqi = useCallback(async () => {
    const f = (await prorabOmbori().hammasi()).filter((y) => y.kompaniyaId === kompaniyaId && prorabFakti(y, uid));
    setL([...f, ...await maydonNavbati(uid, kompaniyaId)]);
  }, [kompaniyaId, uid]);
  const yubor = useCallback(async () => {
    const [a, b] = await Promise.all([prorabFaktiniYubor(uid, faktYoza), maydonHammasiniYubor(uid)]);
    await oqi();
    if (a.yuborildi + b.yuborildi > 0) ketdiRef.current();
  }, [uid, faktYoza, oqi]);
  useEffect(() => { void yubor(); const f = () => void yubor(); window.addEventListener('online', f); return () => window.removeEventListener('online', f); }, [yubor]);
  useEffect(() => navbatKuzat(() => void oqi()), [oqi]);
  const kutadi = l.filter((y) => !y.xato); const rad = l.filter((y) => !!y.xato);
  useEffect(() => { if (!kutadi.length) return; const id = setInterval(() => void yubor(), QAYTA_MS); return () => clearInterval(id); }, [kutadi.length, yubor]);

  const amal = async (y: NavbatYozuv, tur: 'qayta' | 'ochir') => {
    if (tur === 'ochir' && !(await tasdiqSora({ matn: t('Yozuv telefondan o‘chirilsinmi? Serverga yuborilmagan.'), tasdiqMatni: t('O‘chirish'), xavfli: true }))) return;
    if (y.tur === 'fakt') { const o = prorabOmbori(); if (tur === 'ochir') await o.ochir(y.id); else await o.yangila({ ...y, xato: null, urinish: 0, birinchiXato: undefined }); }
    else if (tur === 'ochir') await maydonOchir(y.id); else await maydonQayta(y);
    navbatOzgardi();
    if (tur === 'qayta') void yubor();
  };
  if (!l.length) return null;
  return (
    <section className="flex flex-col gap-2 rounded-md border border-warn p-3 text-[14px]" aria-label={t('Telefonda turgan yozuvlar')} data-testid="prorab-navbat">
      {kutadi.length > 0 && <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><CloudOff size={18} aria-hidden="true" />{t('Hali yuborilmagan: {n} ta. Aloqa qaytganda o‘zi ketadi.', { n: kutadi.length })}</span>
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => void yubor()}>{t('Hozir yuborish')}</button></div>}
      {kutadi.length > 0 && <details><summary className="min-h-[40px] cursor-pointer py-2 text-[13px] text-text-dim">{t('Ro‘yxat')}</summary><ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">{kutadi.map((y) => <li key={y.id}>{nomi(y)}</li>)}</ul></details>}
      {rad.map((y) => (
        <div key={y.id} role="alert" className="rounded bg-[var(--danger-soft)] p-2" data-testid="prorab-rad">
          <div className="font-semibold">{nomi(y)}</div><div className="text-[13px]">{t('Yozilmadi')}: {t(y.xato ?? '')}</div>
          <div className="mt-1 grid grid-cols-2 gap-2"><button type="button" className="fz-btn min-h-[44px] justify-center" onClick={() => void amal(y, 'qayta')}>{t('Qayta yuborish')}</button><button type="button" className="fz-btn min-h-[44px] justify-center" onClick={() => void amal(y, 'ochir')}>{t('O‘chirish')}</button></div>
        </div>))}
    </section>
  );
}
