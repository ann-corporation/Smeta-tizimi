/**
 * Superadmin pulti manbalari — har biri alohida yuklanadi; biri o'qilmasa, faqat o'sha blok «noma'lum».
 * Yangi API yo'q: /api/boshqaruv (umumiy, tolovlar, token_saga, xarajat, disk, hujjat_daromad), AI markazi, /api/system-control, token holati (kurs).
 */
import { useCallback, useEffect, useState } from 'react';
import { t } from '../../../i18n/til';
import { boshqaruvOqi, type BSagaKutilmoqda, type BTolov, type BUmumiy, type BXarajat, type BDisk, type BHujjatDaromad, type BManba } from '../../../api/t2-boshqaruv';
import { markazOl, type Markaz } from '../../../api/t2-agent-ish';
import { systemControlGlobalOl } from '../../../api/t2-control';
import { tokenHolatOl } from '../../../api/t2-token';
import { oyKaliti } from './pult-hisob';
import type { SystemIncident, SystemJob } from '../../../components/system-control/types';

export type Manba<T> = { d: T | null; xato: string | null };
const BOSH = { d: null, xato: null };
type Javob<T> = { ok: true; natija: T } | { ok: false; error: string };

async function oqi<T>(fn: () => Promise<Javob<T>>): Promise<Manba<T>> {
  try { const r = await fn(); return r.ok ? { d: r.natija, xato: null } : { d: null, xato: r.error }; }
  catch (e) { return { d: null, xato: e instanceof Error ? e.message : String(e) }; }
}

export function usePultManbalar(kompaniyaId: number | null) {
  const [umumiy, setUmumiy] = useState<Manba<BUmumiy>>(BOSH);
  const [tolov, setTolov] = useState<Manba<BTolov[]>>(BOSH);
  const [saga, setSaga] = useState<Manba<{ kutilmoqda: BSagaKutilmoqda[] }>>(BOSH);
  const [ai, setAi] = useState<Manba<Markaz>>(BOSH);
  const [tizim, setTizim] = useState<Manba<{ incidents: SystemIncident[]; jobs: SystemJob[] }>>(BOSH);
  const [xarajat, setXarajat] = useState<Manba<BXarajat>>(BOSH);
  const [disk, setDisk] = useState<Manba<BDisk>>(BOSH);
  const [manba, setManba] = useState<Manba<BManba>>(BOSH);
  const [hujjat, setHujjat] = useState<Manba<BHujjatDaromad>>(BOSH);
  const [kurs, setKurs] = useState<Manba<number>>(BOSH);
  const [vaqt, setVaqt] = useState<Date | null>(null);

  const yukla = useCallback(async () => {
    await Promise.all([
      oqi(() => boshqaruvOqi<BUmumiy>('umumiy')).then(setUmumiy),
      oqi(() => boshqaruvOqi<BTolov[]>('tolovlar')).then(setTolov),
      oqi(() => boshqaruvOqi<{ kutilmoqda: BSagaKutilmoqda[] }>('token_saga')).then(setSaga),
      oqi(markazOl).then(setAi),
      oqi(() => boshqaruvOqi<BXarajat>('xarajat', { oy_dan: oyKaliti(new Date(), -1), oy_gacha: oyKaliti() })).then(setXarajat),
      oqi(() => boshqaruvOqi<BDisk>('disk')).then(setDisk),
      oqi(() => boshqaruvOqi<BManba>('manba', { kun: 30 })).then(setManba),
      oqi(() => boshqaruvOqi<BHujjatDaromad>('hujjat_daromad', { oy_dan: oyKaliti(new Date(), -5), oy_gacha: oyKaliti() })).then(setHujjat),
      systemControlGlobalOl().then((r) => setTizim({ d: { incidents: r.incidents ?? [], jobs: r.jobs ?? [] }, xato: null }))
        .catch((e: unknown) => setTizim({ d: null, xato: (e as { code?: string })?.code ?? String(e) })),
      kompaniyaId
        ? oqi(() => tokenHolatOl(kompaniyaId)).then((h) => setKurs(h.d ? { d: Number(h.d.sozlama.usd_kurs) || null, xato: null } : { d: null, xato: h.xato }))
        : Promise.resolve(setKurs({ d: null, xato: t('kompaniya tanlanmagan — dollar kursi olinmadi') })),
    ]);
    setVaqt(new Date());
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  return { umumiy, tolov, saga, ai, tizim, xarajat, disk, manba, hujjat, kurs, vaqt, yukla };
}
