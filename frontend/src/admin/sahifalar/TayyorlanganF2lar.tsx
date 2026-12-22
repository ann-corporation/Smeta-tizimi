import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sbT2AktReestrOl, type T2AktReestr } from '../../api/supabase';
import { f2ImportAktlari, f2ImportQilinganmi } from '../../lib/f2-manba';
import { FmtN } from '../../lib/format';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import { t } from '../../i18n/til';
import { ZakazchigaYuborish } from '../zakazchik/ZakazchigaYuborish';

/**
 * F2 tayyorlash bo'limida: shu obyektda TIZIMDA tayyorlangan F2 lar va «Zakazchikka yuborish» (egasi 2026-10-20).
 * F2 importdan kiritilgan o'tgan davr aktlari bu ro'yxatga kirmaydi — ularni yuborish ma'nosiz.
 * Yuborish faqat ichki tasdiqlangan aktda (tasdiqlash — F2 tarixi va tasdiqlash sahifasida).
 */
export function TayyorlanganF2lar({ kompaniyaId, obyektId, yangilash = 0 }: { kompaniyaId?: number | null; obyektId: number; yangilash?: number }) {
  const [aktlar, setAktlar] = useState<T2AktReestr[] | null>(null);
  const rejim = useF2Rejim(kompaniyaId);
  useEffect(() => {
    let faol = true;
    setAktlar(null);
    void (async () => {
      try {
        const r = await sbT2AktReestrOl(obyektId);
        const f2 = (r.ok ? r.qatorlar ?? [] : []).filter((a) => a.tur === 'f2' && a.holat !== 'bekor');
        // Tezlik (2026-12-22): har akt uchun alohida «importmi?» o'qishi o'rniga BITTA to'plam so'rovi (f2ImportAktlari, F2 tarixidagi kabi).
        // To'plam o'qilmasa — avvalgi akt-akt yo'l (har biri o'z xatosida `false`: tugma yashirilmaydi).
        const importlar = await Promise.resolve().then(() => f2ImportAktlari(f2.map((a) => a.id))).catch(() => null);
        const belgilar = importlar ? f2.map((a) => importlar.has(a.id)) : await Promise.all(f2.map((a) => f2ImportQilinganmi(a.id).catch(() => false)));
        if (faol) setAktlar(f2.filter((_, i) => !belgilar[i]));
      } catch { if (faol) setAktlar([]); }
    })();
    return () => { faol = false; };
  }, [obyektId, yangilash]);
  if (!aktlar?.length) return null;
  return (
    /* 2026-10-27: ro'yxat ish maydonini pastga surib yubormasin — ko'p bo'lsa yig'iq, ochilganda o'zi scroll. */
    <details className="karta p-3 text-[12px]" aria-label={t('Tayyorlangan F2 lar')} open={aktlar.length <= 2}>
      <summary className="cursor-pointer font-semibold text-text">{t('Shu obyektda tayyorlangan F2 lar')} <span className="font-normal text-text-dim">({aktlar.length})</span></summary>
      <ul className="mt-1.5 max-h-[32dvh] space-y-1 overflow-auto">
        {aktlar.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 border-b border-border/40 pb-1 last:border-0">
            <span className="font-medium text-text">№ {a.raqam || '—'}</span>
            <span className="text-text-dim">{a.oy?.slice(0, 7)}</span>
            <span className="tabular-nums text-text-dim"><FmtN val={a.hujjat_jami} /></span>
            <span className={a.lifecycle_status === 'approved' && rejim === 'korporativ' ? 'text-ok' : 'text-warn'}>
              {a.lifecycle_status === 'approved' ? f2Yorliq('holat', rejim) : a.holat === 'qoralama' ? t('qoralama') : a.lifecycle_status ?? a.holat}
            </span>
            <span className="ml-auto flex items-center gap-2">
              {a.lifecycle_status === 'approved'
                ? <ZakazchigaYuborish kompaniyaId={kompaniyaId} aktId={a.id} />
                : <>
                    <Link data-testid="f2-davom" className="fz-btn fz-btn--sm" to={`/admin/f2-tayyorlash?obyekt=${obyektId}&akt=${a.id}`}>{t('Davom ettirish')}</Link>
                    <Link data-testid="f2-tasdiqlash" className="underline text-accent" to={`/admin/f2-tarix?obyekt=${obyektId}`}>{t('Tasdiqlash')}</Link>
                  </>}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
