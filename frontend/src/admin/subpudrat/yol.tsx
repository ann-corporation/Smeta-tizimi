/**
 * Ikki mavjud sahifaning (`/admin/subpudrat`, `/admin/subpudratchi`) asosiy ko'rinishi. Yangi sahifa/menyu bandi yo'q.
 * Server migratsiyasi hali qo'llanmagan (FUNKSIYA_YOQ) — avvalgi sahifa AYNAN o'z holicha ko'rsatiladi.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { ErrorState, LoadingState } from '../../umumiy/ui/tizim';
import { qamrovlarOl, type Qamrov, type Rad } from './api';
import { xatoMatni } from './matn';
import Doska from './Doska';
import Takliflar from './Takliflar';

type Holat = { tur: 'yuk' } | { tur: 'bor'; q: Qamrov[] } | { tur: 'xato'; r: Rad };

function useQamrovlar() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const [h, setH] = useState<Holat>({ tur: 'yuk' });
  const yukla = useCallback(async () => {
    if (kid == null) return;
    const r = await qamrovlarOl(kid);
    setH(r.ok ? { tur: 'bor', q: r.natija } : { tur: 'xato', r });
  }, [kid]);
  useEffect(() => { setH({ tur: 'yuk' }); void yukla(); }, [yukla]);
  return { kid, h, yukla };
}

export function BpBosh({ eski }: { eski: ReactNode }) {
  const { kid, h, yukla } = useQamrovlar();
  if (kid == null) return <>{eski}</>;
  if (h.tur === 'yuk') return <div className="p-4"><LoadingState variant="table" /></div>;
  if (h.tur === 'xato') {
    if (h.r.code === 'FUNKSIYA_YOQ') return <>{eski}</>;
    return <div className="p-4"><ErrorState reason={xatoMatni(h.r)} onRetry={() => void yukla()} /></div>;
  }
  return <Doska qamrovlar={h.q} yangila={() => void yukla()} />;
}

export function SpBosh({ eski }: { eski: ReactNode }) {
  const { kid, h } = useQamrovlar();
  if (kid == null) return <>{eski}</>;
  if (h.tur === 'yuk') return <div className="p-4"><LoadingState variant="table" /></div>;
  /* Taklif yo'q yoki server hali eski — bugungi ko'rinish (kunlik hajm, aktlar) o'zgarmaydi. */
  const meniki = h.tur === 'bor' ? h.q.filter((q) => q.tomon === 'sp') : [];
  return meniki.length ? <Takliflar qatorlar={meniki} /> : <>{eski}</>;
}
