/** Uch narx usuli yonma-yon: har birida subpudrat jami, bizning marjamiz (pul va %) va odam tilida bir jumla. */
import { useMemo } from 'react';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { DataTable, Money, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { ayirma2, kopN, yaxlit2 } from '../../lib/hisob-yadro';
import { ustamaliHisobla, type KatKesim, type UstamaNatija } from '../../lib/ustamali-summa';
import type { Daraxt } from './daraxt';
import { bpTomoni, jamla, kesimi, marjaHisobi, razdellarga, spKoeflari, spTomoni, type Marja, type TanlanganIsh } from './hisob';
import type { Param, Usul } from './api';
import { usulIzohi, usulNomi } from './matn';
import { Chiziq, Pul } from './qismlar';

export type UsulHolati = {
  k: string;
  foizlar: Record<string, string>;
  narxlar: Record<number, string>;
};
export const BOSH_USUL: UsulHolati = { k: '', foizlar: {}, narxlar: {} };

const songa = (s: string | undefined): number | null => {
  if (s == null || s.trim() === '') return null;
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Kiritilgan matndan server parametri. Tayyor emas — null. */
export function paramOl(usul: Usul, h: UsulHolati): Param | null {
  if (usul === 'koef') { const k = songa(h.k); return k != null && k > 0 && k <= 10 ? { k } : null; }
  if (usul === 'birlik') return {};
  const juft = Object.entries(h.foizlar).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, songa(v)] as const);
  if (juft.some(([, v]) => v == null || v > 100)) return null;
  return { foizlar: Object.fromEntries(juft) as Record<string, number> };
}
export const narxOl = (h: UsulHolati, id: number): number | null => songa(h.narxlar[id]);

const FOIZ_KODLARI = () => [
  { kod: 'ПРОЧИЕ_ПОДРЯДЧИК', nom: t('Pudratchining boshqa xarajatlari, %') },
  { kod: 'ТРАНСПОРТ_МАТЕРИАЛ', nom: t('Material transporti, %') },
  { kod: 'СКЛАДСКИЕ_МАТЕРИАЛ', nom: t('Ombor xarajati, %') },
  { kod: 'СТРАХОВАНИЕ', nom: t('Sug‘urta, %') },
  { kod: 'РИСК', nom: t('Risk, %') },
];

export type Natija = { usul: Usul; marja: Marja; tayyor: boolean; narxsiz: number };

export function solishtir(d: Daraxt, ishlar: TanlanganIsh[], h: UsulHolati, qqs: number, bpHisobla: (k: KatKesim) => UstamaNatija | null): Natija[] {
  const bp = ishlar.map((i) => bpTomoni(d, i));
  const bpJ = jamla(bp, bpHisobla(kesimi(bp)));
  return (['koef', 'birlik', 'foiz'] as Usul[]).map((usul) => {
    const param = paramOl(usul, h);
    const qatorli = ishlar.map((i) => ({ ...i, narx: narxOl(h, i.q.id) }));
    const narxsiz = usul === 'birlik' ? qatorli.filter((i) => i.narx == null).length : 0;
    const sp = param == null ? [] : qatorli.map((i) => spTomoni(d, i, usul, param));
    const kesim = kesimi(sp);
    const u = param == null ? null : ustamaliHisobla(kesim, spKoeflari(usul, param, qqs));
    const spJ = param == null ? { direkt: null, ustamali: null, qqsBilan: null } : jamla(sp, u);
    return { usul, marja: marjaHisobi(bpJ, spJ), tayyor: param != null && spJ.direkt != null && narxsiz === 0, narxsiz };
  });
}

