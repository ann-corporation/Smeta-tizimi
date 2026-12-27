/** FAQAT bosh pudratchi: marja (ustamali, QQS siz), o'z xarajat bahosi va (bo'lsa) qo'shimcha kelishuvdan keyingi marja. Subpudratchi ko'rinishi bu faylni hech qachon chizmaydi. */
import { useEffect, useState } from 'react';
import { useUstamaliSumma } from '../../umumiy/ui/useUstamaliSumma';
import { Money, ErrorState } from '../../umumiy/ui/tizim';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { ayirma2 } from '../../lib/hisob-yadro';
import { t } from '../../i18n/til';
import { daraxtQur, type Daraxt } from './daraxt';
import { ajratishDaraxtiOl } from './daraxtOl';
import { bpTomoni, jamla, kesimi, marjaHisobi, spUstamali, versiyaDirekt, versiyaKesimi, type Marja } from './hisob';
import type { Usul, Versiya } from './api';
import { Chiziq, Pul } from './qismlar';

export default function BpMarja({ kid, obyektId, versiya, usul, qqs, yangi, xarajat, xarajatSaqla }: {
  kid: number; obyektId: number; versiya: Versiya; usul: Usul; qqs: number;
  /** Javob kutayotgan qo'shimcha kelishuv: marja «hozir → keyin». */
  yangi?: Versiya | null;
  /** O'z xarajat bahosi (qo'lda). `xarajatSaqla` berilmasa qator ko'rsatilmaydi. */
  xarajat?: number | null; xarajatSaqla?: (summa: number | null) => void;
}) {
  const [d, setD] = useState<Daraxt | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [qiymat, setQiymat] = useState('');
  const stavka = useUstamaliSumma(obyektId, { kompaniyaId: kid });
  useEffect(() => { setQiymat(xarajat == null ? '' : String(xarajat)); }, [xarajat]);
  useEffect(() => {
    let bekor = false;
    void ajratishDaraxtiOl(obyektId).then((r) => {
      if (bekor) return;
      if (r.ok) setD(daraxtQur(r.qatorlar)); else setXato(r.error);
    });
    return () => { bekor = true; };
  }, [obyektId]);

  if (xato) return <ErrorState reason={xato} />;
  if (!d) return null;
  const hisob = (v: Versiya): Marja | null => {
    const ishlar = v.qatorlar.flatMap((q) => {
      const s = d.id.get(q.qator_id);
      return s && q.hajm != null && (s.hajm ?? 0) > 0 ? [{ q: s, hajm: q.hajm, narx: null }] : [];
    });
    if (ishlar.length !== v.qatorlar.length) return null;
    const bp = ishlar.map((i) => bpTomoni(d, i));
    const u = spUstamali(versiyaKesimi(v.qatorlar), usul, v.param, qqs);
    const direkt = versiyaDirekt(v.qatorlar);
    return marjaHisobi(jamla(bp, stavka.hisobla(kesimi(bp))), { direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: null });
  };
  const m = hisob(versiya);
  if (!m) return <p className="fz-note m-0">{t('Smeta versiyasi o‘zgargan — marja hisoblanmadi.')}</p>;
  const qoladi = m.marja ?? m.marjaDirekt;
  const m2 = yangi ? hisob(yangi) : null;
  const saqlangan = xarajat == null ? '' : String(xarajat);

  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Sizning marjangiz')} data-testid="bp-marja">
      <div className="flex flex-wrap items-end gap-6">
        <div><div className="text-[12px] text-text-mute">{t('Smeta bo‘yicha (sizda)')}</div><Pul j={m.bp} /></div>
        <div><div className="text-[12px] text-text-mute">{t('Subpudratchiga')}</div><Pul j={m.sp} /></div>
        <div><div className="text-[12px] text-text-mute">{t('Sizga qoladi (marja)')}</div>
          <Money value={qoladi} className="text-[20px] font-semibold" />{m.foiz != null && <span className="ml-1 text-[12px] text-text-mute">{m.foiz.toFixed(1)}%</span>}
          {m.marja == null && m.marjaDirekt != null && <div className="text-[11px] text-text-mute">{t('ustamasiz')}</div>}
        </div>
        {m2 && (
          <div data-testid="marja-keyin"><div className="text-[12px] text-text-mute">{t('Qo‘shimcha kelishuvdan keyin marja')}</div>
            <Money value={m2.marja ?? m2.marjaDirekt} className="text-[20px] font-semibold" /> <Money value={ayirma2(m2.marja ?? m2.marjaDirekt, qoladi)} signed className="text-[12px] text-text-mute" />
          </div>
        )}
      </div>
      <Chiziq ulush={m.bp.ustamali && m.sp.ustamali != null ? m.sp.ustamali / m.bp.ustamali : 0} matn={t('Ko‘k qism — subpudratchiga, qolgani — sizning marjangiz')} />
      {xarajatSaqla && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <label className="flex items-center gap-2">{t('O‘z xarajatingiz (bahongiz, QQS siz)')}
            <MoneyInput className="w-[160px] px-2 py-1 text-right" aria-label={t('O‘z xarajatingiz (bahongiz, QQS siz)')} value={qiymat} onValueChange={setQiymat} /></label>
          <button type="button" className="fz-btn fz-btn--sm" disabled={qiymat === saqlangan}
            onClick={() => { const s = qiymat.replace(/\s/g, '').replace(',', '.'); const n = s === '' ? null : Number(s); if (n == null || n >= 0) xarajatSaqla(n); }}>{t('Saqlash')}</button>
          {xarajat != null && <span>{t('Xarajatdan keyin qoladi:')} <Money value={ayirma2(qoladi, xarajat)} className="font-semibold" /></span>}
        </div>
      )}
    </section>
  );
}
