/** «Tizim topdi» ro'yxati: nima, qancha, nega, bir bosishda tuzatish joyi; sababi bilan yopish; o'ng tugma menyusi. */
import { useMemo, useState } from 'react';
import { useYopilganlar } from './useYopilganlar';
import { ddmmyyyy } from '../../admin/buxgalteriya/yordamchi';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n/til';
import { Money, StatusBadge } from '../../umumiy/ui/tizim';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { toast } from '../../umumiy/ui/Toast';
import { solishtiruvTushuntir } from '../../api/t2-solishtiruv';
import { topilmalarTuz, yopilganmi, type Daraja, type Topilma, type TopilmaKirish } from '../../lib/buxgalteriya/topilma';

const TUS: Record<Daraja, { tone: 'late' | 'progress' | 'draft'; nom: () => string }> = {
  jiddiy: { tone: 'late', nom: () => t('Jiddiy') }, orta: { tone: 'progress', nom: () => t('O‘rtacha') }, kichik: { tone: 'draft', nom: () => t('Mayda') },
};

export function TizimTopdi({ kid, kirish, yuklanmoqda, onYangila, eng = 8 }: { kid: number; kirish: TopilmaKirish; yuklanmoqda: boolean; onYangila?: () => void; eng?: number }) {
  const { yopilgan, serverda, yopSaqla, qaytar } = useYopilganlar(kid);
  const [yopilayotgan, setYopilayotgan] = useState<string | null>(null);
  const [sabab, setSabab] = useState('');
  const [hammasi, setHammasi] = useState(false);
  const { topilmalar, tekshirilmadi } = useMemo(() => topilmalarTuz(kirish), [kirish]);
  const ochiq = topilmalar.filter((x) => !yopilganmi(yopilgan, x));
  const yopiq = topilmalar.filter((x) => yopilganmi(yopilgan, x));
  const korinadi = hammasi ? ochiq : ochiq.slice(0, eng);
  const jiddiy = ochiq.filter((x) => x.daraja === 'jiddiy').length;
  const { bog, menyu } = useKontekstMenyu();
  const otish = useNavigate();

  const yop = async (x: Topilma) => {
    const matn = sabab.trim();
    if (matn.length < 3) { toast(t('Sababni yozing (kamida 3 belgi)'), 'danger'); return; }
    if (x.istisnoId != null) {
      const r = await solishtiruvTushuntir({ kompaniyaId: kid, id: x.istisnoId, holat: 'tushuntirildi', sabab: matn });
      if (r.ok === false) { toast(r.error || t('Saqlab bo‘lmadi'), 'danger'); return; }
      onYangila?.();
    }
    if (await yopSaqla(x, matn)) { setYopilayotgan(null); setSabab(''); }
  };

  return (
    <section className="fz-card" aria-label={t('Tizim topdi')} data-testid="tizim-topdi" id="tizim-topdi">
      <div className="fz-card__head">
        <div>
          <h2 className="fz-card__title">{t('Tizim topdi')}</h2>
          <p className="fz-card__sub" data-testid="topdi-xulosa">
            {yuklanmoqda ? t('Tekshirilmoqda…') : ochiq.length === 0 ? t('Ziddiyat topilmadi (tekshirilgan manbalar bo‘yicha).') : t('{n} ta ziddiyat, shundan {j} tasi jiddiy.', { n: ochiq.length, j: jiddiy })}
          </p>
        </div>
      </div>
      {korinadi.length > 0 && (
        <ul className="m-0 list-none divide-y divide-border p-0">
          {korinadi.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5" data-testid="topilma" data-daraja={x.daraja}
              {...bog(() => [
                { nom: x.amal, bos: () => void otish(x.yol) },
                ...havolaBandlari(x.yol),
                nusxaBandi(t('Matnini nusxalash'), `${x.nima}: ${x.nega}`),
                { nom: t('Sababi bilan yopish'), bos: () => { setYopilayotgan(x.id); setSabab(''); } },
              ], { nom: x.nima })}>
              <StatusBadge tone={TUS[x.daraja].tone}>{TUS[x.daraja].nom()}</StatusBadge>
              <div className="min-w-0 flex-1 basis-[220px]">
                <p className="m-0 text-[13px] font-medium">{x.nima}{x.soni != null && <span className="text-text-mute"> · {t('{n} ta', { n: x.soni })}</span>}</p>
                <p className="m-0 text-[12px] text-text-dim">{x.nega}</p>
              </div>
              <span className="text-[14px] font-semibold tabular-nums">{x.qancha == null ? <span className="font-normal text-text-mute">—</span> : <Money value={x.qancha} />}</span>
              <Link to={x.yol} className="fz-btn fz-btn--sm">{x.amal}</Link>
              <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" aria-expanded={yopilayotgan === x.id} onClick={() => { setYopilayotgan(yopilayotgan === x.id ? null : x.id); setSabab(''); }}>{t('Yopish')}</button>
              {yopilayotgan === x.id && (
                <form className="flex basis-full flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void yop(x); }}>
                  <input className="input h-8 min-w-0 flex-1 px-2" autoFocus value={sabab} onChange={(e) => setSabab(e.target.value)} aria-label={t('Sabab')} placeholder={t('Sabab (avans, qisman to‘lov, hali kiritilmagan…)')} />
                  <button type="submit" className="fz-btn fz-btn--sm">{t('Saqlash')}</button>
                  <span className="text-[11px] text-text-mute">{serverda || x.istisnoId != null ? t('Sabab serverda saqlanadi, hamma ko‘radi.') : t('Faqat shu brauzerda saqlanadi; holat o‘zgarsa topilma qaytadi.')}</span>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-1 px-4 py-2 text-[12px]">
        {ochiq.length > eng && <button type="button" className="self-start text-accent underline" onClick={() => setHammasi((v) => !v)}>{hammasi ? t('Kamroq') : t('Yana {n} ta', { n: ochiq.length - eng })}</button>}
        {yopiq.length > 0 && (
          <details data-testid="yopilganlar"><summary className="cursor-pointer text-text-mute">{t('Sababi bilan yopilgan: {n} ta', { n: yopiq.length })}</summary>
            <ul className="m-0 list-none p-0">{yopiq.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 py-0.5"><span className="min-w-0 flex-1">{x.nima} — {yopilgan[x.id].sabab}
                <span className="text-text-mute" data-testid="yopgan"> · {yopilgan[x.id].kim ?? t('shu brauzerda')} · {ddmmyyyy(yopilgan[x.id].vaqt)}</span></span>
                <button type="button" className="text-accent underline" onClick={() => void qaytar(x.id)}>{t('Qaytarish')}</button></li>
            ))}</ul>
          </details>
        )}
        {!yuklanmoqda && tekshirilmadi.length > 0 && (
          <details><summary className="cursor-pointer text-text-mute">{t('Tekshirilmagan: {n} ta manba', { n: tekshirilmadi.length })}</summary>
            <ul className="m-0 list-disc pl-5 text-text-mute">{tekshirilmadi.map((x) => <li key={x}>{x}</li>)}</ul>
          </details>
        )}
      </div>
      {menyu}
    </section>
  );
}
