/** «Акт сверки» — chop etiladigan namuna. Rasmiy matn ruscha (rasmiy-hujjat-export). Raqamlar ekrandagi solishtirmadan o'zgarishsiz; noma'lum — «не указано». */
import { bugunToshkent } from '../../lib/aosr-sana';
import { FmtN } from '../../lib/format';
import { sanaKo } from '../../lib/yetkazuvchi/jonatma';
import type { Solishtirma } from '../../lib/yetkazuvchi/solishtirma';
import { RH, rhValyuta } from '../../lib/yetkazuvchi/rasmiy-hujjat-export';
import { HujjatOynasi } from '../../components/buyurtma/HujjatOynasi';
import { beruvchiMatni, oluvchiMatni, RekvizitEslatma, useRekvizitlar } from '../../components/buyurtma/rekvizitlar';
import { t } from '../../i18n/til';

export function SolishtirmaAkti({ kompaniyaId, kompaniyaNom, s, yop }: { kompaniyaId: number; kompaniyaNom: string; s: Solishtirma; yop: () => void }) {
  const r = useRekvizitlar(kompaniyaId, s.qatorlar[s.qatorlar.length - 1].buyurtmaId);
  const v = rhValyuta(s.valyuta);
  const pul = (x: number | null) => (x == null ? RH.neUkazano : <><FmtN val={x} /> {v}</>);
  return (
    <HujjatOynasi sarlavha={RH.sverka} testId="solishtirma-akti" yop={yop} tayyor={r.tayyor} eslatma={<>
      {s.sabab && <p className="m-0" role="alert">{t('Qoldiq chiqarilmadi')}: {t(s.sabab)}</p>}
      <p className="m-0">{t('Yetkazib berish haqi alohida ustunda: jami va qoldiqqa qo‘shilmagan.')}</p>
      <RekvizitEslatma r={r} />
    </>}>
      <p className="m-0 text-right text-[11px]">{RH.namuna}</p>
      <h2 className="m-0 text-[17px] font-semibold">{RH.sverka} {RH.sverkaNa} {sanaKo(bugunToshkent())}</h2>
      <p className="m-0"><b>{RH.sverkaMejdu}</b> {beruvchiMatni(r, kompaniyaNom)}<br /><b>{RH.sverkaI}</b> {oluvchiMatni(r, s.nom)}</p>
      <div className="overflow-x-auto">
        <table>
          <thead><tr>{RH.sverkaUstun.map((x, i) => <th key={x} className={i > 2 ? 'son' : undefined}>{x}</th>)}</tr></thead>
          <tbody>{s.qatorlar.map((q, i) => (
            <tr key={q.buyurtmaId}><td>{i + 1}</td><td>{sanaKo(bugunToshkent(new Date(q.sana)))}</td><td>{RH.zakaz} {q.buyurtmaId}</td><td className="son">{pul(q.summa)}</td><td className="son">{q.yetkazish == null ? '—' : pul(q.yetkazish)}</td></tr>))}</tbody>
        </table>
      </div>
      <p className="m-0 text-right" data-testid="sverka-jami">
        {RH.itogoPrinyato} <b>{pul(s.jami)}</b><br />{RH.oplacheno} <b>{pul(s.tolangan)}</b><br />{RH.saldo} <b>{pul(s.qoldiq)}</b>
      </p>
      <div className="grid grid-cols-2 gap-6 pt-8 text-[12px]">{RH.imzoSverka.map((x) => <div key={x} className="border-t border-black pt-1">{x}</div>)}</div>
    </HujjatOynasi>
  );
}
