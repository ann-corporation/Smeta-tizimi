/**
 * TaqdimReestri.tsx — buyurtmachi / texnadzor uchun faqat o'qish reestri: unga YUBORILGAN (taqdim) hujjatlar obyekt va tur
 * bo'yicha. Yangi server yo'q; yuborilmagan hujjat ko'rinmaydi.
 */
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { t } from '../../i18n/til';
import { havolaBandlari, nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';
import { taqdimHolati, taqdimReestri } from '../../lib/ijro-toplam/taqdim';
import { HOLAT_NOM, type Holat } from '../../lib/ijro-toplam/toplam';
import type { TaqdimQisqa } from '../../api/t2-tomon';

const RANG: Record<Holat, string> = { bor: 'text-ok border-ok', imzolanmagan: 'text-warn border-warn', yoq: 'text-danger border-danger' };
const HOLAT_IZOH: Record<Holat, string> = { bor: 'qabul qilingan', imzolanmagan: 'qaror kutilmoqda', yoq: 'qaytarilgan yoki rad etilgan' };

export function TaqdimReestri({ royxat }: { royxat: readonly TaqdimQisqa[] }) {
  const obyektlar = useMemo(() => taqdimReestri(royxat), [royxat]);
  const { bog, menyu } = useKontekstMenyu();
  const nav = useNavigate();
  const yol = (id: number) => `/admin/taqdimlar?id=${id}`;
  const bandlar = (x: TaqdimQisqa): Band[] => [
    { nom: t('Ochish'), belgi: <ExternalLink size={16} aria-hidden="true" />, bos: () => nav(yol(x.id)) },
    ...havolaBandlari(yol(x.id)),
    nusxaBandi(t('Nomini nusxalash'), x.nom),
  ];
  return (
    <div className="flex flex-col gap-3" data-testid="taqdim-reestri">
      <p className="text-[12px] text-text-mute">{t('Faqat sizga yuborilgan hujjatlar ko‘rinadi.')}</p>
      {obyektlar.length === 0 && <p className="text-[13px] text-text-mute">{t('Hujjat yo‘q')}</p>}
      {obyektlar.map((o) => (
        <section key={o.obyekt} className="rounded-md border border-border p-3">
          <h3 className="text-[14px] font-semibold">{o.obyekt || t('Obyekt ko‘rsatilmagan')}</h3>
          <p className="mb-2 text-[13px]">{t('{n} ta yuborilgan hujjatdan {m} tasi qabul qilingan', { n: o.soni, m: o.qabul })}</p>
          <span className="mb-2 block h-2.5 w-full overflow-hidden rounded bg-warn/40" aria-hidden="true"><span className="block h-full bg-ok" style={{ width: `${o.soni ? Math.round((o.qabul / o.soni) * 100) : 0}%` }} /></span>
          {o.bolimlar.map((b) => (
            <details key={b.kod} open={b.qatorlar.length <= 12}>
              <summary className="flex min-h-[40px] cursor-pointer items-center justify-between text-[13px] font-semibold"><span>{t(b.nom)}</span><span className="font-normal text-text-mute">{b.qatorlar.length}</span></summary>
              <ul className="flex flex-col gap-1">
                {b.qatorlar.map((x) => {
                  const h = taqdimHolati(x.holat);
                  return (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1.5 text-[13px]" {...bog(() => bandlar(x), { nom: x.nom })} data-testid="taqdim-yozuv">
                      <span className="min-w-0 flex-1 basis-[200px]"><span className="block">{x.nom}</span><span className="block text-[12px] text-text-mute">{x.taqdim_vaqti.slice(0, 10).split('-').reverse().join('.')} · {x.qarshi_nom ?? '—'} · {t(HOLAT_IZOH[h])}</span></span>
                      <span className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${RANG[h]}`}>{t(HOLAT_NOM[h])}</span>
                      <Link className="fz-btn fz-btn--sm min-h-[40px]" to={yol(x.id)}>{t('Ochish')}</Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </section>
      ))}
      {menyu}
    </div>
  );
}
