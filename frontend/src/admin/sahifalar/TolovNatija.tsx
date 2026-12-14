import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { tolovHolatOl, type TolovHolat } from '../../api/t2-tolov';
import { t, tilLocale } from '../../i18n/til';

/** Polling cheklovi (AGENTS §7.4: cheksiz sikl yo'q): 2 s dan 10 s gacha oshib boruvchi oraliq, ko'pi bilan 3 daqiqa; yashirin tabda to'xtaydi. */
const BOSHLANGICH_MS = 2000; const MAKS_ORALIQ_MS = 10_000; const MAKS_JAMI_MS = 180_000;
const YAKUNIY = new Set(['tasdiqlandi', 'rad', 'bekor']);

/**
 * Provayder checkout'dan qaytish: /admin/tokenlar?tolov=<buyurtma id>. Holat serverdan (provayder callback'i yozadi); bu yerda hech narsa
 * «tasdiqlanmaydi» — faqat o'qiladi. Tasdiq kelgach balans yangilanadi (onTasdiq).
 */
export function TolovNatija({ sorovId, onTasdiq, onYop }: { sorovId: number; onTasdiq: () => void; onYop: () => void }) {
  const [h, setH] = useState<TolovHolat | null>(null);
  const [toxtadi, setToxtadi] = useState(false);
  const boshlandi = useRef(Date.now());
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tasdiqBerildi = useRef(false);
  const onTasdiqRef = useRef(onTasdiq); onTasdiqRef.current = onTasdiq;

  const tekshir = useCallback(async (oraliq: number) => {
    if (typeof document !== 'undefined' && document.hidden) { taymer.current = setTimeout(() => void tekshir(oraliq), MAKS_ORALIQ_MS); return; }
    const x = await tolovHolatOl(sorovId);
    if (x) {
      setH(x);
      if (x.holat === 'tasdiqlandi' && !tasdiqBerildi.current) { tasdiqBerildi.current = true; onTasdiqRef.current(); }
      if (YAKUNIY.has(x.holat)) return;
    }
    if (Date.now() - boshlandi.current > MAKS_JAMI_MS) { setToxtadi(true); return; }
    taymer.current = setTimeout(() => void tekshir(Math.min(MAKS_ORALIQ_MS, Math.round(oraliq * 1.5))), oraliq);
  }, [sorovId]);

  const qaytaBosh = useCallback(() => {
    if (taymer.current) clearTimeout(taymer.current);
    boshlandi.current = Date.now(); setToxtadi(false); void tekshir(BOSHLANGICH_MS);
  }, [tekshir]);

  useEffect(() => { qaytaBosh(); return () => { if (taymer.current) clearTimeout(taymer.current); }; }, [qaytaBosh]);

  const holat = h?.holat ?? 'kutilmoqda';
  const ok = holat === 'tasdiqlandi'; const yomon = holat === 'rad' || holat === 'bekor';
  const Belgi = ok ? CheckCircle2 : yomon ? XCircle : Clock;
  const sinf = ok ? 'fz-note--ok' : yomon ? 'fz-note--danger' : 'fz-note--info';
  return (
    <section className={`fz-note ${sinf} flex flex-wrap items-center gap-3`} role="status" aria-live="polite" data-testid="tolov-natija">
      <Belgi size={18} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{t('Toʻlov #{id}', { id: sorovId })}</div>
        <div className="text-[13px]">
          {ok ? t('Toʻlov qabul qilindi — {n} token hisobingizga yozildi.', { n: Number(h?.token ?? 0).toLocaleString(tilLocale()) })
            : holat === 'bekor' ? t('Toʻlov bekor qilindi.')
            : holat === 'rad' ? t('Toʻlov tasdiqlanmadi. Pul yechilgan boʻlsa, yordam xizmatiga murojaat qiling.')
            : toxtadi ? t('Tekshirish toʻxtadi. Toʻlov tasdiqlansa, tokenlar avtomatik yoziladi; «Qayta tekshirish» ni bosing.')
            : t('Toʻlov kutilmoqda — provayderdan tasdiq kelishini kutyapmiz.')}
        </div>
      </div>
      {!ok && !yomon && toxtadi && <button type="button" className="fz-btn" onClick={qaytaBosh}>{t('Qayta tekshirish')}</button>}
      <button type="button" className="fz-btn" onClick={onYop}>{t('Yopish')}</button>
    </section>
  );
}
