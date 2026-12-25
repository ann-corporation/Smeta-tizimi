/**
 * Rahbar savollari: har kartada savol, xulosa va bitta rasm; bosilsa to'liq ko'rinish ochiladi (docs/VIZUAL.md).
 * Xulosa va raqam to'liq ko'rinishdagi bilan bir xil hisobdan (o'sha hook, o'sha funksiya). Karta ekranga yaqinlashganda o'qiladi.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { usePulQotgan, usePulZarar } from '../../api/t2-pul-va-zarar';
import { useArzonYopilgan, useKechikish, useMaterialFarq, useOyKerak } from '../../api/t2-nazorat-2';
import { qotganHisobla } from '../../lib/pul-va-zarar/qotgan';
import { zararHisobla } from '../../lib/pul-va-zarar/zarar';
import { kechikishHisobla } from '../../lib/nazorat-2/kechikish';
import { materialHisobla } from '../../lib/nazorat-2/material';
import { oyHisobla } from '../../lib/nazorat-2/oy';
import { kechikishModeli, materialModeli, oyModeli, qotganModeli, zararModeli } from '../../lib/vizual/modellar';
import { qisqa, qisqaSom } from '../../lib/vizual/matn';
import type { UstunModel } from '../../lib/vizual/turlar';
import { holatMatni } from '../pul-va-zarar/Holat';
import { OlinganAvans } from '../pul-va-zarar/Kopik';
import { Izohlar, KechikishOqi, KechikishYoli, Natija, QoplamaChizma, shkala, UlushTasma, Ustun } from './Chizma';
import { useKorindi } from './hooklar';
import { Nega } from './Nega';
import { negaKechikish, negaMaterial, negaOy, negaQotgan, negaZarar, type NegaModel } from '../../lib/vizual/nega';

export type KartaId = 'qotgan' | 'zarar' | 'kechikish' | 'oy' | 'material';
const ENG_KOP = 4;

/** Karta butun yuzasi bilan to'liq ko'rinishga olib boradi; suhbat ichida — havolasiz (o'z tugmasi bor). */
const KartaYoli = createContext<string | null>(null);

function Ichi({ bosh, xato, nega, children }: { bosh: string | undefined; xato: unknown; nega: NegaModel | null; children: ReactNode }) {
  const havola = useContext(KartaYoli);
  if (bosh != null) {
    const ichi = <><p className="text-[16px] font-semibold leading-snug">{bosh}</p><div className="mt-1 flex flex-col gap-2">{children}</div></>;
    return <>{havola ? <Link to={havola} className="flex flex-1 flex-col rounded-md hover:bg-surface-2">{ichi}</Link> : ichi}{nega && <Nega m={nega} />}</>;
  }
  if (xato) return <p className="text-[13px] text-text-dim">{holatMatni(xato) ?? t('Hisobni yuklab bo‘lmadi.')}</p>;
  return <><p className="text-[13px] text-text-mute">{t('Hisoblanmoqda…')}</p><span className="block h-9 animate-pulse rounded bg-surface-2" aria-hidden="true" /></>;
}

/** Nom, qiymat, ustun — bir necha qator. `ishora` — foyda/zarar rangi va ishorasi bilan. */
function Qatorlar({ m, ishora }: { m: UstunModel; ishora?: boolean }) {
  const sh = shkala(m.qatorlar.map((x) => x.qiymat)), xs = m.qatorlar.slice(0, ENG_KOP);
  return (<>
    {xs.map((x) => (
      <div key={x.id} className="text-[12.5px]">
        <div className="flex justify-between gap-3"><span className="min-w-0 truncate">{x.nom}</span>{ishora ? <Natija v={x.qiymat} className="shrink-0" /> : <b className="shrink-0 tabular-nums">{x.qiymat == null ? t('noma’lum') : qisqa(x.qiymat)}</b>}</div>
        <Ustun gacha={x.qiymat} rang={x.rang} sh={sh} balandlik={10} />
      </div>
    ))}
    {m.qatorlar.length > xs.length && <p className="text-[12px] text-text-mute">{t('Yana {n} ta', { n: m.qatorlar.length - xs.length })}</p>}
  </>);
}

function Qotgan({ kid }: { kid: number }) {
  const q = usePulQotgan(kid);
  const n = useMemo(() => (q.data ? qotganHisobla(q.data, bugunToshkent(), qisqaSom) : null), [q.data]);
  const m = n && qotganModeli(n);
  return <Ichi bosh={n?.bosh} xato={q.error} nega={n && negaQotgan(n)}>{m && <><UlushTasma m={m} /><Izohlar qismlar={m.qismlar} nomalumBor={m.nomalumBor} />{(n?.joylar[1]?.soni ?? 0) > 0 && <p className="text-[12px] text-warn" data-testid="f3-kopr">{t('«F-3 bo‘yicha to‘lanmagan» faqat F-3 berilgan ishlarni sanaydi: F-3 berilmagan aktlar bor, shuning uchun bu qarz yo‘q degani emas. F-2 bo‘yicha qarz — rahbar panelidagi «Debitor» kartasida.')}</p>}<OlinganAvans kid={kid} /></>}</Ichi>;
}

