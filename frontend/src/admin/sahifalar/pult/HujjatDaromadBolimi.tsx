/**
 * Hujjat daromadi (egasi 05.12: asosiy daromad — hujjat yasash; narx hujjatdagi ish hajmi/summasiga bog'liq).
 * Tur, kompaniya va oy kesimida: nechta hujjat, qancha token yechilgan (qaytarishlar ayirilgan), qaysi tur ko'p.
 * Manba: /api/boshqaruv?bolim=hujjat_daromad. U o'qilmasa — umumiy.token_amal (vaqt bo'yicha bo'linmagan jami) zaxira sifatida.
 */
import { t } from '../../../i18n/til';
import type { BUmumiy } from '../../../api/t2-boshqaruv';
import { AMAL_NOMI, type hujjatDaromad } from './pult-hisob';

type HD = ReturnType<typeof hujjatDaromad>;
const son = (x: number | null | undefined) => (x == null ? '—' : Number(x).toLocaleString('ru-RU', { maximumFractionDigits: 2 }));
const tur = (a: string | null) => t(AMAL_NOMI[a ?? ''] ?? a ?? 'Turi ko‘rsatilmagan');

function Ulush({ f }: { f: number }) {
  return <span className="inline-block h-1.5 w-16 overflow-hidden rounded bg-border/40 align-middle"><span className="block h-full bg-accent" style={{ width: `${f}%` }} /></span>;
}

export function HujjatDaromadBolimi({ h, xato, umumiy, somM }: { h: HD; xato: string | null; umumiy: BUmumiy | null; somM: (x: number | null | undefined) => string | null }) {
  if (!h) {
    return (
      <div className="karta space-y-2 p-3 text-[12px]" data-testid="pult-hujjat-zaxira">
        <p className="text-text-dim"><span className="text-text-mute">{t('noma’lum')}</span> — {t('oy va kompaniya kesimidagi hujjat daromadi hali o‘qilmadi ({x}).', { x: xato ?? '—' })}</p>
        {umumiy && umumiy.token_amal.length > 0 && (
          <>
            <p className="text-text-mute">{t('Mavjud: butun davr bo‘yicha (oylarga bo‘linmagan):')}</p>
            <ul className="space-y-0.5">
              {umumiy.token_amal.map((a) => <li key={a.amal} className="flex justify-between gap-2"><span className="text-text">{tur(a.amal)}</span><span className="tabular-nums text-text-dim">{t('{n} ta · {tk} token', { n: son(a.soni), tk: son(a.token) })}</span></li>)}
            </ul>
          </>
        )}
      </div>
    );
  }
  const maks = Math.max(1, ...h.oylar.map((o) => o.token));
  return (
    <div className="space-y-3" data-testid="pult-hujjat">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="fz-panel"><div className="fz-panel__h">{t('Yasalgan hujjatlar (shu oy)')}</div><div className="text-2xl font-semibold tabular-nums text-text">{son(h.jami.soni)}</div></div>
        <div className="fz-panel"><div className="fz-panel__h">{t('Yechilgan token (shu oy)')}</div><div className="text-2xl font-semibold tabular-nums text-text">{son(h.jami.token)}</div></div>
        <div className="fz-panel"><div className="fz-panel__h">{t('Hujjat daromadi (so‘mda)')}</div><div className="text-2xl font-semibold tabular-nums text-text">{somM(h.jami.som) ?? <span className="text-text-mute">{t('noma’lum')}</span>}</div></div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Hujjat turlari bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Tur')}</th><th className="p-2 text-right">{t('Soni')}</th><th className="p-2 text-right">{t('Token')}</th><th className="p-2 text-right">{t('Ulush')}</th></tr></thead>
            <tbody>{h.turlar.length === 0
              ? <tr><td colSpan={4} className="p-2 text-text-mute">{t('Shu oy hujjat yasalmagan.')}</td></tr>
              : h.turlar.map((x) => (
                <tr key={x.amal ?? '-'} className="border-t border-border/60">
                  <td className="p-2 text-text">{tur(x.amal)}</td>
                  <td className="p-2 text-right tabular-nums">{son(x.soni)}</td>
                  <td className="p-2 text-right tabular-nums">{son(x.token)}</td>
                  <td className="p-2 text-right tabular-nums text-text-dim"><Ulush f={x.ulush} /> {x.ulush}%</td>
                </tr>
              ))}</tbody>
          </table>
        </div>
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Hujjat daromadi kompaniyalar bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kompaniya')}</th><th className="p-2 text-right">{t('Soni')}</th><th className="p-2 text-right">{t('Token')}</th><th className="p-2 text-right">{t('So‘m')}</th></tr></thead>
            <tbody>{h.kompaniyalar.map((x) => (
              <tr key={x.kompaniya_id} className="border-t border-border/60">
                <td className="p-2 text-text">{x.kompaniya}</td>
                <td className="p-2 text-right tabular-nums">{son(x.soni)}</td>
                <td className="p-2 text-right tabular-nums">{son(x.token)}</td>
                <td className="p-2 text-right tabular-nums text-text-dim">{somM(x.som) ?? t('noma’lum')}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      {h.oylar.length > 0 && (
        <div className="karta p-3" aria-label={t('Hujjat daromadi oylar bo‘yicha')}>
          <div className="mb-1 text-[12px] font-semibold text-text">{t('Oylar bo‘yicha (token)')}</div>
          <ul className="space-y-0.5 text-[12px]">
            {h.oylar.map((o) => (
              <li key={o.oy} className="flex items-center gap-2">
                <span className="w-16 text-text-dim">{o.oy}</span>
                <span className="h-2 flex-1 overflow-hidden rounded bg-border/30"><span className="block h-full bg-accent/70" style={{ width: `${(o.token / maks) * 100}%` }} /></span>
                <span className="w-40 text-right tabular-nums text-text">{t('{n} ta · {tk} token', { n: son(o.soni), tk: son(o.token) })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
