import { useEffect, useState, type ComponentProps } from 'react';
import { bolimF2PaketOl, obyektF2PaketOl } from '../../api/t2-obyekt-f2';
import { ayirma2 } from '../../lib/hisob-yadro';
import type { SummaPaket } from '../../lib/summa-paket';
import { t } from '../../i18n/til';
import { SummaJuft } from './SummaJuft';

/**
 * Obyekt F-2 jami — bitta savolga bitta raqam (docs/BITTA_RAQAM.md A1): server paketi har aktning o'z podvali bilan hisoblaydi.
 * `ustamasiz` — ekrandagi qatorlar jami; paket bilan mos kelmasa (boshqa kesim / eskirgan) paket ishlatilmaydi.
 * `versiya` o'zgarsa (saqlashdan keyin) qayta o'qiladi.
 */
export function useObyektF2Paket(obyektId: number | null | undefined, versiya?: unknown): SummaPaket | null {
  const [holat, setHolat] = useState<{ id: number; paket: SummaPaket | null } | null>(null);
  useEffect(() => {
    if (!obyektId) return;
    let tirik = true;
    void obyektF2PaketOl(obyektId).then((paket) => { if (tirik) setHolat({ id: obyektId, paket }); });
    return () => { tirik = false; };
  }, [obyektId, versiya]);
  return holat && holat.id === obyektId ? holat.paket : null;
}

/** Ekrandagi ustamasiz jami bilan server paketi bir xil narsani o'lchayaptimi (1 so'mgacha farq — yaxlitlash). */
export const paketMos = (paket: SummaPaket | null, ustamasiz: number | null | undefined): paket is SummaPaket => {
  const f = paket ? ayirma2(paket.ustamasiz, ustamasiz) : null;
  return f != null && Math.abs(f) < 1;
};

type Juft = ComponentProps<typeof SummaJuft>;

export function ObyektF2Jami({ versiya, ...p }: Juft & { versiya?: unknown }) {
  const paket = useObyektF2Paket(p.obyektId, versiya ?? p.ustamasiz);
  return paketMos(paket, p.ustamasiz)
    ? <SummaJuft paket={paket} kichik={p.kichik} className={p.className} yorliq={p.yorliq} />
    : <SummaJuft {...p} />;
}

/**
 * Bo'lim F-2 jami — har aktning o'z podvali bilan (server paketi). Server javobi yo'q yoki ustamasizi ekrandagi qatorlar bilan
 * mos kelmasa — avvalgi ko'rinish (smeta ustamasi), ochiq aytilgan holda.
 */
export function BolimF2Jami({ bolimId, ...p }: Juft & { bolimId: number }) {
  const [paket, setPaket] = useState<SummaPaket | null>(null);
  const { obyektId, ustamasiz } = p;
  useEffect(() => {
    setPaket(null);
    if (!obyektId || bolimId <= 0 || !ustamasiz) return;
    let tirik = true;
    void bolimF2PaketOl(obyektId, bolimId).then((x) => { if (tirik) setPaket(x); });
    return () => { tirik = false; };
  }, [obyektId, bolimId, ustamasiz]);
  return paketMos(paket, ustamasiz)
    ? <span data-testid="bolim-f2-akt-podvali" title={t('Har akt o‘z podvali bilan')}><SummaJuft paket={paket} kichik={p.kichik} className={p.className} yorliq={p.yorliq} /></span>
    : <SummaJuft {...p} />;
}

/** Obyekt F-2 jami — bo'limlar ustidagi bitta qator (aktlarning o'z ustamasi bilan). */
export function ObyektF2Qator({ obyektId, versiya }: { obyektId: number; versiya?: unknown }) {
  const paket = useObyektF2Paket(obyektId, versiya);
  if (!paket) return null;
  return (
    <span className="inline-flex flex-wrap items-start gap-1.5 text-[11px] text-text-mute" data-testid="obyekt-f2-jami">
      <span className="pt-0.5 font-semibold uppercase tracking-wide">{t('Obyekt F2 jami')}</span>
      <SummaJuft paket={paket} kichik />
      <span className="pt-0.5">{t('har akt o‘z podvali bilan')}</span>
    </span>
  );
}
