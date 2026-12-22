import { useState } from 'react';
import { t } from '../../i18n/til';
import type { HarakatResurs, NarxHarakati } from '../../lib/taminot-nazorat/narx-harakati';
import { NarxChizma } from './NarxChizma';
import { chorakNomi, foiz, pul, son } from './matn';

/** Bitta obyekt: smeta narxi, katalog va haqiqiy xarid narxi chorakma-chorak; qolgan hajm uchun farq pulda. */
export function NarxHarakatiKorinish({ h, onNarxKiritish }: { h: NarxHarakati; onNarxKiritish: () => void }) {
  const [ochiq, setOchiq] = useState<string | null>(null); const [soni, setSoni] = useState(40);
  if (!h.resurslar.length) return <p className="m-0 text-[14px]">{t('Bu obyekt smetasida narxi bor material topilmadi.')}</p>;
  const d = h.qoldiqFarq;
  return <div className="flex flex-col gap-4">
    <div>
      <p className="m-0 text-[15px] font-medium">{d == null ? t('Qolgan ish qanchaga qimmatlashgani noma’lum: hali bitta ham haqiqiy narx yo‘q.')
        : d > 0 ? t('Qolgan material smetadagidan {s} so‘mga qimmatga tushadi.', { s: pul(d) }) : d < 0 ? t('Qolgan material smetadagidan {s} so‘mga arzonga tushadi.', { s: pul(-d) }) : t('Qolgan material smeta narxida.')}</p>
      <p className="m-0 mt-1 max-w-[75ch] text-[13px] text-text-dim">{t('Hisob {a} ta material bo‘yicha, {b} tasining haqiqiy narxi noma’lum. QQS siz, ustamasiz.', { a: h.malum, b: h.nomalum })}
        {h.nomalumQoldiqSmeta != null && ` ${t('Tekshirilmagan qoldiq smeta narxida {s} so‘m.', { s: pul(h.nomalumQoldiqSmeta) })}`}
        {' '}{t('Haqiqiy narx kompaniyaning hamma kirimlaridan olinadi, chunki markaziy ombor kirimida obyekt yozilmaydi.')}{h.kesilgan && ` ${t('Ro‘yxatda smetaning eng katta resurslari.')}`}</p>
      {h.resurslar.some((r) => r.haqiqiy == null && r.narxsizKirimlar.length > 0) && <button type="button" className="fz-btn mt-2 min-h-[44px]" onClick={onNarxKiritish}>{t('Narx kiritish')}</button>}
    </div>
    <ul className="m-0 list-none p-0">{h.resurslar.slice(0, soni).map((r) => <Qator key={r.kalit + r.smeta} r={r} ochiq={ochiq === r.kalit} onOch={() => setOchiq(ochiq === r.kalit ? null : r.kalit)} />)}</ul>
    {h.resurslar.length > soni && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={() => setSoni(soni + 60)}>{t('Yana ko‘rsatish')} ({h.resurslar.length - soni})</button>}
  </div>;
}

function Qator({ r, ochiq, onOch }: { r: HarakatResurs; ochiq: boolean; onOch: () => void }) {
  const d = r.qoldiqFarq;
  return <li className="border-b border-border py-2">
    <button type="button" className="grid min-h-[52px] w-full grid-cols-[1fr_auto] items-center gap-3 text-left text-[14px]" aria-expanded={ochiq} onClick={onOch}>
      <span className="min-w-0 break-words">{r.nomi}<span className="block text-[12px] text-text-dim">{t('smeta')} {pul(r.smeta)}{r.katalog != null && r.katalogChorak ? ` · ${t('katalog')} ${pul(r.katalog)} (${chorakNomi(r.katalogChorak)})` : ''}{r.haqiqiy != null && r.haqiqiyChorak ? ` · ${t('haqiqiy')} ${pul(r.haqiqiy)} (${chorakNomi(r.haqiqiyChorak)})` : ''}</span></span>
      <span className="text-right text-[13px]">{d == null ? <span className="text-text-mute">{r.narxsizKirimlar.length ? t('{n} ta kirim narx kutyapti', { n: r.narxsizKirimlar.length }) : t('kirim yo‘q')}</span>
        : <><span className={`font-medium tabular-nums ${d > 0 ? 'text-danger' : d < 0 ? 'text-ok' : ''}`}>{d > 0 ? '+' : ''}{pul(d)}</span><span className="block text-[12px] text-text-dim">{foiz(r.farqFoiz, true)}</span></>}</span></button>
    {ochiq && <div className="mt-2">
      {r.choraklar.length > 0 && <NarxChizma sarlavha={t('Chorakma-chorak narx, QQS siz')} davrlar={r.choraklar.map((c) => c.chorak)} yorliq={(c) => `${c.slice(6)}/${c.slice(2, 4)}`} smeta={r.smeta}
        chiziqlar={[{ nom: t('Haqiqiy xarid'), rang: 'var(--accent)', qiymatlar: r.choraklar.map((c) => c.haqiqiy) }, ...(r.choraklar.some((c) => c.faktura != null) ? [{ nom: t('Faktura'), rang: 'var(--ok)', uzuq: true, qiymatlar: r.choraklar.map((c) => c.faktura) }] : []), ...(r.katalog != null ? [{ nom: t('Katalog'), rang: 'var(--warn)', uzuq: true, qiymatlar: r.choraklar.map((c) => c.katalog) }] : [])]} />}
      <p className="m-0 mt-2 text-[13px] text-text-dim">{t('Qolgan hajm')}: {son(r.qoldiqHajm)} {r.birligi}. {d == null ? t('Farqni hisoblash uchun haqiqiy narx kerak.') : `(${pul(r.haqiqiy)} − ${pul(r.smeta)}) × ${son(r.qoldiqHajm)} = ${pul(d)}`}</p>
    </div>}</li>;
}
