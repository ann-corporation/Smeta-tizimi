import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { narxDinamikaRahbar } from '../../api/narx-dinamika-api';
import { farq, pul, sanaMatni } from '../../lib/narx-dinamika/korinish';
import type { NarxRahbarJavob } from '../../lib/narx-dinamika/korinish';

/** Obyekt narx dinamikasi sahifasi: HolatNative `?panel=narx-dinamika` (tab). */
export const narxDinamikaYoli = (obyektId: number) => `/admin/holat/${obyektId}?panel=narx-dinamika`;

/**
 * Rahbar paneli plitkasi «Narx xavfi» (F5): kompaniya bo'yicha qolgan ishning KUTILAYOTGAN narx o'sishi — FAQAT toza keshli obyektlar yig'indisi.
 * Jonli hisob YO'Q (server `t2_narx_dinamika_rahbar_v1` faqat `t2_obyekt_narx_kesh` o'qiydi). Eskirgan/keshsiz obyektlar yig'indiga KIRMAYDI — sanaladi
 * va ro'yxatda ko'rsatiladi (jim 0 emas). Asosiy raqam ustamasiz (QQS siz); ustamali — «taxminiy».
 */
export function NarxXavfiPlitkaKorinishi({ d }: { d: NarxRahbarJavob }) {
  const yangilanmagan = d.eskirgan_soni + d.yoq_soni;
  const jami = d.jami;
  const top = d.obyektlar.filter((o) => o.farq != null && o.farq !== 0).slice(0, 3);
  return (
    <div className="karta flex min-h-[168px] min-w-0 flex-col gap-2 p-5" data-testid="pult-narx-xavfi">
      <span className="flex items-center justify-between text-[12px] font-medium uppercase tracking-[0.04em] text-text-dim">
        {t('Narx xavfi')}<ArrowUpRight size={16} aria-hidden="true" className="opacity-50" />
      </span>
      <div className="min-w-0 text-[22px] font-semibold tabular-nums text-text" data-testid="pult-narx-jami">
        {jami ? <>{farq(jami.qoldiq_farq_ustamasiz)} <span className="text-[13px] font-normal text-text-mute">{t('ustamasiz, QQS siz')}</span></> : <span className="text-text-mute">—</span>}
      </div>
      {jami && (
        <div className="text-[13px] text-text-dim tabular-nums" data-testid="pult-narx-ustamali">
          {jami.ustamali_farq_taxminiy != null
            ? <>{t('Ustamali')}: {farq(jami.ustamali_farq_taxminiy)} <span className="fz-chip fz-chip--warn">{t('taxminiy')}</span></>
            : <>{t('Ustamali')}: — <span className="text-text-mute">{t('hisoblanmadi')}</span></>}
          {jami.nomalum_baza != null && jami.nomalum_baza > 0 && <div className="text-text-mute">{t('Narxi noma‘lum qism (baza narxda)')}: {pul(jami.nomalum_baza)}</div>}
        </div>
      )}
      {top.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-[13px]">
          {top.map((o) => (
            <li key={o.obyekt_id} className="flex items-center justify-between gap-2">
              <Link className="truncate underline-offset-2 hover:underline" to={narxDinamikaYoli(o.obyekt_id)}>{o.nom ?? `#${o.obyekt_id}`}</Link>
              <span className="tabular-nums">{farq(o.farq)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto text-[12px] text-text-mute tabular-nums" data-testid="pult-narx-kesh">
        {t('Hisoblangan obyekt')}: {d.toza_soni} / {d.obyekt_soni}
        {yangilanmagan > 0 && <> · <span className="text-warn" data-testid="pult-narx-yangilanmagan">{t('Eskirgan yoki keshsiz')}: {yangilanmagan}</span></>}
        {d.hisob_sana && <> · {sanaMatni(d.hisob_sana)}</>}
      </div>
    </div>
  );
}

export function NarxXavfiPlitka({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useQuery({
    queryKey: ['narx-dinamika-rahbar', kompaniyaId], staleTime: 60_000, retry: 0,
    queryFn: async () => { const r = await narxDinamikaRahbar(kompaniyaId); if ('code' in r) throw Object.assign(new Error(r.code), { kod: r.code }); return r; },
  });
  if (q.isLoading) return <div className="skel min-h-[168px] rounded-xl" aria-busy="true" />;
  if (q.isError) {
    const kod = (q.error as { kod?: string } | null)?.kod;
    if (kod === 'PERMISSION_DENIED') return null; // ruxsati yo'q rahbarga plitka ko'rsatilmaydi
    return (
      <div className="karta flex min-h-[168px] min-w-0 flex-col gap-2 p-5" data-testid="pult-narx-xavfi" role="status">
        <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-text-dim">{t('Narx xavfi')}</span>
        <div className="text-[22px] font-semibold text-text-mute">—</div>
        <div className="mt-auto text-[12px] text-text-mute">{kod === 'NARX_DINAMIKA_RPC_YOQ' ? t('Narx dinamikasi bazada hali yoqilmagan.') : t('Narx xavfi yuklanmadi.')}</div>
      </div>
    );
  }
  return q.data ? <NarxXavfiPlitkaKorinishi d={q.data} /> : null;
}
