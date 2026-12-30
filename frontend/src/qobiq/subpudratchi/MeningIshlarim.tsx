/**
 * «Mening ishlarim» — subpudratchi Bosh sahifasi: menga topshirilgan ish (obyekt, hajm, MENING narxim, summa, holat) va uch tez amal.
 * Mavjud o'qishlar (sub_ishlarim / sub_aktlar / sub_tolov) va mavjud kabinet sahifasi; bosh pudratchining smetasi, ustamasi,
 * buyurtmachi shartnomasi va boshqa subpudratchi narxi bu javoblarda umuman yo'q. Summa — lib/subpudratchi/hisob.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { subAktlarOl, subIshlarimOl, subTolovOl } from '../../api/t2-sub';
import { subQatorSumma } from '../../lib/subpudratchi/hisob';
import { ISH_HOLATI_NOMI, ishHolati, juftKaliti, tolanganJuftlar, type IshHolati } from '../../lib/subpudratchi/ishHolati';
import { hajmKorsat, pulKorsat } from '../../admin/subpudratchi/sub-ui';
import { t } from '../../i18n/til';
import { yoki } from '../tomon/ulashilgan';
import { SUB_AMALLAR } from './aniqlash';

const KORINADI = 5;
const RANG: Record<IshHolati, string> = {
  topshirilgan: 'bg-surface-3 text-text-dim', bajarilmoqda: 'bg-accent-soft text-accent-text', akt_yuborilgan: 'bg-accent-soft text-accent-text',
  qabul: 'bg-surface-3 text-ok', tolangan: 'bg-surface-3 text-ok',
};

const sozlama = { staleTime: 60_000, retry: false, refetchOnWindowFocus: false } as const;

export function MeningIshlarim({ kid }: { kid: number }) {
  const ishlar = useQuery({ queryKey: ['sub-mening', 'ishlar', kid], ...sozlama, queryFn: async () => (await yoki(subIshlarimOl(kid))).ishlar });
  const aktlar = useQuery({ queryKey: ['sub-mening', 'aktlar', kid], ...sozlama, queryFn: async () => (await yoki(subAktlarOl(kid, 'yuborilgan'))).aktlar });
  const tolov = useQuery({ queryKey: ['sub-mening', 'tolov', kid], ...sozlama, queryFn: async () => (await yoki(subTolovOl(kid))).aktlar });
  const tolandi = tolanganJuftlar(aktlar.data ?? [], tolov.data ?? []);
  const tuzatish = (aktlar.data ?? []).filter((a) => a.holat === 'tuzatish').length;
  const royxat = ishlar.data ?? [];

  return (
    <section data-testid="mening-ishlarim" aria-label={t('Mening ishlarim')}>
      <h3 className="mb-2 text-[18px] font-bold">{t('Mening ishlarim')}{ishlar.data ? <span className="ml-2 text-[14px] font-normal text-text-dim">{royxat.length}</span> : null}</h3>
      <div className="mb-3 flex flex-wrap gap-2" data-testid="mening-amallar">
        {SUB_AMALLAR.map((a, i) => <Link key={a.kalit} to={a.yol} data-testid={a.kalit}
          className={`inline-flex min-h-11 items-center rounded-[10px] px-4 text-[15px] font-semibold ${i === 0 ? 'bg-accent text-on-accent hover:opacity-90' : 'border border-border bg-surface hover:bg-surface-3'}`}>{t(a.nom)}</Link>)}
      </div>
      {tuzatish > 0 && <p className="mb-2 text-[13px] font-semibold text-warn" role="status">{t('Tuzatishga qaytgan akt: {n}', { n: tuzatish })}</p>}
      {ishlar.isPending && <div className="h-24 animate-pulse rounded-xl bg-surface-2" data-testid="mening-yuklanmoqda" />}
      {ishlar.isError && (
        <div className="rounded-xl border border-border bg-surface p-3 text-[14px]" role="alert" data-testid="mening-xato">
          <p>{t('Ishlar ro‘yxatini yuklab bo‘lmadi.')}</p>
          <button type="button" className="mt-2 min-h-11 rounded-[10px] border border-border px-3 text-[14px] font-medium hover:bg-surface-3" onClick={() => void ishlar.refetch()}>{t('Qayta urinish')}</button>
        </div>
      )}
      {ishlar.data && royxat.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-surface p-3 text-[14px]" data-testid="mening-bosh">
          <p>{t('Hozircha sizga ish topshirilmagan. Bosh pudratchi ish topshirgach, shu yerda ko‘rinadi.')}</p>
          <Link to="/q/a/murojaatlar" className="mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-text underline">{t('Bosh pudratchiga yozish')}</Link>
        </div>
      )}
      {royxat.length > 0 && (
        <ul className="flex flex-col gap-2">
          {royxat.slice(0, KORINADI).map((i) => {
            const h = ishHolati(i, tolandi.has(juftKaliti(i.aloqa_id, i.obyekt_id)));
            return (
              <li key={i.id}>
                <Link to={i.oyna_obyekt_id != null && (i.narx_yopiq || i.qamrov_id == null) ? `/q/a/maydon?tab=bugun&obyekt=${i.oyna_obyekt_id}` : i.oyna_obyekt_id != null ? `/q/a/subpudratchi?bolim=kelishuv&id=${i.qamrov_id}` : `/q/a/subpudratchi?obyekt=${i.obyekt_id}`} data-testid={`mening-ish-${i.id}`} className="block rounded-xl border border-border bg-surface px-3 py-2.5 hover:bg-surface-3">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13px] text-text-dim">{i.obyekt_nom} · {i.gc_nom}</span>
                    <span className={`flex-none rounded-full px-2 py-0.5 text-[12px] font-semibold ${RANG[h]}`} data-testid="mening-holat">{t(ISH_HOLATI_NOMI[h])}</span>
                  </span>
                  <span className="mt-0.5 block break-words text-[15px] font-semibold">{i.nom ?? i.kod ?? '—'}</span>
                  <span className="mt-0.5 block text-[13px] tabular-nums">
                    {i.narx_yopiq ? <>{hajmKorsat(i.hajm)} {i.birlik} · {t('narx sizga ochilmagan')}</> : <>{hajmKorsat(i.hajm)} {i.birlik} × {i.narx == null ? t('narx kelishilmagan') : pulKorsat(i.narx)} = <b>{pulKorsat(subQatorSumma(i.hajm, i.narx))}</b> <span className="text-text-dim">{t('(QQS siz)')}</span></>}
                  </span>
                  {i.fakt_hajm != null && <span className="block text-[12px] text-text-dim" data-testid="mening-fakt">{t('Bajarilgan')}: {hajmKorsat(i.fakt_hajm)} {i.birlik}{Number(i.bugun_hajm) > 0 && <> · {t('Bugun')}: {hajmKorsat(i.bugun_hajm)}</>}</span>}
                  {i.qabul_hajm > 0 && h === 'bajarilmoqda' && <span className="block text-[12px] text-text-dim">{t('Qabul qilingan hajm')}: {hajmKorsat(i.qabul_hajm)} {i.birlik}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {royxat.length > KORINADI && <Link to="/q/a/subpudratchi" className="mt-1 inline-flex min-h-11 items-center text-[14px] font-semibold text-accent-text">{t('Hammasini ko‘rish')} · {royxat.length}</Link>}
    </section>
  );
}
