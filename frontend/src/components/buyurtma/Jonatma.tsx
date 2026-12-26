/**
 * Jonatma.tsx — «Jo'natdim» (miqdor, sana, yuk xati raqami) va ekrandagi hujjat ko'rinishi (yuk xati / hisob).
 * Mavjud zanjir qisman jo'natishni bilmaydi: ma'lumot buyurtma izohiga yoziladi va holat «topshirildi» bo'ladi.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import { bugunToshkent } from '../../lib/aosr-sana';
import { qatorSumma, yigindi2Qatiy } from '../../lib/hisob-yadro';
import { pulJuft } from '../../lib/tender/pul';
import { FmtN } from '../../lib/format';
import { QuraiBelgisi } from '../brend/QuraiBelgisi';
import { t } from '../../i18n/til';

const sanaKo = (s: string) => s.split('-').reverse().join('.');

/** Mavjud izoh saqlanadi, yangi qator qo'shiladi (server chegarasi 2000 belgi). */
export function jonatmaIzohi(eski: string | null | undefined, p: { raqam: string; sana: string; miqdor: string }): string {
  const yangi = `Yuk xati № ${p.raqam.trim()} · ${sanaKo(p.sana)} · ${p.miqdor.trim()}`;
  return [eski?.trim(), yangi].filter(Boolean).join('\n').slice(-2000);
}

export function JonatmaForma({ tafsilot, band, yubor, yop }: {
  tafsilot: BuyurtmaTafsilot; band: boolean; yubor: (izoh: string) => void; yop: () => void;
}) {
  const [raqam, setRaqam] = useState('');
  const [sana, setSana] = useState(bugunToshkent());
  const [miqdor, setMiqdor] = useState(() => tafsilot.qatorlar.map((q) => `${q.nom}: ${q.miqdor} ${q.birlik}`).join('; '));
  const [urinildi, setUrinildi] = useState(false);
  const xato = !raqam.trim() ? t('Yuk xati raqamini yozing') : !sana ? t('Sanani tanlang') : !miqdor.trim() ? t('Jo‘natilgan miqdorni yozing') : '';
  return (
    <div className="tz-forma mt-2 space-y-2 rounded-md border border-border p-2 text-[12.5px]" data-testid="jonatma-forma">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1">{t('Yuk xati №')}<input value={raqam} maxLength={60} onChange={(e) => setRaqam(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('Jo‘natilgan sana')}<input type="date" max={bugunToshkent()} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-1">{t('Jo‘natilgan miqdor')}<textarea className="h-16" value={miqdor} maxLength={900} onChange={(e) => setMiqdor(e.target.value)} /></label>
      <p className="m-0 text-[11.5px] text-text-mute">{t('Buyurtma to‘liq «topshirildi» bo‘ladi; qisman jo‘natish alohida hisoblanmaydi. Farqni xaridor qabulda yozadi.')}</p>
      {urinildi && xato && <p className="m-0 text-danger" role="alert">{xato}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => { setUrinildi(true); if (!xato) yubor(jonatmaIzohi(tafsilot.buyurtma.izoh, { raqam, sana, miqdor })); }}>{t('Jo‘natildi deb belgilash')}</button>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={yop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

export type HujjatQatori = { nom: string; birlik: string; miqdor: number; narx: number | null };

/** Ekrandagi hujjat: tijorat taklifi, hisob yoki yuk xati. Ko'rish va brauzer orqali chop etish bepul. */
export function SavdoHujjati({ sarlavha, raqam, sana, beruvchi, oluvchi, qatorlar, qqsFoiz, yetkazishNarx, valyuta = 'UZS', shartlar, yop }: {
  sarlavha: string; raqam: string; sana: string; beruvchi: string; oluvchi: string; qatorlar: HujjatQatori[]; qqsFoiz: number | null; yetkazishNarx: number | null;
  valyuta?: string; shartlar: Array<[string, string | null | undefined]>; yop: () => void;
}) {
  const summalar = qatorlar.map((q) => qatorSumma(q.miqdor, q.narx));
  const jami = pulJuft(yigindi2Qatiy(summalar), qqsFoiz);
  const pul = (v: number | null) => (v == null ? t('kiritilmagan') : <FmtN val={v} />);
  return createPortal(
    <div className="savdo-hujjat" role="dialog" aria-modal="true" aria-label={sarlavha} data-testid="savdo-hujjat">
      <style>{`.savdo-hujjat{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px;--text:#000;--text-dim:#444;--border:#bbb}
        .savdo-hujjat table{width:100%;border-collapse:collapse;font-size:13px}.savdo-hujjat th,.savdo-hujjat td{border:1px solid #bbb;padding:4px 6px;text-align:left}.savdo-hujjat .son{text-align:right}
        @media print{body *{visibility:hidden}.savdo-hujjat,.savdo-hujjat *{visibility:visible}.savdo-hujjat{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.savdo-hujjat .savdo-amal{display:none!important}@page{size:A4 portrait;margin:14mm}}`}</style>
      <div className="mx-auto max-w-[720px] space-y-3">
        <div className="savdo-amal flex flex-wrap items-center gap-2">
          <button type="button" className="fz-btn" onClick={yop}><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
        </div>
        <h2 className="m-0 text-[17px] font-semibold">{sarlavha} № {raqam}</h2>
        <p className="m-0 text-[13px]">{t('Sana')}: {sanaKo(sana)}<br />{t('Yetkazuvchi')}: <b>{beruvchi}</b><br />{t('Xaridor')}: <b>{oluvchi}</b></p>
        <div className="overflow-x-auto">
          <table>
            <thead><tr><th>№</th><th>{t('Nomi')}</th><th>{t('Birlik')}</th><th className="son">{t('Miqdor')}</th><th className="son">{t('Narx (QQS siz)')}</th><th className="son">{t('Summa (QQS siz)')}</th></tr></thead>
            <tbody>{qatorlar.map((q, i) => (
              <tr key={i}><td>{i + 1}</td><td>{q.nom}</td><td>{q.birlik}</td><td className="son"><FmtN val={q.miqdor} /></td><td className="son">{pul(q.narx)}</td><td className="son">{pul(summalar[i])}</td></tr>))}</tbody>
          </table>
        </div>
        <p className="m-0 text-[13px]" data-testid="hujjat-jami">
          {t('Tovar jami (QQS siz)')}: <b>{pul(jami.qqsSiz)}</b> {valyuta}<br />
          {t('QQS')}{jami.foiz == null ? '' : ` ${jami.foiz}%`}: <b>{pul(jami.qqs)}</b><br />
          {t('Tovar jami (QQS bilan)')}: <b>{pul(jami.qqsBilan)}</b> {valyuta}<br />
          {t('Yetkazib berish (alohida)')}: <b>{pul(yetkazishNarx)}</b>
        </p>
        <div className="text-[13px]">{shartlar.filter(([, v]) => v).map(([n, v]) => <p key={n} className="m-0 whitespace-pre-wrap"><span className="text-text-dim">{n}:</span> {v}</p>)}</div>
        <div className="grid grid-cols-2 gap-6 pt-8 text-[12px]">
          <div className="border-t border-black pt-1">{t('Yetkazuvchi (F.I.Sh., imzo)')}</div>
          <div className="border-t border-black pt-1">{t('Xaridor (F.I.Sh., imzo)')}</div>
        </div>
        <QuraiBelgisi manba="hujjat" />
      </div>
    </div>, document.body);
}
