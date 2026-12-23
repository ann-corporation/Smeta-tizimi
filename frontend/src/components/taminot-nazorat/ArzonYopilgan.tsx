import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { f2Izi, natijaOl, yopilganQatorlar } from '../../api/t2-taminot-nazorat';
import { t } from '../../i18n/til';
import type { Kuzatuv } from '../../lib/taminot-nazorat/kuzatuv';
import { realNarxTopuvchi, yopishTahlili, type RealNarx, type YopishSatr } from '../../lib/taminot-nazorat/solishtirma';
import { Skelet } from '../../umumiy/ui/Sahifa';
import { foiz, pul, sana, son } from './matn';

/** Real narx qayerdan olingani — bitta qatorda. */
export function asosMatni(r: RealNarx): string {
  return [r.manba === 'kirim' ? t('Kirim') : t('Faktura'), sana(r.sana), r.taminotchi, pul(r.narx), r.hujjat, r.nds === 'nomalum' ? t('QQS holati noma’lum') : null, r.ishonch === 'taxminiy' ? t('taxminiy') : null].filter(Boolean).join(' · ');
}

/** Tasdiqlangan F-2 larda smeta narxi haqiqiy kirim narxidan past yopilgan materiallar. Faqat ko'rsatadi, aktga tegmaydi. */
export function ArzonYopilgan({ kid, obyekt, kuzatuvlar, kalitOl, obyektNomi }: { kid: number; obyekt: number | null; kuzatuvlar: readonly Kuzatuv[]; kalitOl: (nomi: string, birlik: string | null) => string | null; obyektNomi: (id: number | null) => string }) {
  const [tur, setTur] = useState<'arzon' | 'qimmat'>('arzon'); const [soni, setSoni] = useState(40);
  const bor = kuzatuvlar.length > 0;
  const iz = useQuery({ queryKey: ['taminot-nazorat', 'f2-iz', kid], enabled: bor, staleTime: 60_000, queryFn: () => natijaOl(f2Izi(kid)) });
  const q = useQuery({ queryKey: ['taminot-nazorat', 'f2', kid, iz.data], enabled: !!iz.data, staleTime: Infinity, queryFn: () => natijaOl(yopilganQatorlar(kid)) });
  const r = useMemo(() => (q.data ? yopishTahlili(q.data.filter((x) => obyekt == null || x.obyektId === obyekt), realNarxTopuvchi(kuzatuvlar), kalitOl) : null), [q.data, obyekt, kuzatuvlar, kalitOl]);
  const xato = iz.error ?? q.error;
  if (!bor) return <p className="m-0 text-[14px]">{t('Haqiqiy narx hali yo‘q, shuning uchun yopilgan aktlarni tekshirib bo‘lmaydi. Avval «Narxsiz kirimlar» da narx kiriting.')}</p>;
  if (xato) return <p role="alert" className="m-0 text-[14px] text-danger">{t(xato instanceof Error ? xato.message : 'Ma’lumotni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>;
  if (!r) return <Skelet qatorlar={5} />;
  const xs: YopishSatr[] = r[tur];
  return <div className="flex flex-col gap-3">
    <div className="text-[14px]">
      <p className="m-0 text-[15px] font-medium" data-testid="yopish-zarar">{r.zarar == null ? t('Yopilgan aktlardagi materiallarga mos haqiqiy narx topilmadi.')
        : r.zarar > 0 ? t('Arzon yopilgan materiallardan {s} so‘m zarar.', { s: pul(r.zarar) }) : t('Haqiqiy narxdan arzon yopilgan material topilmadi.')}
        {r.foyda ? ` ${t('Qimmatroq yopilganlaridan {s} so‘m foyda.', { s: pul(r.foyda) })}` : ''}</p>
      <p className="m-0 mt-1 max-w-[75ch] text-[13px] text-text-dim">{t('Tekshirildi: {a} ta qator, haqiqiy narxi noma’lum: {b} ta. Akt oyigacha bo‘lgan oxirgi 12 oydagi eng so‘nggi kirim narxi olinadi. QQS siz, ustamasiz. Kirim narxiga yetkazib berish ham qo‘shilgan bo‘lishi mumkin.', { a: r.tekshirildi, b: r.nomalum })}</p></div>
    <div className="flex flex-wrap gap-1" role="group" aria-label={t('Tur')}>{(['arzon', 'qimmat'] as const).map((k) => <button key={k} type="button" aria-pressed={tur === k} className={`fz-btn min-h-[44px] ${tur === k ? 'fz-btn--primary' : ''}`} onClick={() => { setTur(k); setSoni(40); }}>{k === 'arzon' ? t('Arzon yopilgan') : t('Qimmat yopilgan')} {r[k].length}</button>)}</div>
    <ul className="m-0 list-none p-0">{xs.slice(0, soni).map((x) => <li key={x.kalit} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-border py-3 text-[14px]">
      <span className="min-w-0 break-words font-medium">{x.nomi}, {x.birligi}</span><span className={`text-right font-medium tabular-nums ${x.zarar > 0 ? 'text-danger' : 'text-ok'}`}>{x.zarar > 0 ? '−' : '+'}{pul(Math.abs(x.zarar))}</span>
      <span className="col-span-2 mt-1 text-[13px]">{t('Aktda {a}, haqiqiy narx {b} ({f}), hajm {h}.', { a: pul(x.narx), b: pul(x.real.narx), f: foiz(x.foiz, true), h: son(x.hajm) })}</span>
      <span className="col-span-2 mt-1 break-words text-[12px] text-text-dim">{obyektNomi(x.obyektId)} · {t('F-2 №')} {x.akt} · {asosMatni(x.real)}</span></li>)}</ul>
    {xs.length > soni && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={() => setSoni(soni + 60)}>{t('Yana ko‘rsatish')} ({xs.length - soni})</button>}
  </div>;
}
