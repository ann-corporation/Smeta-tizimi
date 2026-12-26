/** FAQAT bosh pudratchi: joriy taklifdagi marja (ustamali, QQS siz). Subpudratchi ko'rinishi bu faylni hech qachon chizmaydi. */
import { useEffect, useState } from 'react';
import { useUstamaliSumma } from '../../umumiy/ui/useUstamaliSumma';
import { Money, ErrorState } from '../../umumiy/ui/tizim';
import { sbT2DaraxtOl } from '../../api/supabase';
import { t } from '../../i18n/til';
import { daraxtQur, DARAXT_USTUNLAR, type Daraxt, type Qd } from './daraxt';
import { bpTomoni, jamla, kesimi, marjaHisobi, spUstamali, versiyaDirekt, versiyaKesimi } from './hisob';
import type { Usul, Versiya } from './api';
import { Chiziq, Pul } from './qismlar';

export default function BpMarja({ kid, obyektId, versiya, usul, qqs }: { kid: number; obyektId: number; versiya: Versiya; usul: Usul; qqs: number }) {
  const [d, setD] = useState<Daraxt | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const stavka = useUstamaliSumma(obyektId, { kompaniyaId: kid });
  useEffect(() => {
    let bekor = false;
    void sbT2DaraxtOl(obyektId, DARAXT_USTUNLAR).then((r) => {
      if (bekor) return;
      if (r.ok) setD(daraxtQur((r.qatorlar ?? []) as unknown as Qd[])); else setXato(r.error ?? t('Smeta yuklanmadi'));
    });
    return () => { bekor = true; };
  }, [obyektId]);

  if (xato) return <ErrorState reason={xato} />;
  if (!d) return null;
  const ishlar = versiya.qatorlar.flatMap((q) => {
    const s = d.id.get(q.qator_id);
    return s && q.hajm != null && (s.hajm ?? 0) > 0 ? [{ q: s, hajm: q.hajm, narx: null }] : [];
  });
  if (ishlar.length !== versiya.qatorlar.length) return <p className="fz-note m-0">{t('Smeta versiyasi o‘zgargan — marja hisoblanmadi.')}</p>;
  const bp = ishlar.map((i) => bpTomoni(d, i));
  const bpJ = jamla(bp, stavka.hisobla(kesimi(bp)));
  const u = spUstamali(versiyaKesimi(versiya.qatorlar), usul, versiya.param, qqs);
  const direkt = versiyaDirekt(versiya.qatorlar);
  const m = marjaHisobi(bpJ, { direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: null });

  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Sizning marjangiz')} data-testid="bp-marja">
      <div className="flex flex-wrap items-end gap-6">
        <div><div className="text-[12px] text-text-mute">{t('Smeta bo‘yicha (sizda)')}</div><Pul j={m.bp} /></div>
        <div><div className="text-[12px] text-text-mute">{t('Subpudratchiga')}</div><Pul j={m.sp} /></div>
        <div><div className="text-[12px] text-text-mute">{t('Sizga qoladi (marja)')}</div>
          <Money value={m.marja ?? m.marjaDirekt} className="text-[20px] font-semibold" />{m.foiz != null && <span className="ml-1 text-[12px] text-text-mute">{m.foiz.toFixed(1)}%</span>}
          {m.marja == null && m.marjaDirekt != null && <div className="text-[11px] text-text-mute">{t('ustamasiz')}</div>}
        </div>
      </div>
      <Chiziq ulush={m.bp.ustamali && m.sp.ustamali != null ? m.sp.ustamali / m.bp.ustamali : 0} matn={t('Ko‘k qism — subpudratchiga, qolgani — sizning marjangiz')} />
    </section>
  );
}