export function UsulTaqqos({ d, ishlar, holat, setHolat, usul, setUsul, qqs, bpHisobla }: {
  d: Daraxt; ishlar: TanlanganIsh[]; holat: UsulHolati; setHolat: (h: UsulHolati) => void;
  usul: Usul; setUsul: (u: Usul) => void; qqs: number; bpHisobla: (k: KatKesim) => UstamaNatija | null;
}) {
  const natijalar = useMemo(() => solishtir(d, ishlar, holat, qqs, bpHisobla), [d, ishlar, holat, qqs, bpHisobla]);
  const tanlangan = natijalar.find((n) => n.usul === usul) as Natija;

  return (
    <div className="flex flex-col gap-3">
      <div className="sp-usul" role="radiogroup" aria-label={t('Narx usuli')}>
        {natijalar.map((n) => {
          const m = n.marja;
          return (
            <section key={n.usul} data-tanlangan={n.usul === usul} data-testid={`usul-${n.usul}`} onFocusCapture={() => setUsul(n.usul)}>
              <label className="flex cursor-pointer items-center gap-2 text-[15px] font-semibold">
                <input type="radio" name="sp-usul" checked={n.usul === usul} onChange={() => setUsul(n.usul)} />{usulNomi(n.usul)}
              </label>
              <p className="m-0 text-[12.5px] text-text-dim">{usulIzohi(n.usul)}</p>

              {n.usul === 'koef' && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-[13px]">{t('Koeffitsient')}
                    <input className="w-[90px] px-2 py-1 text-right text-[14px]" inputMode="decimal" aria-label={t('Koeffitsient')} placeholder="0,85" value={holat.k}
                      onChange={(e) => setHolat({ ...holat, k: e.target.value })} />
                  </label>
                  {['0.8', '0.85', '0.9'].map((k) => (
                    <button key={k} type="button" className="fz-btn fz-btn--sm" onClick={() => { setHolat({ ...holat, k }); setUsul('koef'); }}>{k.replace('.', ',')}</button>
                  ))}
                </div>
              )}
              {n.usul === 'foiz' && (
                <div className="flex flex-col gap-1">
                  {FOIZ_KODLARI().map((f, i) => {
                    const kiritish = (
                      <label key={f.kod} className="flex items-center justify-between gap-2 text-[12.5px]">{f.nom}
                        <input className="w-[72px] px-2 py-1 text-right" inputMode="decimal" aria-label={f.nom} placeholder="0" value={holat.foizlar[f.kod] ?? ''}
                          onChange={(e) => setHolat({ ...holat, foizlar: { ...holat.foizlar, [f.kod]: e.target.value } })} />
                      </label>
                    );
                    return i === 0 ? kiritish : null;
                  })}
                  <details className="text-[12.5px]">
                    <summary className="cursor-pointer text-text-mute">{t('Boshqa foizlar')}</summary>
                    <div className="mt-1 flex flex-col gap-1">
                      {FOIZ_KODLARI().slice(1).map((f) => (
                        <label key={f.kod} className="flex items-center justify-between gap-2">{f.nom}
                          <input className="w-[72px] px-2 py-1 text-right" inputMode="decimal" aria-label={f.nom} placeholder="0" value={holat.foizlar[f.kod] ?? ''}
                            onChange={(e) => setHolat({ ...holat, foizlar: { ...holat.foizlar, [f.kod]: e.target.value } })} />
                        </label>
                      ))}
                    </div>
                  </details>
                </div>
              )}
              {n.usul === 'birlik' && (
                <p className="m-0 text-[12.5px]">{n.narxsiz ? t('Narx kiritilmagan ishlar: {n}. Pastdagi jadvalga yozing.', { n: n.narxsiz }) : t('Hamma ishga narx kiritilgan.')}</p>
              )}

              <div className="mt-auto flex flex-col gap-1 border-t border-border pt-2">
                <div className="flex items-start justify-between gap-2"><span className="text-[12px] text-text-mute">{t('Subpudratchi oladi')}</span><Pul j={n.tayyor ? m.sp : { direkt: null, ustamali: null, qqsBilan: null }} katta /></div>
                <div className="flex items-start justify-between gap-2"><span className="text-[12px] text-text-mute">{t('Sizga qoladi (marja)')}</span>
                  <span className="text-right" data-testid={`marja-${n.usul}`}>
                    <Money value={n.tayyor ? m.marja ?? m.marjaDirekt : null} className={`font-semibold ${(m.marja ?? m.marjaDirekt ?? 0) < 0 ? 'text-danger' : ''}`} />
                    {n.tayyor && m.foiz != null && <span className="ml-1 text-[12px] text-text-mute">{m.foiz.toFixed(1)}%</span>}
                    {n.tayyor && m.marja == null && m.marjaDirekt != null && <span className="block text-[11px] text-text-mute">{t('ustamasiz')}</span>}
                  </span>
                </div>
                <Chiziq ulush={!n.tayyor ? 0 : m.bp.ustamali && m.sp.ustamali != null ? m.sp.ustamali / m.bp.ustamali : m.bp.direkt && m.sp.direkt != null ? m.sp.direkt / m.bp.direkt : 0}
                  matn={t('Ko‘k qism — subpudratchiga, qolgani — sizning marjangiz')} />
              </div>
            </section>
          );
        })}
      </div>

      {usul === 'birlik' && <NarxJadvali d={d} ishlar={ishlar} holat={holat} setHolat={setHolat} />}

      <p className="fz-note m-0" data-testid="usul-xulosa">
        {tanlangan.tayyor && tanlangan.marja.marja != null
          ? t('«{usul}» bo‘yicha subpudratchiga {sp} so‘m berasiz, o‘zingizda {m} so‘m qoladi (ustamali, QQS siz).', {
            usul: usulNomi(usul), sp: (tanlangan.marja.sp.ustamali ?? 0).toLocaleString('ru-RU'), m: tanlangan.marja.marja.toLocaleString('ru-RU'),
          })
          : tanlangan.tayyor && tanlangan.marja.marjaDirekt != null
            ? t('Smeta ustamasi yuklanmagan: marja faqat to‘g‘ri xarajat bo‘yicha ko‘rsatildi.')
            : t('Usul qiymatini kiriting — natija shu yerda chiqadi.')}
        {(() => {
          /* Variantlar taqqosi bir jumlada: tayyor variantlardan eng ko'p qoladiganini aytadi. */
          const tayyorlar = natijalar.filter((n) => n.tayyor && n.marja.marja != null);
          const eng = tayyorlar.reduce<Natija | null>((a, n) => (a == null || (n.marja.marja as number) > (a.marja.marja as number) ? n : a), null);
          if (!eng || tayyorlar.length < 2 || !tanlangan.tayyor || tanlangan.marja.marja == null) return null;
          const farq = ayirma2(eng.marja.marja, tanlangan.marja.marja);
          return <span className="block">{farq != null && farq > 0 ? t('«{usul}» variantida sizda {f} so‘m ko‘proq qoladi.', { usul: usulNomi(eng.usul), f: farq.toLocaleString('ru-RU') }) : t('Kiritilgan variantlar ichida shu eng foydalisi.')}</span>;
        })()}
        {tanlangan.tayyor && (tanlangan.marja.marja ?? tanlangan.marja.marjaDirekt ?? 0) < 0 && <span className="block text-danger" role="alert">{t('Diqqat: subpudratchiga smetadagidan qimmat beryapsiz.')}</span>}
      </p>
      <p className="m-0 text-[11.5px] text-text-mute">{t('Bu saqlashdan oldingi hisob. Aniq raqamni server taklif yuborilganda tekshiradi.')}</p>

      <RazdelJadvali d={d} ishlar={ishlar} holat={holat} usul={usul} qqs={qqs} bpHisobla={bpHisobla} />
    </div>
  );
}

