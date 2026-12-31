/**
 * «Счёт на оплату» va «Товарная накладная» — ikki alohida shakl. Rasmiy hujjat: matni RUSCHA (tarjima qilinmaydi), «ОБРАЗЕЦ (намуна)».
 * Yetkazuvchi rekviziti — kompaniya profilidan, xaridor rekviziti, to'lov sharti va valyuta — buyurtmadan. Yo'q qiymat bo'sh chiziq bo'lib qoladi.
 * Hisob: qabul qilingan miqdordan, qabulgacha «Предварительный счёт» buyurtma miqdorida (lib/yetkazuvchi/hisob-qatorlari). Nakladnaya: jo'natishda yozilgan raqam, sana, miqdor, transport, haydovchi.
 */
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import { kelishuvJuft, kelishuvQatorSumma, qqsliKelishuv } from '../../lib/tender/pul';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { izohTozasi, jonatmaOqi, sanaKo } from '../../lib/yetkazuvchi/jonatma';
import { hisobQatorlari, type HisobQatorlari } from '../../lib/yetkazuvchi/hisob-qatorlari';
import { RH, rhValyuta } from '../../lib/yetkazuvchi/rasmiy-hujjat-export';
import { HujjatOynasi } from './HujjatOynasi';
import { beruvchiMatni, chiziq, oluvchiMatni, RekvizitEslatma, useRekvizitlar } from './rekvizitlar';

export type HujjatTuri = 'hisob' | 'yukxati';

/** Hisob miqdori haqida ekrandagi izoh; `ogoh` — e'tibor talab qiladi. */
const HISOB_ESLATMA: Readonly<Record<NonNullable<HisobQatorlari['eslatma']>, { matn: string; ogoh: boolean }>> = {
  qabul_kutilmoqda: { matn: 'Bu dastlabki hisob: buyurtma miqdori turibdi. Xaridor qabul qilgach yakuniysi qabul qilingan miqdordan chiqadi.', ogoh: false },
  nizo: { matn: 'Xaridor bilan nizo hal bo‘lmagan: bu dastlabki hisob, unda buyurtma miqdori turibdi.', ogoh: true },
  miqdor_yozilmagan: { matn: 'Xaridor qabul qilgan miqdorni yozmagan: bu dastlabki hisob, unda buyurtma miqdori turibdi. Miqdorni yozishini so‘rang.', ogoh: true },
  farq: { matn: 'Hisob qabul qilingan miqdordan chiqdi, u buyurtmadagidan farq qiladi. Shikastlangan va qabul qilinmagan mol kirmaydi.', ogoh: true },
  qabul_nol: { matn: 'Xaridor bu buyurtmadan hech narsa qabul qilmagan: hisob chiqarilmaydi.', ogoh: true },
};