function Zarar({ kid }: { kid: number }) {
  const q = usePulZarar(kid);
  const n = useMemo(() => (q.data ? zararHisobla(q.data, qisqaSom) : null), [q.data]);
  return <Ichi bosh={n?.bosh} xato={q.error} nega={n && negaZarar(n)}>{n && <Qatorlar m={zararModeli(n)} ishora />}</Ichi>;
}

function Kechikish({ kid }: { kid: number }) {
  const q = useKechikish(kid);
  const n = useMemo(() => (q.data ? kechikishHisobla(q.data) : null), [q.data]);
  const m = n && kechikishModeli(n, ENG_KOP);
  return (
    <Ichi bosh={n?.bosh} xato={q.error} nega={n && negaKechikish(n)}>
      {m && m.qatorlar.length > 0 && <>
        {m.qatorlar.map((x) => <div key={x.id} className="text-[12.5px]"><div className="flex justify-between gap-3"><span className="min-w-0 truncate">{x.nom}</span><b className={`shrink-0 ${x.engKun > 0 ? 'text-danger' : 'font-normal text-text-mute'}`}>{x.engKun > 0 ? t('{n} kun', { n: x.engKun }) : t('sanasi yo‘q')}</b></div><KechikishYoli q={x} shkala={m.shkala} /></div>)}
        <KechikishOqi kun={m.shkala} />
      </>}
    </Ichi>
  );
}

function Oy({ kid }: { kid: number }) {
  const { g, u, o } = useOyKerak(kid, bugunToshkent()); const qotgan = usePulQotgan(kid);
  const n = useMemo(() => (o.data && u && !qotgan.isPending ? oyHisobla(o.data, u, qotgan.data ?? null, qisqaSom) : null), [o.data, u, qotgan.isPending, qotgan.data]);
  return <Ichi bosh={n?.bosh} xato={g.error ?? o.error} nega={n && negaOy(n)}>{n && <QoplamaChizma m={oyModeli(n)} balandlik={20} />}</Ichi>;
}

function Material({ kid }: { kid: number }) {
  const q = useMaterialFarq(kid); const arzon = useArzonYopilgan(q.data ? kid : null);
  // Arzon yopilgan qatorlar o'qilguncha kutiladi: xulosa keyin o'zgarib ketmasin.
  const n = useMemo(() => (q.data && arzon.tur !== 'kutilmoqda' ? materialHisobla(q.data, arzon, qisqaSom) : null), [q.data, arzon]);
  const m = n && materialModeli(n, arzon);
  return <Ichi bosh={n?.bosh} xato={q.error} nega={n && negaMaterial(n)}>{m && <Qatorlar m={{ ...m, qatorlar: m.qatorlar.filter((x) => x.qiymat !== 0) }} />}</Ichi>;
}

const KARTALAR: Record<KartaId, { savol: () => string; Tana: (p: { kid: number }) => ReactNode }> = {
  qotgan: { savol: () => t('Pul qayerda qotgan'), Tana: Qotgan },
  zarar: { savol: () => t('Qaysi obyekt zararda'), Tana: Zarar },
  kechikish: { savol: () => t('Kim kechiktiryapti'), Tana: Kechikish },
  oy: { savol: () => t('Bu oy nima kerak'), Tana: Oy },
  material: { savol: () => t('Material: smeta va haqiqat'), Tana: Material },
};

function Karta({ id, kid, yol }: { id: KartaId; kid: number; yol: string }) {
  const [ref, korindi] = useKorindi<HTMLLIElement>(); const { savol, Tana } = KARTALAR[id];
  return (
    <li ref={ref} className="min-w-0" data-testid={`rahbar-karta-${id}`}>
      <div className="fz-panel flex h-full min-h-[140px] flex-col gap-1.5">
        <h2 className="text-[13px] font-medium text-text-mute"><Link to={yol} className="flex items-center justify-between gap-2 hover:underline">{savol()}<ChevronRight size={18} className="shrink-0" aria-hidden="true" /></Link></h2>
        {korindi && <KartaYoli.Provider value={yol}><Tana kid={kid} /></KartaYoli.Provider>}
      </div>
    </li>
  );
}

/** Bitta savolning rasmi — sahifadan tashqarida (suhbat ichidagi javob): o'sha hisob, ko'ruvchining o'z huquqi bilan. */
export function KartaTanasi({ id, kid }: { id: KartaId; kid: number }) {
  const { Tana } = KARTALAR[id];
  return <div className="flex flex-col gap-1.5" data-testid={`karta-tanasi-${id}`}><Tana kid={kid} /></div>;
}

export function RahbarKartalari({ kid, kartalar, yol }: { kid: number; kartalar: readonly KartaId[]; yol: (id: KartaId) => string }) {
  return <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 xl:grid-cols-3" data-testid="rahbar-kartalari">{kartalar.map((id) => <Karta key={`${kid}:${id}`} id={id} kid={kid} yol={yol(id)} />)}</ul>;
}
