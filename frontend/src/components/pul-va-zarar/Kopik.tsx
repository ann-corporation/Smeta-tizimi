/** «Olinmagan pul» ko'prigi: bajarilgan → F-2 → F-3 → avans zachoti → to'langan → qoldiq, va yonida olingan avans. */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { shartnomaSvodOl } from '../../api/t2-nakopitelniy';
import { ikkiTomon, type BuyurtmachiTomon } from '../../lib/moliya/ikki-tomon';
import { shartnomaSvodi } from '../../lib/nakopitelniy-svod';
import type { QotganNatija } from '../../lib/pul-va-zarar/qotgan';
import { qisqa } from '../../lib/vizual/matn';
import { useRahbarPanel } from '../../api/t2-rahbar-panel';
import { TARIF, avansQismi, qarz, qarzQismi, type Qarz } from '../../lib/raqam-manba';
import { Qanday } from '../../lib/raqam-manba/Qanday';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';

function useBuyurtmachi(kid: number | null): { b: BuyurtmachiTomon | null; yuklanmoqda: boolean; xato: boolean; qayta: () => void } {
  const q = useQuery({
    queryKey: ['shartnoma-svod-buyurtmachi', kid], enabled: kid != null, staleTime: 10 * 60_000, retry: false,
    queryFn: async () => { const r = await shartnomaSvodOl(kid as number); if (!r.ok) throw new Error(r.error); return r.natija.shartnomalar; },
  });
  const b = useMemo(() => (q.data ? ikkiTomon(q.data.map(shartnomaSvodi)).buyurtmachi : null), [q.data]);
  return { b, yuklanmoqda: kid != null && q.isPending, xato: q.isError, qayta: () => void q.refetch() };
}

const son = (v: number | null) => (v == null ? t('noma’lum') : qisqa(v));

/** Buyurtmachi qarzi/avansi — rahbar paneli bilan bitta manba. Paket yo'q yoki chala — null. */
function useQarz(kid: number | null): Qarz | null {
  const p = useRahbarPanel(kid).data;
  return p?.kartalar?.debitor ? qarz(p) : null;
}

/** Bosh sahifa kartasi uchun bitta qator: yopilmagan avans (olinmagan puldan ayirilmaydi — yonida ko'rsatiladi). */
export function OlinganAvans({ kid }: { kid: number }) {
  const q = useQarz(kid);
  if (!q) return null;
  const a = avansQismi(q.qiymat);
  return <p className="text-[12.5px]" data-testid="olingan-avans">{t('Buyurtmachidan yopilmagan avans (QQS bilan)')}: {son(a)}{a != null && a > 0 ? ` — ${t('yuqoridagi summadan ayirilmagan')}` : ''}</p>;
}

export function KopikKorinishi({ n, b, q: qz }: { n: QotganNatija; b: BuyurtmachiTomon | null; q: Qarz | null }) {
  const avansSon = avansQismi(qz?.qiymat ?? null);
  const avansBor = avansSon != null && avansSon > 0;
  const f3Yoq = b != null && b.f3Soni === 0;
  const qadamlar: { kalit: string; nom: string; v: number | null; izoh: string }[] = [
    { kalit: 'f2siz', nom: t('Bajarilgan, F-2 qilinmagan'), v: n.joylar[0]?.summa ?? null, izoh: t('ustamali, QQS siz') },
    { kalit: 'f3siz', nom: t('F-2 bor, F-3 berilmagan'), v: n.joylar[1]?.yalpi ?? n.joylar[1]?.summa ?? null, izoh: t('ustamali, QQS siz') },
    { kalit: 'f3', nom: t('F-3 berilgan'), v: b ? b.f3 : null, izoh: b ? t('{n} ta · QQS bilan', { n: b.f3Soni }) : t('o‘qilmadi') },
    { kalit: 'zachot', nom: t('Avans zachoti'), v: null, izoh: t('tizimda zachet yozuvi yo‘q') },
    { kalit: 'tolangan', nom: t('To‘langan'), v: b ? b.tushum : null, izoh: t('QQS bilan, avans bilan birga') },
    { kalit: 'qoldiq', nom: t('Buyurtmachi qarzi (QQS bilan)'), v: qarzQismi(qz?.qiymat ?? null), izoh: qz?.asos === 'qabul' ? t('qabul qilingan F-2 − to‘lovlar') : t('tasdiqlangan F-2 − to‘lovlar') },
  ];
  return (
    <section className="fz-panel mb-4" aria-label={t('Bajarilgandan to‘lovgacha')} data-testid="kopik">
      <h2 className="text-[13px] font-semibold">{t('Bajarilgandan to‘lovgacha')}</h2>
      <ol className="m-0 flex list-none flex-col gap-1 p-0 md:flex-row md:items-stretch">
        {qadamlar.map((q, i) => (
          <li key={q.kalit} className="flex min-w-0 flex-1 items-center gap-1" data-testid={`kopik-${q.kalit}`}>
            <div className="min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-2 py-1.5">
              <span className="block text-[11px] leading-tight text-text-mute">{q.nom}</span>
              <b className={`block text-[15px] tabular-nums ${q.v == null ? 'font-normal text-text-mute' : ''}`}>{son(q.v)}</b>
              <span className="block text-[10.5px] leading-tight text-text-mute">{q.izoh}</span>
            </div>
            {i < qadamlar.length - 1 && <ChevronRight size={14} aria-hidden="true" className="hidden shrink-0 text-text-mute md:block" />}
          </li>
        ))}
      </ol>
      {qz && <p className="text-[13px]" data-testid="kopik-avans">{t('Buyurtmachidan yopilmagan avans (QQS bilan)')}: {son(avansSon)}.{avansBor ? ` ${t('U yuqoridagi «olinmagan pul»dan ayirilmagan.')}` : ''}</p>}
      {(qz?.qabulQilinmagan ?? 0) > 0 && <p className="text-[13px] text-warn" data-testid="kopik-qabul-kutilmoqda">{t('Qabul kutilmoqda (qarzga kirmaydi)')}: {son(qz!.qabulQilinmagan)}</p>}
      {qz?.asos === 'belgisiz' && <QabulBelgisiz />}
      {qz && <Qanday matn={TARIF.qarz(qz.asos)} />}
      <p className="text-[11.5px] text-text-mute">{t('Qadamlar har xil darajada (QQS siz va QQS bilan), shuning uchun bir-biriga qo‘shilmaydi.')}</p>
    </section>
  );
}

export default function Kopik({ n, kid }: { n: QotganNatija; kid: number | null }) {
  const { b, yuklanmoqda, xato, qayta } = useBuyurtmachi(kid);
  const q = useQarz(kid);
  return (
    <>
      <KopikKorinishi n={n} b={b} q={q} />
      {yuklanmoqda && <p role="status" className="mb-3 text-[12px] text-text-mute">{t('F-3 va to‘lovlar yuklanmoqda…')}</p>}
      {xato && <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-[12.5px] text-danger">{t('F-3 va to‘lovlarni o‘qib bo‘lmadi.')}<button type="button" className="fz-btn fz-btn--sm" onClick={qayta}>{t('Qayta urinish')}</button></p>}
    </>
  );
}