export function RasmiyHujjat({ tur, kompaniyaId, kompaniyaNom, xaridorNom, tafsilot, sana, yop }: {
  tur: HujjatTuri; kompaniyaId: number; kompaniyaNom: string; xaridorNom: string; tafsilot: BuyurtmaTafsilot; sana: string; yop: () => void;
}) {
  const b = tafsilot.buyurtma;
  const r = useRekvizitlar(kompaniyaId, b.id);
  const hisob = tur === 'hisob';
  const h = hisob ? hisobQatorlari(b.holat, tafsilot.qatorlar) : null;
  const nomi = !h ? RH.yukxati : h.yakuniy ? RH.hisob : RH.hisobDastlabki;
  const jonatma = hisob ? null : jonatmaOqi(b.izoh, tafsilot.qatorlar);
  const qatorlar = h?.qatorlar ?? tafsilot.qatorlar.map((x, i) => ({ ...x, hisobMiqdor: jonatma?.miqdorlar[i] ?? x.miqdor }));
  /* Narx QQS bilan kelishilgan bo'lsa ustunlar ham, jami ham o'sha narxdan: qarz va to'lov bilan bitta summa. */
  const kelishuv = qatorlar.map((x) => ({ miqdor: x.hisobMiqdor, narx: x.narx, narxQqsBilan: x.narx_qqs_bilan }));
  const qqsli = qqsliKelishuv(kelishuv);
  const summalar = kelishuv.map((x) => kelishuvQatorSumma(x, qqsli));
  const jami = kelishuvJuft(kelishuv, b.qqs_foiz);
  const farqBor = !hisob && qatorlar.some((x) => x.qabul_miqdor != null && (x.qabul_miqdor !== x.hisobMiqdor || x.qabul_holat === 'shikast'));
  const eslatma = h?.eslatma ? HISOB_ESLATMA[h.eslatma] : null;
  const miqdorYozilmagan = !hisob && (!jonatma || jonatma.miqdorlar.some((x) => x == null));
  const pul = (v: number | null) => (v == null ? RH.neUkazano : <FmtN val={v} />);
  const valyuta = rhValyuta(r.xaridor?.valyuta);
  const manzil = typeof b.shart?.manzil === 'string' ? b.shart.manzil : null;
  const izoh = hisob ? null : izohTozasi(b.izoh);
  const beruvchi = beruvchiMatni(r, kompaniyaNom), oluvchi = oluvchiMatni(r, xaridorNom);

  return (
    <HujjatOynasi sarlavha={nomi} testId="rasmiy-hujjat" yop={yop} tayyor={r.tayyor} chopMumkin={h?.eslatma !== 'qabul_nol'} eslatma={<>
      {eslatma && <p className={eslatma.ogoh ? 'm-0 font-semibold' : 'm-0'} role={eslatma.ogoh ? 'alert' : undefined} data-testid="hisob-eslatma">{t(eslatma.matn)}</p>}
      {farqBor && <p className="m-0 font-semibold" role="alert">{t('Diqqat: xaridor qabul qilgan miqdor bu hujjatdagidan farq qiladi. Hujjatda jo‘natilgan miqdor turibdi.')}</p>}
      {miqdorYozilmagan && <p className="m-0">{t('Jo‘natilgan miqdor yozilmagan — hujjatda buyurtma miqdori turibdi. «Yuk xati bilan jo‘natdim» orqali yozing yoki qo‘lda tuzating.')}</p>}
      <RekvizitEslatma r={r} />
    </>}>
      <p className="m-0 text-right text-[11px]">{RH.namuna}</p>
      <h2 className="m-0 text-[17px] font-semibold">{nomi} № {jonatma?.raqam ?? b.id} {RH.ot} {sanaKo(jonatma?.sana ?? sana)}</h2>
      {hisob ? (
        <>
          <table data-testid="bank-rekvizit"><tbody>
            <tr><th>{RH.bank}</th><td>{chiziq(r.profil?.bank)}</td><th>{RH.mfo}</th><td>{chiziq(r.profil?.mfo)}</td></tr>
            <tr><th>{RH.raschet}</th><td colSpan={3}>{chiziq(r.profil?.hisob_raqam)}</td></tr>
          </tbody></table>
          <p className="m-0"><b>{RH.postavshik}</b> {beruvchi}<br /><b>{RH.pokupatel}</b> {oluvchi}<br /><b>{RH.osnovanie}</b> {RH.zakaz} {b.id}</p>
        </>
      ) : (
        <p className="m-0"><b>{RH.otpravitel}</b> {beruvchi}<br /><b>{RH.poluchatel}</b> {oluvchi}<br /><b>{RH.osnovanie}</b> {RH.zakaz} {b.id}<br />
          <b>{RH.adres}</b> {chiziq(manzil)}<br /><b>{RH.transport}</b> {chiziq(jonatma?.transport)}<br /><b>{RH.voditel}</b> {chiziq(jonatma?.haydovchi)}</p>
      )}
      <div className="overflow-x-auto">
        <table>
          <thead><tr>{(qqsli ? RH.ustunQqsli : RH.ustun).map((s, i) => <th key={s} className={i > 2 ? 'son' : undefined}>{s}</th>)}</tr></thead>
          <tbody>{qatorlar.map((x, i) => (
            <tr key={x.id}><td>{i + 1}</td><td>{x.nom}</td><td>{x.birlik}</td><td className="son"><FmtN val={x.hisobMiqdor} /></td><td className="son">{pul(qqsli ? x.narx_qqs_bilan ?? null : x.narx)}</td><td className="son">{pul(summalar[i])}</td></tr>))}</tbody>
        </table>
      </div>
      <p className="m-0 text-right" data-testid="hujjat-jami">
        {RH.itogoBez} <b>{pul(jami.qqsSiz)}</b> {valyuta}<br />
        {RH.nds}{jami.foiz == null ? '' : ` ${jami.foiz}%`}: <b>{pul(jami.qqs)}</b><br />
        {RH.vsegoS} <b>{pul(jami.qqsBilan)}</b> {valyuta}<br />
        {RH.dostavka} <b>{pul(b.yetkazish_narx)}</b>
      </p>
      {hisob && <p className="m-0"><b>{RH.uslovia}</b> {chiziq(r.xaridor?.shart)}</p>}
      {izoh && <p className="m-0 whitespace-pre-wrap"><b>{RH.primechanie}</b> {izoh}</p>}
      <div className="grid grid-cols-2 gap-6 pt-8 text-[12px]">
        {(hisob ? RH.imzoHisob : RH.imzoYuk).map((s) => <div key={s} className="border-t border-black pt-1">{s}</div>)}
      </div>
    </HujjatOynasi>
  );
}
