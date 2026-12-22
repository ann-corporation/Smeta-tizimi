import { AlertTriangle } from 'lucide-react';
import { kitobSverkasi, type FarqQatori, type JamiFarq, type JamiHolat, type JamiTuri, type KitobSverka } from '../../lib/smeta-anatomiya/kitob-sverka';
import type { SvodVaraq, VaraqAnatomiyasi } from '../../lib/smeta-anatomiya/turlar';
import { t } from '../../i18n/til';

/**
 * Smeta yuklanganda fayl o'zi e'lon qilgan jamilar (lokal smeta, RES, svod) ↔ tizim parsed qatorlardan hisoblagan
 * jamilar (WP-21, N-18/N-19/N-20). Tiyingacha farq + uni tushuntiradigan qatorlar. Faqat ko'rsatish: import to'xtamaydi,
 * hech narsa o'zgarmaydi. Hisob — `lib/smeta-anatomiya/kitob-sverka.ts` (pul arifmetikasi hisob-yadro orqali).
 */
const TUR_NOMI: Record<JamiTuri, string> = {
  lokal: 'Lokal smeta', res: 'RES', svod: 'Svod', svod_lokal: 'Svod ↔ lokal', lrv_res: 'LRV ↔ RES',
};
const HOLAT_NOMI: Record<JamiHolat, string> = { mos: 'mos', yaxlitlash: 'tiyin yaxlitlash', farq: 'farq bor', noaniq: 'solishtirib bo‘lmadi' };
const HOLAT_MUHR: Record<JamiHolat, string> = { mos: 'fz-stamp--ok', yaxlitlash: 'fz-stamp--info', farq: 'fz-stamp--danger', noaniq: 'fz-stamp--warn' };

/** Faqat ko'rsatish: so'm, doim 2 xona (tiyin). */
export const pulMatn = (x: number | null): string => (x == null ? '—' : x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const farqMatn = (x: number | null): string => (x == null ? '—' : `${x > 0 ? '+' : ''}${pulMatn(x)}`);

function Tushuntirish({ qatorlar }: { qatorlar: readonly FarqQatori[] }) {
  if (!qatorlar.length) return null;
  return (
    <ul className="list-disc pl-5 text-text-dim">
      {qatorlar.slice(0, 20).map((q, i) => (
        <li key={i}>
          {q.nom.slice(0, 80)}{q.summa != null ? ` — ${pulMatn(q.summa)}` : ''}: {q.sabab}
          {q.manzil ? <span className="text-text-mute"> ({q.manzil.varaq}, {q.manzil.qator}-qator)</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Yuklash ekrani bir marta hisoblaydi (hujjat eksporti ham shuni oladi); hisob xatosi importni to'xtatmaydi. */
export function kitobSverkasiXavfsiz(varaqlar: readonly VaraqAnatomiyasi[] | null, svod: readonly SvodVaraq[] | null): KitobSverka | null {
  if (!varaqlar?.length) return null;
  try { return kitobSverkasi(varaqlar, svod ?? []); } catch { return null; }
}

export function KitobSverkaPanel({ natija }: { natija: KitobSverka | null }) {
  if (!natija || (!natija.jamilar.length && !natija.pozitsiyalar.length)) return null;
  const farqlar = natija.pozitsiyalar.filter((p) => p.sabab !== 'yaxlitlash');

  return (
    <div className="fz-panel" data-testid="kitob-sverka" style={{ borderColor: natija.muammo ? 'color-mix(in srgb, var(--warn) 45%, transparent)' : 'color-mix(in srgb, var(--ok) 45%, transparent)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-text" style={{ fontFamily: 'var(--font-display)' }}>
          {t('Fayl jamilari ↔ tizim hisobi')}
        </p>
        {natija.muammo === 0
          ? <span className="fz-stamp fz-stamp--ok">{t('hammasi mos')}</span>
          : <span className="fz-stamp fz-stamp--warn">{natija.muammo} {t('ta farq')}</span>}
      </div>
      <p className="text-[11.5px] text-text-mute">{t('Import to‘xtatilmaydi. Farq = tizim hisobi − fayldagi jami, so‘mda, tiyingacha.')}</p>

      {natija.jamilar.length > 0 && (
        <div className="fz-table-wrap md:max-h-72">
          <table className="fz-table fz-table--karta" style={{ fontSize: 12.5 }}>
            <thead>
              <tr>
                <th>{t('Tur')}</th><th>{t('Varaq')}</th>
                <th className="fz-c-num">{t('Faylda')}</th><th className="fz-c-num">{t('Tizimda')}</th><th className="fz-c-num">{t('Farq')}</th>
                <th>{t('Holat')}</th>
              </tr>
            </thead>
            <tbody>
              {natija.jamilar.map((j: JamiFarq, i) => (
                <tr key={i} style={{ verticalAlign: 'top' }}>
                  <td data-label={t('Tur')}>{t(TUR_NOMI[j.tur])}</td>
                  <td data-label={t('Varaq')}><div className="min-w-0">
                    {j.yorliq}
                    <span className="block text-[11px] text-text-mute">{j.varaq}{j.manzil ? `, ${j.manzil.qator}-qator` : ''}</span>
                    {(j.izoh || j.tushuntirish.length > 0) && (
                      <details className="text-[11.5px]">
                        <summary className="cursor-pointer text-warn">{t('Sababi / tushuntirish')}</summary>
                        {j.izoh && <p className="text-text-dim">{j.izoh}</p>}
                        <Tushuntirish qatorlar={j.tushuntirish} />
                      </details>
                    )}
                  </div></td>
                  <td data-label={t('Faylda')} className="fz-c-num">{pulMatn(j.hujjat)}</td>
                  <td data-label={t('Tizimda')} className="fz-c-num">{pulMatn(j.tizim)}</td>
                  <td data-label={t('Farq')} className="fz-c-num" style={j.holat === 'farq' ? { color: 'var(--danger)' } : undefined}>{farqMatn(j.farq)}</td>
                  <td data-label={t('Holat')}><span className={`fz-stamp ${HOLAT_MUHR[j.holat]}`}>{t(HOLAT_NOMI[j.holat])}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {farqlar.length > 0 && (
        <details className="text-[11.5px]" data-testid="kitob-sverka-pozitsiya" open>
          <summary className="cursor-pointer text-warn">
            <AlertTriangle aria-hidden="true" className="inline h-3.5 w-3.5" /> {t('Jami resurslariga teng emas: {n} ta pozitsiya ({m} tadan)', { n: farqlar.length, m: natija.tekshirilgan })}
          </summary>
          <ul className="pl-0 text-text-dim">
            {farqlar.slice(0, 50).map((p, i) => (
              <li key={i} className="mb-2 list-none">
                <b>{p.tartib}</b> {p.nom.slice(0, 80)} — {t('pozitsiya jami')} {pulMatn(p.ishSumma)}, {t('resurslar jami')} {pulMatn(p.resursJami)}, {t('farq')} {farqMatn(p.farq)}
                <span className="block text-text-mute">{p.izoh} ({p.varaq}, {p.manzil.qator}-qator)</span>
                <Tushuntirish qatorlar={p.tushuntirish} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
