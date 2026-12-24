/** Moderator: yuk reyslaridagi past baholar (1–3 yulduz). Soxta baho sababi bilan bekor qilinadi — o'chirilmaydi, kim va nega bekor qilgani saqlanadi. Ruxsatni server tekshiradi. */
import { useCallback, useEffect, useState } from 'react';
import { toast } from '../../../umumiy/ui/Toast';
import { matnSora } from '../../../umumiy/ui/Tasdiq';
import { t } from '../../../i18n/til';
import { YT_XATO, ytBahoBekor, ytBahoNazorat } from '../../../api/t2-yuk-tashish';
import { sababNomi, type BahoNazoratQator } from '../../../lib/yuk-tashish/baho';

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');

export function BahoNazorat() {
  const [d, setD] = useState<BahoNazoratQator[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const yukla = useCallback(async () => { const r = await ytBahoNazorat(); if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.code); }, []);
  useEffect(() => { void yukla(); }, [yukla]);
  const bekor = async (id: number) => {
    const s = await matnSora({ matn: t('Baho o‘rtachadan chiqariladi. Baho o‘chmaydi, sababi saqlanadi.'), yorliq: t('Sabab (kamida 5 belgi)'), majburiy: true, tasdiqMatni: t('Bahoni bekor qilish') });
    if (!s?.trim()) return;
    setBand(true); const r = await ytBahoBekor(id, s.trim()); setBand(false);
    if (!r.ok) toast(xabar(r.code), 'danger'); else { toast(t('Baho bekor qilindi.'), 'ok'); void yukla(); }
  };
  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Yuk reyslari: past baholar')}>
      <div className="fz-panel__h">{t('Yuk reyslari: past baholar')}</div>
      {xato && <p role="alert" className="m-0 text-[13px]">{xabar(xato)}</p>}
      {!xato && d == null && <p className="m-0 text-[13px] text-text-mute">{t('Yuklanmoqda...')}</p>}
      {d?.length === 0 && <p className="m-0 text-[13px] text-text-mute">{t('Past baho yo‘q.')}</p>}
      {d?.map((b) => (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-[13px]">
          <span className="min-w-0 break-words"><b>★ {b.ball}</b> · {b.tomon === 'ega' ? `${b.kompaniya ?? '—'} → ${b.tashuvchi ?? '—'}` : `${b.tashuvchi ?? '—'} → ${b.kompaniya ?? '—'}`} · ЮТ-{b.bron_id}
            {b.sabablar.length > 0 && <span className="block text-text-mute">{b.sabablar.map((s) => t(sababNomi(s) ?? s)).join(', ')}</span>}
            {b.bekor && <span className="block text-text-mute">{t('Bekor qilingan')}: {b.bekor_sabab ?? '—'}</span>}</span>
          {!b.bekor && <button data-sorovli="" type="button" className="fz-btn fz-btn--ghost min-h-[44px]" disabled={band} onClick={() => void bekor(b.id)}>{t('Bekor qilish')}</button>}
        </div>
      ))}
    </section>
  );
}
