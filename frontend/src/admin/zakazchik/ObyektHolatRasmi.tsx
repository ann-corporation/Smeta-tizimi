/**
 * ObyektHolatRasmi.tsx — buyurtmachi rahbari obyektni ochganda birinchi ko'radigan chiziq: oxirgi fotolar, bajarilish foizi, muddat.
 * Hammasi `zakazchikObyektlarOl` / `bugunOl` javobidan (qo'shimcha so'rov yo'q). undefined — eski baza: shu qism chizilmaydi;
 * null — pudratchi ochmagan; soni 0 / tugash null — hali yo'q. Uchalasi alohida aytiladi, noma'lum foiz hech qachon 0 emas.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import type { ObyektFotoXulosa, ObyektMuddat } from '../../api/t2-tomon';
import { qolganKun } from '../../api/t2-shartnoma-muddat';
import { fotoUrl } from '../../lib/foto-dalil';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { routePermission } from '../../lib/company-authorization/route-permission';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { foizMatni } from './obyekt-portali-yordam';

const RANG = { kechikkan: 'text-danger font-semibold', bugun: 'text-warn font-semibold', bor: 'text-text-dim' } as const;

/** Rasm ochilmasa (o'chirilgan, ruxsat olingan) singan belgi o'rniga — hech narsa. */
function Rasm({ id, sinf, nom }: { id: number; sinf: string; nom: string }) {
  const [xato, setXato] = useState(false);
  if (xato) return null;
  return <img src={fotoUrl(id)} alt={nom} loading="lazy" decoding="async" onError={() => setXato(true)} className={`${sinf} rounded border border-border object-cover`} />;
}

/** Portfel qatoridagi bitta kichik rasm: foto yo'q yoki ochilmagan bo'lsa — hech narsa. */
export function ObyektKichikFoto({ foto }: { foto: ObyektFotoXulosa | null | undefined }) {
  const id = foto?.hujjatlar?.[0];
  return id == null ? null : <Rasm key={id} id={id} sinf="h-12 w-12 shrink-0" nom={t('Obyekt fotosi')} />;
}

/** Muddat satri: sana va server bergan qolgan kun. Shartnoma ochilmagan yoki eski baza — hech narsa. */
export function MuddatSatri({ muddat }: { muddat: ObyektMuddat | null | undefined }) {
  if (!muddat) return null;
  if (!muddat.tugash) return <span className="block text-[11px] text-text-mute">{t('Tugash sanasi kiritilmagan')}</span>;
  const q = qolganKun(muddat.qolgan_kun);
  return <span className={`block text-[11px] ${q ? RANG[q.holat] : 'text-text-dim'}`} data-testid="muddat-satri">{t('Muddat')}: {sanaKorinish(muddat.tugash)}{q ? ` · ${q.matn}` : ''}</span>;
}

function Fotolar({ foto, obyektId, qobiq }: { foto: ObyektFotoXulosa | null; obyektId: number; qobiq: boolean }) {
  const { joriy } = useKompaniya();
  if (!foto) return <p className="text-[13px] text-text-dim">{t('Pudratchi obyekt fotolarini sizga ochmagan.')}</p>;
  if (foto.soni === 0) return <p className="text-[13px] text-text-dim">{t('Pudratchi hali foto yuklamagan.')}</p>;
  // Foto lentasi shu a'zoga ochiq bo'lsa — o'sha sahifa (ulashilgan obyekt, faqat ko'rish); aks holda rasmning o'zi.
  const lenta = !qobiq && !!joriy?.permissions?.includes(routePermission('/admin/foto')) ? `/admin/foto?obyekt=${obyektId}` : null;
  const idlar = (foto.hujjatlar ?? []).slice(0, 4);
  const royxat = idlar.map((id) => ({ url: `${fotoUrl(id)}&korish=1`, nom: '', kalit: `doc:${id}` }));
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">{idlar.map((id, i) => {
        const rasm = <Rasm id={id} sinf="h-20 w-20 sm:h-24 sm:w-24" nom={t('Obyekt fotosi')} />;
        return lenta ? <Link key={id} to={lenta} aria-label={t('Fotoni ochish')}>{rasm}</Link>
          : <KorishHavola key={id} url={royxat[i].url} kalit={royxat[i].kalit} royxat={royxat} target="_blank" rel="noreferrer" aria-label={t('Fotoni ochish')}>{rasm}</KorishHavola>;
      })}</div>
      <p className="text-[11px] text-text-mute">{t('{n} ta foto', { n: foto.soni })}{foto.oxirgi_sana ? ` · ${t('oxirgisi')}: ${sanaKorinish(foto.oxirgi_sana)}` : ''}</p>
    </div>
  );
}

function Muddat({ muddat }: { muddat: ObyektMuddat | null }) {
  if (!muddat) return <p className="text-[13px] text-text-dim">{t('Pudratchi shartnomani sizga ochmagan — muddat noma’lum.')}</p>;
  if (!muddat.tugash) return <p className="text-[13px] text-text-dim">{t('Pudratchi tugash sanasini hali kiritmagan.')}</p>;
  const q = qolganKun(muddat.qolgan_kun);
  return <>
    <p className="text-lg font-bold tabular-nums">{sanaKorinish(muddat.tugash)}</p>
    {q && <p className={`text-[13px] ${RANG[q.holat]}`}>{q.matn}</p>}
  </>;
}

/**
 * `foiz` — sahifa hisoblagan `bajarilishFoizi` (bu yerda qayta hisoblanmaydi); null bo'lsa `foizSababi` aytiladi.
 * `qobiq` — /q ko'rinishi: ichki sahifaga havola berilmaydi, rasmning o'zi ochiladi.
 */
export default function ObyektHolatRasmi({ obyektId, foto, muddat, foiz, foizSababi, qobiq = false }: {
  obyektId: number; foto: ObyektFotoXulosa | null | undefined; muddat: ObyektMuddat | null | undefined; foiz: number | null; foizSababi?: string; qobiq?: boolean;
}) {
  if (foto === undefined && muddat === undefined) return null; // eski baza: foiz yuqoridagi ko'rsatkichlarda bor
  return (
    <section className="fz-card flex flex-wrap items-start gap-x-8 gap-y-4 p-4" aria-label={t('Obyekt holati')} data-testid="obyekt-holat-rasmi">
      {foto !== undefined && <div className="min-w-0"><h2 className="mb-1 text-xs text-text-dim">{t('Fotolar')}</h2><Fotolar foto={foto} obyektId={obyektId} qobiq={qobiq} /></div>}
      <div className="w-44"><h2 className="mb-1 text-xs text-text-dim">{t('Bajarilish')}</h2>
        {foiz == null ? <p className="text-[13px] text-text-dim">{t('Noma’lum')}{foizSababi ? `: ${t(foizSababi)}` : ''}</p> : <>
          <p className="text-lg font-bold tabular-nums">{foizMatni(foiz)}%</p>
          <span className={`fz-meter ${foiz > 100 ? 'fz-meter--over' : ''}`} aria-hidden="true"><span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${Math.min(100, Math.max(0, foiz))}%` }} /></span></span></>}
      </div>
      {muddat !== undefined && <div><h2 className="mb-1 text-xs text-text-dim">{t('Ish muddati')}</h2><Muddat muddat={muddat} /></div>}
    </section>
  );
}
