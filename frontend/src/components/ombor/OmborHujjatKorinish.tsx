import { t, raqamFormatla } from '../../i18n/til';
import { imzoTomonlari, IMZO_CHIZIQ, type ImzoNomlar } from '../../lib/hujjat-yozuvchi';
import { HUJJAT_SARLAVHA } from '../../lib/ombor-hujjat/eksport';
import { SHAKL } from '../../lib/ombor-hujjat/shakl-matn';
import { sanaRu, type OmborHujjatModeli } from '../../lib/ombor-hujjat/model';

const pul = (x: number | null) => (x == null ? '' : raqamFormatla(x, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const hajm = (x: number | null) => (x == null ? '' : raqamFormatla(x, { maximumFractionDigits: 6 }));
const CHIZIQ = '________________';

/**
 * Hujjatning ekrandagi ko'rinishi — XLSX bilan BIR XIL modeldan (OmborHujjatModeli). Raqam/sana yozuvdan; bo'sh qiymat — chiziq, 0 emas.
 * Rasmiy shakl rus tilida (hujjatning o'zi), atrofdagi yozuvlar — interfeys tilida.
 */
export function OmborHujjatKorinish({ model, imzo }: { model: OmborHujjatModeli; imzo?: ImzoNomlar }) {
  const h = HUJJAT_SARLAVHA[model.tur];
  const sana = sanaRu(model.sana);
  const tomonlar = imzoTomonlari(model.imzoRollari, imzo);
  const jamiBor = model.pulli && model.qatorlar.length > 0;
  return (
    <article className="rounded-lg border border-border bg-bg p-3 text-[13px] leading-snug sm:p-4" data-testid="ombor-hujjat-korinish" aria-label={h.qisqa}>
      <header className="text-center">
        <h3 className="m-0 text-[14px] font-bold uppercase tracking-wide sm:text-[15px]">{h.sarlavha}</h3>
        <p className="m-0 mt-1 tabular-nums text-text-dim" data-testid="hujjat-raqam-sana">№ {model.raqam} · {sana ? `${SHAKL.sanaOldi} ${sana}` : SHAKL.sanaBosh}</p>
      </header>

      <dl className="m-0 mt-3 grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
        {model.titul.map(([yorliq, qiymat]) => (
          <div key={yorliq} className="contents">
            <dt className="font-semibold text-text-dim">{yorliq}</dt>
            <dd className="m-0 min-w-0 break-words">{qiymat || <span className="text-text-mute" aria-label={t('Bo‘sh')}>{CHIZIQ}</span>}</dd>
          </div>
        ))}
        <div className="contents">
          <dt className="font-semibold text-text-dim">{SHAKL.tuzilganSana}</dt>
          <dd className="m-0">{sana || <span className="text-text-mute" aria-label={t('Bo‘sh')}>{CHIZIQ}</span>}</dd>
        </div>
      </dl>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[330px] border-collapse text-[12px]" data-testid="hujjat-jadval">
          {model.pulli && <caption className="pb-1 text-left text-[11px] text-text-mute">{SHAKL.pulIzoh}</caption>}
          <thead>
            <tr className="bg-surface text-left">
              <th className="border border-border px-2 py-1 text-center">№</th>
              <th className="border border-border px-2 py-1">{SHAKL.nomi}</th>
              <th className="border border-border px-2 py-1 text-center">{SHAKL.birlik}</th>
              <th className="border border-border px-2 py-1 text-right">{SHAKL.miqdor}</th>
              {model.pulli
                ? <><th className="border border-border px-2 py-1 text-right">{SHAKL.narx}</th><th className="border border-border px-2 py-1 text-right">{SHAKL.summa}</th></>
                : <th className="border border-border px-2 py-1">{SHAKL.izoh}</th>}
            </tr>
          </thead>
          <tbody>
            {model.qatorlar.map((q) => (
              <tr key={q.tartib}>
                <td className="border border-border px-2 py-1 text-center tabular-nums">{q.tartib}</td>
                <td className="border border-border px-2 py-1 break-words">{q.nom || <span className="text-text-mute">{CHIZIQ}</span>}</td>
                <td className="border border-border px-2 py-1 text-center">{q.birlik}</td>
                <td className="border border-border px-2 py-1 text-right tabular-nums">{hajm(q.miqdor)}</td>
                {model.pulli
                  ? <><td className="border border-border px-2 py-1 text-right tabular-nums">{pul(q.narx)}</td><td className="border border-border px-2 py-1 text-right tabular-nums" data-testid="hujjat-qator-summa">{pul(q.summa)}</td></>
                  : <td className="border border-border px-2 py-1 break-words">{q.izoh}</td>}
              </tr>
            ))}
          </tbody>
          {jamiBor && (
            <tfoot>
              <tr className="font-semibold">
                <td className="border border-border px-2 py-1" colSpan={5}>{SHAKL.itogo}</td>
                <td className="border border-border px-2 py-1 text-right tabular-nums" data-testid="hujjat-jami">{pul(model.summaJami)}</td>
              </tr>
              {model.qqs != null && model.jamiQqsBilan != null && model.summaJami != null && <>
                <tr><td className="border border-border px-2 py-1" colSpan={5}>{SHAKL.qqs} {model.qqsFoiz}%</td><td className="border border-border px-2 py-1 text-right tabular-nums">{pul(model.qqs)}</td></tr>
                <tr className="font-semibold"><td className="border border-border px-2 py-1" colSpan={5}>{SHAKL.vsego}</td><td className="border border-border px-2 py-1 text-right tabular-nums" data-testid="hujjat-jami-qqs">{pul(model.jamiQqsBilan)}</td></tr>
              </>}
            </tfoot>
          )}
        </table>
      </div>

      {model.izohlar.map((x) => <p key={x} className="m-0 mt-2 text-[12px] italic text-text-dim">{x}</p>)}

      {model.tuldirilmagan.length > 0 && (
        <section className="fz-note fz-note--warn mt-3" role="status" data-testid="hujjat-tuldirilmagan">
          <b>{t('To‘ldirilmagan ({n})', { n: model.tuldirilmagan.length })}</b>
          <ul className="m-0 mt-1 list-disc pl-5">
            {model.tuldirilmagan.map((x) => <li key={x.maydon}>{x.maydon} — <span className="text-text-dim">{x.qayerda}</span></li>)}
          </ul>
        </section>
      )}

      <footer className="mt-4 space-y-3">
        {tomonlar.map((x) => (
          <div key={x.rol} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-end">
            <div className="min-w-0 break-words"><b>{x.rol}:</b> {x.nom?.trim() || <span className="text-text-mute">{IMZO_CHIZIQ.slice(0, 24)}</span>}</div>
            <div className="border-b border-border text-center text-[11px] text-text-mute sm:pt-4">{SHAKL.imzo}</div>
          </div>
        ))}
      </footer>
    </article>
  );
}
