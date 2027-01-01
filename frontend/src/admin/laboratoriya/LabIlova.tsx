/**
 * LabIlova.tsx — akt egasi (PTO, rahbar) uchun: laboratoriya protokoli aktga o'zi ilova bo'lgani va uni uzish; bir nechta akt mos kelsa bir bosishda tanlash.
 * Aktning o'zi o'zgarmaydi (faqat protokol bog'i). Funksiya yo'q yoki ko'rsatadigan narsa bo'lmasa hech narsa chizilmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { aosrIlovaOl, aosrIlovaYoz, type AosrIlova, type IlovaSababi } from '../../api/t2-lab-sorov';
import { toast } from '../../umumiy/ui/Toast';
import { DateText } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { VaraqHavolalari } from './VaraqHavolalari';

const SABAB: Record<IlovaSababi, string> = {
  sana_tashqari: 'namuna olingan sana akt ishlari davridan tashqarida, ulab bo‘lmaydi',
  sana_nomalum: 'namuna sanasi yoki akt davri noma‘lum, o‘zingiz tekshiring',
  ish_boshqa: 'akt boshqa ish uchun tuzilgan, o‘zingiz tekshiring',
  tasdiqlangan: 'akt tasdiqlangan, protokolni faqat siz ulaysiz',
  yopiq: 'akt imzolangan yoki yuborilgan, ilova qo‘shilmaydi',
};
/** Bu sabablarda tugma yo'q: server ham rad etadi. */
const ULANMAYDI = new Set<string>(['sana_tashqari', 'yopiq']);

export function LabIlova({ kompaniyaId, obyektId, yangilash, onOzgardi }: { kompaniyaId: number; obyektId: number; yangilash?: unknown; onOzgardi: () => void }) {
  const [d, setD] = useState<AosrIlova | null>(null);
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => { const r = await aosrIlovaOl(kompaniyaId, obyektId).catch(() => null); return r?.ok ? r.natija : null; }, [kompaniyaId, obyektId]);
  useEffect(() => { let tirik = true; void ol().then((x) => { if (tirik) setD(x); }); return () => { tirik = false; }; }, [ol, yangilash]);
  if (!d || (!d.ilovalar.length && !d.takliflar.length)) return null;

  const yoz = async (protokolId: number, aosrId: number, amal: 'ula' | 'uz') => {
    setBand(true);
    const r = await aosrIlovaYoz(kompaniyaId, { protokolId, aosrId, amal });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); setD(await ol()); return; }
    toast(amal === 'ula' ? t('Protokol aktga ilova qilindi') : t('Protokol aktdan uzildi'), 'ok');
    setD(await ol()); onOzgardi();
  };
  const nomi = (p: { raqam: string | null; konstruksiya: string | null }) => `№ ${p.raqam ?? '—'}${p.konstruksiya ? ` — ${p.konstruksiya}` : ''}`;
  return (
    <section className="fz-card space-y-3 p-3" data-testid="lab-ilova" aria-label={t('Laboratoriya protokollari')}>
      {d.takliflar.length > 0 && <div className="space-y-2">
        <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><FlaskConical size={16} aria-hidden="true" />{t('Protokol tayyor: qaysi aktga?')} ({d.takliflar.length})</h3>
        <ul className="m-0 list-none space-y-2 p-0">{d.takliflar.map((p) => (
          <li key={p.protokol_id} className="space-y-1 text-[13px]"><div className="break-words">{nomi(p)}{p.sana ? <> · <DateText value={p.sana} /></> : null}{p.namuna_sana ? <> · {t('namuna olingan')}: <DateText value={p.namuna_sana} /></> : null}</div>
            <VaraqHavolalari varaqlar={p.varaqlar} />
            {p.aktlar.filter((a) => a.sabab).map((a) => (
              <p key={a.id} className="m-0 break-words text-[12px] text-warn" data-testid="ilova-sabab">{t('АОСР')} № {a.raqam ?? a.id} ({a.boshlanish_sana ? <DateText value={a.boshlanish_sana} /> : '…'} – {a.tugash_sana ? <DateText value={a.tugash_sana} /> : '…'}): {t(SABAB[a.sabab!] ?? a.sabab!)}</p>))}
            {d.yoza_oladi && <div className="flex flex-wrap gap-2">{p.aktlar.filter((a) => !ULANMAYDI.has(a.sabab ?? '')).map((a) => (
              <button key={a.id} type="button" className="fz-btn min-h-[44px] max-w-full" disabled={band} title={a.ish_nomi ?? undefined} onClick={() => void yoz(p.protokol_id, a.id, 'ula')}><span className="truncate">{t('АОСР № {n} ga', { n: a.raqam ?? a.id })}{a.ish_nomi ? ` · ${a.ish_nomi}` : ''}</span></button>))}</div>}
          </li>))}</ul>
      </div>}
      {d.ilovalar.length > 0 && <details open={d.takliflar.length === 0 && d.ilovalar.length <= 3}>
        <summary className="cursor-pointer text-sm font-semibold">{t('O‘zi ilova bo‘lgan protokollar')} ({d.ilovalar.length})</summary>
        <ul className="m-0 mt-2 list-none space-y-1 p-0">{d.ilovalar.map((p) => (
          <li key={`${p.protokol_id}-${p.aosr_id}`} className="flex flex-wrap items-center justify-between gap-2 text-[13px]"><span className="min-w-0 break-words">{nomi(p)} → {t('АОСР')} № {p.aosr_raqam ?? p.aosr_id}{p.sabab ? <span className="block text-[12px] text-warn">{t(p.sabab === 'sana_tashqari' ? 'Diqqat: namuna olingan sana akt ishlari davridan tashqarida' : SABAB[p.sabab] ?? p.sabab)}</span> : null}<VaraqHavolalari varaqlar={p.varaqlar} /></span>
            {d.yoza_oladi && <button type="button" className="fz-btn min-h-[44px]" disabled={band} onClick={() => void yoz(p.protokol_id, p.aosr_id, 'uz')}>{t('Uzish')}</button>}</li>))}</ul>
      </details>}
    </section>
  );
}
