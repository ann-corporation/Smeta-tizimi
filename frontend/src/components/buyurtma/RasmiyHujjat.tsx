/**
 * «Счёт на оплату» va «Товарная накладная» — ikki alohida shakl. Rasmiy hujjat: matni RUSCHA (tarjima qilinmaydi), «ОБРАЗЕЦ (намуна)».
 * Yetkazuvchi rekviziti — kompaniya profilidan, xaridor rekviziti va to'lov sharti — buyurtmadan. Yo'q qiymat bo'sh chiziq bo'lib qoladi.
 * Miqdor va summa hisobi oldingi hujjat bilan bir xil (buyurtma miqdori, hisob-yadro).
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { kompaniyaProfilOl, type KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import { rekvizitOl, type Rekvizit } from '../../api/t2-yetkazuvchi';
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import { qatorSumma, yigindi2Qatiy } from '../../lib/hisob-yadro';
import { pulJuft } from '../../lib/tender/pul';
import { FmtN } from '../../lib/format';
import { QuraiBelgisi } from '../brend/QuraiBelgisi';
import { t } from '../../i18n/til';
import { RH } from '../../lib/yetkazuvchi/rasmiy-hujjat-export';

export type HujjatTuri = 'hisob' | 'yukxati';
const sanaKo = (s: string) => s.split('-').reverse().join('.');
const BOSH = '________________';
const q = (v: string | null | undefined) => v?.trim() || BOSH;

export function RasmiyHujjat({ tur, kompaniyaId, kompaniyaNom, xaridorNom, tafsilot, sana, yop }: {
  tur: HujjatTuri; kompaniyaId: number; kompaniyaNom: string; xaridorNom: string; tafsilot: BuyurtmaTafsilot; sana: string; yop: () => void;
}) {
  const [profil, setProfil] = useState<KompaniyaProfil | null>(null);
  const [xaridor, setXaridor] = useState<{ x: Rekvizit | null; shart: string | null; sabab: string | null }>({ x: null, shart: null, sabab: null });
  const b = tafsilot.buyurtma;
  useEffect(() => {
    let bekor = false;
    void kompaniyaProfilOl(kompaniyaId).then((p) => { if (!bekor) setProfil(p ?? null); }).catch(() => {});
    void rekvizitOl(kompaniyaId, b.id).then((r) => { if (!bekor) setXaridor(r.ok ? { x: r.xaridor, shart: r.tolov_sharti, sabab: null } : { x: null, shart: null, sabab: r.error }); });
    return () => { bekor = true; };
  }, [kompaniyaId, b.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') yop(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [yop]);

  const hisob = tur === 'hisob';
  const nomi = hisob ? RH.hisob : RH.yukxati;
  const summalar = tafsilot.qatorlar.map((x) => qatorSumma(x.miqdor, x.narx));
  const jami = pulJuft(yigindi2Qatiy(summalar), b.qqs_foiz);
  const farqBor = tafsilot.qatorlar.some((x) => x.qabul_miqdor != null && (x.qabul_miqdor !== x.miqdor || x.qabul_holat === 'shikast'));
  const pul = (v: number | null) => (v == null ? RH.neUkazano : <FmtN val={v} />);

  const manzil = typeof b.shart?.manzil === 'string' ? b.shart.manzil : null;
  const beruvchi = <>{q(profil?.toliq_nom || profil?.nom || kompaniyaNom)}, {RH.inn} {q(profil?.inn)}, {q(profil?.manzil)}, {RH.tel} {q(profil?.telefon)}</>;
  const oluvchi = <>{q(xaridor.x?.toliq_nom || xaridor.x?.nom || xaridorNom)}, {RH.inn} {q(xaridor.x?.inn)}, {q(xaridor.x?.manzil)}</>;

  return createPortal(
    <div className="savdo-hujjat" role="dialog" aria-modal="true" aria-label={nomi} data-testid="rasmiy-hujjat">
      <style>{`.savdo-hujjat{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px;--text:#000;--text-dim:#444;--border:#bbb}
        .savdo-hujjat table{width:100%;border-collapse:collapse;font-size:13px}.savdo-hujjat th,.savdo-hujjat td{border:1px solid #bbb;padding:4px 6px;text-align:left}.savdo-hujjat .son{text-align:right}
        @media print{body *{visibility:hidden}.savdo-hujjat,.savdo-hujjat *{visibility:visible}.savdo-hujjat{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.savdo-hujjat .savdo-amal{display:none!important}@page{size:A4 portrait;margin:14mm}}`}</style>
      <div className="mx-auto max-w-[720px] space-y-3 text-[13px]">
        <div className="savdo-amal space-y-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="fz-btn" autoFocus onClick={yop}><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
            <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
          </div>
          {farqBor && <p className="m-0 font-semibold" role="alert">{t('Diqqat: xaridor qabul qilgan miqdor buyurtmadagidan farq qiladi. Hujjatda buyurtma miqdori turibdi.')}</p>}
          {!profil?.inn || !profil?.hisob_raqam ? <p className="m-0">{t('Rekvizit to‘liq emas: STIR va hisob raqamingizni kompaniya profilida to‘ldiring.')}</p> : null}
          {xaridor.sabab && <p className="m-0">{t('Xaridor rekviziti o‘qilmadi')}: {t(xaridor.sabab)}</p>}
        </div>
        <p className="m-0 text-right text-[11px]">{RH.namuna}</p>
        <h2 className="m-0 text-[17px] font-semibold">{nomi} № {b.id} {RH.ot} {sanaKo(sana)}</h2>
        {hisob ? (
          <>
            <table data-testid="bank-rekvizit"><tbody>
              <tr><th>{RH.bank}</th><td>{q(profil?.bank)}</td><th>{RH.mfo}</th><td>{q(profil?.mfo)}</td></tr>
              <tr><th>{RH.raschet}</th><td colSpan={3}>{q(profil?.hisob_raqam)}</td></tr>
            </tbody></table>
            <p className="m-0"><b>{RH.postavshik}</b> {beruvchi}<br /><b>{RH.pokupatel}</b> {oluvchi}<br /><b>{RH.osnovanie}</b> {RH.zakaz} {b.id}</p>
          </>
        ) : (
          <p className="m-0"><b>{RH.otpravitel}</b> {beruvchi}<br /><b>{RH.poluchatel}</b> {oluvchi}<br /><b>{RH.osnovanie}</b> {RH.zakaz} {b.id}<br />
            <b>{RH.adres}</b> {q(manzil)}<br /><b>{RH.transport}</b> {BOSH}<br /><b>{RH.voditel}</b> {BOSH}</p>
        )}
        <div className="overflow-x-auto">
          <table>
            <thead><tr>{RH.ustun.map((s, i) => <th key={s} className={i > 2 ? 'son' : undefined}>{s}</th>)}</tr></thead>
            <tbody>{tafsilot.qatorlar.map((x, i) => (
              <tr key={x.id}><td>{i + 1}</td><td>{x.nom}</td><td>{x.birlik}</td><td className="son"><FmtN val={x.miqdor} /></td><td className="son">{pul(x.narx)}</td><td className="son">{pul(summalar[i])}</td></tr>))}</tbody>
          </table>
        </div>
        <p className="m-0 text-right" data-testid="hujjat-jami">
          {RH.itogoBez} <b>{pul(jami.qqsSiz)}</b> {RH.sum}<br />
          {RH.nds}{jami.foiz == null ? '' : ` ${jami.foiz}%`}: <b>{pul(jami.qqs)}</b><br />
          {RH.vsegoS} <b>{pul(jami.qqsBilan)}</b> {RH.sum}<br />
          {RH.dostavka} <b>{pul(b.yetkazish_narx)}</b>
        </p>
        {hisob && <p className="m-0"><b>{RH.uslovia}</b> {q(xaridor.shart)}</p>}
        <div className="grid grid-cols-2 gap-6 pt-8 text-[12px]">
          {(hisob ? RH.imzoHisob : RH.imzoYuk).map((s) => <div key={s} className="border-t border-black pt-1">{s}</div>)}
        </div>
        <QuraiBelgisi manba="hujjat" />
      </div>
    </div>, document.body);
}
