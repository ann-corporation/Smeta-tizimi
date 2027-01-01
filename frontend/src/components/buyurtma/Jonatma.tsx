/**
 * Jonatma.tsx — «Jo'natdim» (yuk xati raqami, sana, har qator miqdori, transport, haydovchi) va ekrandagi tijorat taklifi ko'rinishi.
 * Mavjud zanjir qisman jo'natishni bilmaydi: ma'lumot buyurtma izohiga yoziladi (lib/yetkazuvchi/jonatma), holat «topshirildi» bo'ladi, nakladnaya shundan to'ladi.
 */
import { useState } from 'react';
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';
import { bugunToshkent } from '../../lib/aosr-sana';
import { kelishuvJuft, kelishuvQatorSumma, qqsliKelishuv } from '../../lib/tender/pul';
import { FmtN } from '../../lib/format';
import { jonatmaIzohi, jonatmaSoni, miqdorMatni, sanaKo } from '../../lib/yetkazuvchi/jonatma';
import { t } from '../../i18n/til';
import { HujjatOynasi } from './HujjatOynasi';

export { jonatmaIzohi };

export function JonatmaForma({ tafsilot, band, yubor, yop }: {
  tafsilot: BuyurtmaTafsilot; band: boolean; yubor: (izoh: string) => void; yop: () => void;
}) {
  const [raqam, setRaqam] = useState('');
  const [sana, setSana] = useState(bugunToshkent());
  const [miqdor, setMiqdor] = useState<Record<number, string>>(() => Object.fromEntries(tafsilot.qatorlar.map((q) => [q.id, String(q.miqdor)])));
  const [transport, setTransport] = useState('');
  const [haydovchi, setHaydovchi] = useState('');
  const [urinildi, setUrinildi] = useState(false);
  const sonlar = tafsilot.qatorlar.map((q) => jonatmaSoni(miqdor[q.id] ?? ''));
  const matn = miqdorMatni(tafsilot.qatorlar.map((q) => ({ nom: q.nom, birlik: q.birlik, miqdor: miqdor[q.id] ?? '' })));
  const xato = !raqam.trim() ? t('Yuk xati raqamini yozing') : !sana ? t('Sanani tanlang') : sonlar.some((x) => x == null) ? t('Har qatorga jo‘natilgan miqdorni yozing (ketmagan bo‘lsa 0)')
    : !sonlar.some((x) => (x ?? 0) > 0) ? t('Jo‘natilgan miqdorni yozing') : matn == null ? t('Qatorlar juda ko‘p: miqdor izohga sig‘maydi. «Topshirdim» tugmasidan foydalaning.') : '';
  const kam = tafsilot.qatorlar.some((q, i) => sonlar[i] != null && sonlar[i]! < q.miqdor);
  return (
    <div className="tz-forma mt-2 space-y-2 rounded-md border border-border p-2 text-[12.5px]" data-testid="jonatma-forma">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1">{t('Yuk xati №')}<input value={raqam} maxLength={60} onChange={(e) => setRaqam(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('Jo‘natilgan sana')}<input type="date" max={bugunToshkent()} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('Transport (davlat raqami)')}<input value={transport} maxLength={60} onChange={(e) => setTransport(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('Haydovchi (F.I.Sh.)')}<input value={haydovchi} maxLength={120} onChange={(e) => setHaydovchi(e.target.value)} /></label>
      </div>
      <fieldset className="m-0 space-y-1 border-0 p-0"><legend className="p-0">{t('Jo‘natilgan miqdor')}</legend>
        {tafsilot.qatorlar.map((q) => (
          <label key={q.id} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words">{q.nom} <span className="text-text-mute">({t('buyurtmada')}: <FmtN val={q.miqdor} /> {q.birlik})</span></span>
            <span className="inline-flex items-center gap-1"><input className="w-28 text-right" inputMode="decimal" aria-label={`${t('Jo‘natilgan miqdor')}: ${q.nom}`} value={miqdor[q.id] ?? ''} onChange={(e) => setMiqdor((x) => ({ ...x, [q.id]: e.target.value }))} /> {q.birlik}</span></label>))}
      </fieldset>
      <p className="m-0 text-[11.5px] text-text-mute">{t('Buyurtma to‘liq «topshirildi» bo‘ladi; qisman jo‘natish alohida hisoblanmaydi. Farqni xaridor qabulda yozadi.')}</p>
      {kam && <p className="m-0 text-warn" role="status">{t('Buyurtmadagidan kam jo‘natilyapti: qolganini shu buyurtma ichida jo‘natib bo‘lmaydi — xaridordan yangi buyurtma so‘rang.')}</p>}
      {urinildi && xato && <p className="m-0 text-danger" role="alert">{xato}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => { setUrinildi(true); if (!xato && matn) yubor(jonatmaIzohi(tafsilot.buyurtma.izoh, { raqam, sana, miqdor: matn, transport, haydovchi })); }}>{t('Jo‘natildi deb belgilash')}</button>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={yop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

export type HujjatQatori = { nom: string; birlik: string; miqdor: number; narx: number | null; narxQqsBilan?: number | null };

/** Ekrandagi hujjat: tijorat taklifi. Ko'rish va brauzer orqali chop etish bepul. */
export function SavdoHujjati({ sarlavha, raqam, sana, beruvchi, oluvchi, qatorlar, qqsFoiz, yetkazishNarx, valyuta = 'UZS', shartlar, yop }: {
  sarlavha: string; raqam: string; sana: string; beruvchi: string; oluvchi: string; qatorlar: HujjatQatori[]; qqsFoiz: number | null; yetkazishNarx: number | null;
  valyuta?: string; shartlar: Array<[string, string | null | undefined]>; yop: () => void;
}) {
  /* Narx yozilmagan qator taklifga kirmaydi: usul yozilgan qatorlar bo'yicha. */
  const qqsli = qqsliKelishuv(qatorlar.filter((q) => q.narx != null));
  const summalar = qatorlar.map((q) => kelishuvQatorSumma(q, qqsli));
  const jami = kelishuvJuft(qatorlar, qqsFoiz);
  const pul = (v: number | null) => (v == null ? t('kiritilmagan') : <FmtN val={v} />);
  return (
    <HujjatOynasi sarlavha={sarlavha} testId="savdo-hujjat" yop={yop}>
      <h2 className="m-0 text-[17px] font-semibold">{sarlavha} № {raqam}</h2>
      <p className="m-0 text-[13px]">{t('Sana')}: {sanaKo(sana)}<br />{t('Yetkazuvchi')}: <b>{beruvchi}</b><br />{t('Xaridor')}: <b>{oluvchi}</b></p>
      <div className="overflow-x-auto">
        <table>
          <thead><tr><th>№</th><th>{t('Nomi')}</th><th>{t('Birlik')}</th><th className="son">{t('Miqdor')}</th><th className="son">{qqsli ? t('Narx (QQS bilan)') : t('Narx (QQS siz)')}</th><th className="son">{qqsli ? t('Summa (QQS bilan)') : t('Summa (QQS siz)')}</th></tr></thead>
          <tbody>{qatorlar.map((q, i) => (
            <tr key={i}><td>{i + 1}</td><td>{q.nom}</td><td>{q.birlik}</td><td className="son"><FmtN val={q.miqdor} /></td><td className="son">{pul(qqsli ? q.narxQqsBilan ?? null : q.narx)}</td><td className="son">{pul(summalar[i])}</td></tr>))}</tbody>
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
    </HujjatOynasi>
  );
}
