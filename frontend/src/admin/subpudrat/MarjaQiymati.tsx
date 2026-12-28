/**
 * «Sizga qoladi (marja)» ko'rsatilishi — faqat bosh pudratchi. Hisob bitta joyda: `hisob.kelishuvMarjasi`; kelishuv oynasi
 * (BpMarja) va doska (DoskaMarjasi) shu bir xil funksiya va shu bir xil yorliq bilan ko'rsatadi.
 */
import { useEffect, useState } from 'react';
import { useUstamaliSumma } from '../../umumiy/ui/useUstamaliSumma';
import { Money } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { qamrovOl, type Qamrov, type Versiya } from './api';
import { daraxtQur, type Daraxt } from './daraxt';
import type { ajratishDaraxtiOl } from './daraxtOl';
import { kelishuvMarjasi, type Marja } from './hisob';

export function MarjaKorsat({ m, katta = false }: { m: Marja | null; katta?: boolean }) {
  const qoladi = m ? m.marja ?? m.marjaDirekt : null;
  return (
    <span className="inline-flex flex-col" data-testid="marja-qiymati">
      <span className="text-[12px] text-text-mute">{t('Sizga qoladi (marja)')}</span>
      <span>
        <Money value={qoladi} className={katta ? 'text-[20px] font-semibold' : 'font-semibold'} />
        {m?.foiz != null && <span className="ml-1 text-[12px] text-text-mute">{m.foiz.toFixed(1)}%</span>}
      </span>
      {m != null && m.marja == null && m.marjaDirekt != null && <span className="text-[11px] text-text-mute">{t('ustamasiz')}</span>}
    </span>
  );
}

/** Doskadagi bitta kelishuv: joriy variant o'qiladi; smeta daraxti obyekt bo'yicha bir marta (`daraxtOl` keshi). */
export function DoskaMarjasi({ kid, q, daraxtOl }: { kid: number; q: Qamrov; daraxtOl: typeof ajratishDaraxtiOl }) {
  const [x, setX] = useState<{ d: Daraxt; v: Versiya } | null>(null);
  const stavka = useUstamaliSumma(q.obyekt_id, { kompaniyaId: kid });
  useEffect(() => {
    if (q.obyekt_id == null) return;
    let bekor = false;
    void Promise.all([daraxtOl(q.obyekt_id), qamrovOl(kid, q.id)]).then(([d, a]) => {
      if (bekor || !d.ok || !a.ok) return;
      const v = a.natija.versiyalar.find((y) => y.raqam === a.natija.qamrov.versiya);
      if (v) setX({ d: daraxtQur(d.qatorlar), v });
    });
    return () => { bekor = true; };
  }, [kid, q, daraxtOl]);
  return <MarjaKorsat m={x ? kelishuvMarjasi(x.d, x.v, q.usul, q.qqs_foiz, stavka.hisobla) : null} />;
}
