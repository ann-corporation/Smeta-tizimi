/**
 * TalabYordam.tsx — klass smeta/so'rov matnidan topiladi, talab kompaniya jadvalidan olinadi (manbasi bilan), kub statistikasi va
 * «hisob bo'yicha» hukm qoidasi bilan ko'rsatiladi. To'ldirilgan maydonni laboratoriya o'zgartira oladi.
 */
import { useEffect, useRef, useState } from 'react';
import { labIshOl, type LabSozlama } from '../../api/t2-lab-namuna';
import { engKichikPast, klassTop, kubStat, talabQiymati } from '../../lib/laboratoriya/kub-statistika';
import type { Maslahat } from '../../lib/laboratoriya/sinov-maslahat';
import type { SinovMaydon } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';

/** Kompaniya talab jadvali. Funksiya hali serverda yo'q bo'lsa holat = 'yoq'. */
export function useLabSozlama(kompaniyaId: number) {
  const [sozlama, setSozlama] = useState<LabSozlama | null>(null);
  const [holat, setHolat] = useState<'yuklanmoqda' | 'bor' | 'yoq' | 'xato'>('yuklanmoqda');
  useEffect(() => {
    let tirik = true;
    setSozlama(null); setHolat('yuklanmoqda');
    void labIshOl(kompaniyaId).then((r) => {
      if (!tirik) return;
      if (r.ok) { setSozlama(r.natija.sozlama); setHolat('bor'); } else setHolat(r.code === 'FUNKSIYA_YOQ' ? 'yoq' : 'xato');
    });
    return () => { tirik = false; };
  }, [kompaniyaId]);
  return { sozlama, holat };
}

export function TalabYordam({ kompaniyaId, faol, maydonlar, qiymat, setQiymat, manbalar }: {
  kompaniyaId: number; faol: boolean; maydonlar: readonly SinovMaydon[]; qiymat: Record<string, string>;
  setQiymat: (k: string, v: string) => void; manbalar: ReadonlyArray<readonly [string, string | null | undefined]>;
}) {
  const { sozlama, holat } = useLabSozlama(kompaniyaId);
  const bor = (k: string) => maydonlar.some((m) => m.kalit === k);
  const top = klassTop(manbalar);
  const talab = talabQiymati(sozlama?.klass_talab, qiymat.marka_sinf || top?.klass);
  const toldirildi = useRef(new Set<string>());
  useEffect(() => {
    if (!faol) return;
    const bir = (k: string, v: string | null | undefined) => {
      if (!v || !bor(k) || toldirildi.current.has(k) || (qiymat[k] ?? '').trim()) return;
      toldirildi.current.add(k); setQiymat(k, v);
    };
    bir('marka_sinf', top?.klass);
    bir('talab_mpa', talab?.mpa);
    bir('standart_tahrir', sozlama?.standart);
  });
  if (!faol || !bor('talab_mpa')) return null;
  return (
    <div className="fz-note" data-testid="talab-manba">
      <div className="space-y-0.5 text-[12px]">
        {top && <p className="m-0">{t('Klass')} <b>{top.klass}</b> — {t('manba')}: {t(top.manba)}</p>}
        {talab && (qiymat.talab_mpa ?? '') === talab.mpa && <p className="m-0">{t('Talab')} <b>{talab.mpa} MPa</b> — {t('manba: kompaniya talab jadvali')} ({talab.klass})</p>}
        {holat === 'bor' && !Object.keys(sozlama?.klass_talab ?? {}).length && <p className="m-0 font-semibold" data-testid="talab-birinchi">{t('Talab jadvalini bir marta kiriting')} — {t('«Sinov navbati» bo‘limida. U protokoldagi loyiha talabini o‘zi qo‘yadi.')}</p>}
        {!talab && holat === 'bor' && <p className="m-0">{t('Talab jadvalida bu klass yo‘q — talabni qo‘lda yozing yoki «Namunalar» bo‘limida jadvalni to‘ldiring.')}</p>}
        {holat === 'yoq' && <p className="m-0">{t('Talab jadvali server yangilanmaguncha ishlamaydi — talabni qo‘lda yozing.')}</p>}
      </div>
    </div>
  );
}

export function HukmBlok({ kublar, talab, maslahat, natija, standart }: { kublar: readonly string[]; talab: string | undefined; maslahat: Maslahat; natija: string; standart: string | null }) {
  const s = kubStat(kublar);
  if (!s && !maslahat) return null;
  const minPast = !!s && engKichikPast(s.min, talab);
  return (
    <div className={`fz-note ${maslahat?.natija === 'mos_emas' ? 'fz-note--danger' : ''}`} data-testid="hukm-blok">
      <div className="space-y-0.5 text-[12px]">
        {s && <p className="m-0 tabular-nums" data-testid="kub-stat">{t('Kublar')}: {s.qiymatlar.join(' · ')} MPa · {t('o‘rtacha')} <b>{s.ortacha}</b> · {t('eng kichik')} <b>{s.min}</b>{s.variatsiya == null ? '' : ` · ${t('variatsiya koeffitsiyenti')} ${s.variatsiya}%`}</p>}
        {(maslahat || s) && (
          <p className="m-0 flex flex-wrap items-center gap-2" data-testid="hukm-qator">
            {maslahat && <span className="font-semibold">{t('Hisob bo‘yicha')}: {maslahat.natija === 'mos' ? t('Mos') : t('Mos emas')}</span>}
            {s && <span className={`fz-chip ${minPast ? 'text-warn' : ''}`} data-testid="hukm-min">{t('eng kichik')} {s.min} MPa{minPast ? ` — ${t('talabdan past')}` : ''}</span>}
            {s?.variatsiya != null && <span className="fz-chip">{t('variatsiya koeffitsiyenti')} {s.variatsiya}%</span>}
          </p>
        )}
        {maslahat && talab && <p className="m-0">{t('Qoida: o‘rtacha natija talabdan ({n} MPa) kam bo‘lmasligi kerak. Eng kichik qiymat va variatsiya ma’lumot uchun.', { n: talab })}</p>}
        {standart && <p className="m-0 text-text-dim">{t('Norma')}: {standart}</p>}
        {maslahat?.natija === 'mos_emas' && <p className="m-0 text-danger">{t('«Mos» tanlab yuborib bo‘lmaydi: raqamlar talabni qanoatlantirmaydi.')}</p>}
        {maslahat?.natija === 'mos' && natija === 'mos_emas' && <p className="m-0 text-warn">{t('Raqamlar talabga javob beradi — «Mos emas» sababini xulosada yozing.')}</p>}
      </div>
    </div>
  );
}