function NarxJadvali({ d, ishlar, holat, setHolat }: { d: Daraxt; ishlar: TanlanganIsh[]; holat: UsulHolati; setHolat: (h: UsulHolati) => void }) {
  const smetaNarxi = (i: TanlanganIsh): number | null => {
    const s = bpTomoni(d, i).summa;
    return s == null || !i.hajm ? null : kopN(s, 1 / i.hajm, 2);
  };
  const toldir = (k: number) => setHolat({
    ...holat,
    narxlar: Object.fromEntries(ishlar.map((i) => { const n = smetaNarxi(i); return [i.q.id, n == null ? '' : String(yaxlit2(kopN(n, k, 6)))]; })),
  });
  const ustunlar: Column<TanlanganIsh>[] = [
    { key: 'nom', header: t('Ish'), primary: true, truncate: 360, value: (i) => i.q.nom },
    { key: 'hajm', header: t('Hajm'), type: 'number', value: (i) => i.hajm },
    { key: 'birlik', header: t('Birlik'), value: (i) => i.q.birlik },
    { key: 'smeta', header: t('Smeta birlik puli'), headerTitle: t('To‘g‘ri xarajat, ustamasiz, QQS siz'), type: 'money', value: smetaNarxi },
    {
      key: 'narx', header: t('Sizning narxingiz'), render: (i) => {
        const smeta = smetaNarxi(i);
        const narx = narxOl(holat, i.q.id);
        return (
          <span className="flex flex-col items-start gap-1">
            <MoneyInput className="w-[140px] px-2 py-1 text-right text-[13px]" aria-label={t('Narx: {nom}', { nom: i.q.nom ?? '' })}
              value={holat.narxlar[i.q.id] ?? ''} onValueChange={(v) => setHolat({ ...holat, narxlar: { ...holat.narxlar, [i.q.id]: v } })} />
            {smeta != null && narx != null && narx > smeta && <span className="text-[12px] text-warn">{t('smetadan qimmat')}</span>}
          </span>
        );
      },
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-text-mute">{t('Smeta bo‘yicha to‘ldirib, keyin tuzating:')}</span>
        {[1, 0.9, 0.85].map((k) => <button key={k} type="button" className="fz-btn fz-btn--sm" onClick={() => toldir(k)}>× {String(k).replace('.', ',')}</button>)}
      </div>
      <DataTable label={t('Birlik narxlar')} columns={ustunlar} rows={ishlar} rowKey={(i) => i.q.id} maxHeight="40vh" />
    </div>
  );
}

type RazdelQator = { bolim: string | null; bp: number | null; sp: number | null; marja: number | null };
function RazdelJadvali({ d, ishlar, holat, usul, qqs, bpHisobla }: { d: Daraxt; ishlar: TanlanganIsh[]; holat: UsulHolati; usul: Usul; qqs: number; bpHisobla: (k: KatKesim) => UstamaNatija | null }) {
  const param = paramOl(usul, holat);
  const rows: RazdelQator[] = useMemo(() => razdellarga(ishlar.map((i) => ({ ...i, bolim: bpTomoni(d, i).bolim }))).map((g) => {
    const s = solishtir(d, g.qismlar, holat, qqs, bpHisobla).find((n) => n.usul === usul) as Natija;
    return { bolim: g.bolim, bp: s.marja.bp.ustamali ?? s.marja.bp.direkt, sp: s.tayyor ? s.marja.sp.ustamali : null, marja: s.tayyor ? ayirma2(s.marja.bp.ustamali, s.marja.sp.ustamali) : null };
  }), [d, ishlar, holat, usul, qqs, bpHisobla]);
  if (!param) return null;
  const ustunlar: Column<RazdelQator>[] = [
    { key: 'bolim', header: t('Razdel'), primary: true, truncate: 360, value: (r) => r.bolim ?? t('Razdelsiz') },
    { key: 'bp', header: t('Smeta bo‘yicha'), type: 'money', value: (r) => r.bp },
    { key: 'sp', header: t('Subpudratchiga'), type: 'money', value: (r) => r.sp },
    { key: 'marja', header: t('Marja'), type: 'money', value: (r) => r.marja },
  ];
  return (
    <details className="text-[13px]">
      <summary className="cursor-pointer font-semibold">{t('Razdellar bo‘yicha (ustamali, QQS siz)')}</summary>
      <div className="mt-2"><DataTable label={t('Razdellar bo‘yicha marja')} columns={ustunlar} rows={rows} rowKey={(r) => r.bolim ?? '—'} maxHeight="40vh" /></div>
    </details>
  );
}
