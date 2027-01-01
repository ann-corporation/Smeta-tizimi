/**
 * /q/bosh?o=<id> obyekt joriy ish joyining o'ziniki bo'lmaganda: (1) ulashilgan — tomon ko'rinishi (mavjud ObyektPortali),
 * (2) boshqa ish joyida — bir bosishda o'tib ochish, (3) aks holda aniq xabar. Bo'sh Bosh sahifaga qaytish YO'Q.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { bugunOl, type BugunObyekt } from '../../api/t2-tomon';
import { t } from '../../i18n/til';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import ObyektPortali from '../../admin/zakazchik/ObyektPortali';
import MoliyachiKorinish from '../../admin/moliyachi/MoliyachiKorinish';
import { moliyachiRolimi } from '../../api/t2-moliyachi';
import { NazoratQabul } from '../../admin/nazorat/NazoratQabul';
import { davlatAloqami } from '../../lib/nazorat/davlat-nazorat';
import { pul } from '../../admin/zakazchik/tomon-yordam';
import { yopilmaganAvans } from '../../admin/zakazchik/bugun-yordam';
import { PulHolatiKatak, SmetaShartnoma } from '../../admin/zakazchik/PulHolati';
import { SverkaTugma } from '../../admin/zakazchik/AktSverka';
import { pulsizJavob } from '../../admin/zakazchik/pul-yopiq';
import { PulsizIzoh } from '../../admin/zakazchik/tomon-ui';
import { SanalYonaltirgich } from '../nativ/SanalYonaltirgich';
import { boshqaIshJoyi, buyurtmachiRolimi, egaYorligi, nazoratRolimi, rolNomi, type UlashilganObyekt, type Ulashilgan } from './ulashilgan';

const tugma = 'inline-flex min-h-11 items-center rounded-[10px] px-4 text-[15px] font-semibold';
const asosiy = `${tugma} bg-accent text-on-accent hover:opacity-90`;
const ikkinchi = `${tugma} border border-border bg-surface hover:bg-surface-3`;

/** Buyurtmachi ko'zidan pul: null = noma'lum yoki ochilmagan («—», 0 emas). */
function BuyurtmachiPuli({ kid, aloqaId, obyektId }: { kid: number; aloqaId: number; obyektId: number }) {
  const [o, setO] = useState<BugunObyekt | null>(null);
  const [avans, setAvans] = useState<number | null>(null);
  const [barchasi, setBarchasi] = useState<BugunObyekt[]>([]);
  const [pulsiz, setPulsiz] = useState(false);
  useEffect(() => {
    let faol = true;
    setO(null); setAvans(null);
    void bugunOl(kid).then((r) => {
      if (!faol || !r.ok) return;
      const x = r.natija.obyektlar.find((y) => y.aloqa_id === aloqaId && y.obyekt_id === obyektId) ?? null;
      setO(x); setPulsiz(pulsizJavob(r.natija)); setBarchasi(r.natija.obyektlar); setAvans(x ? yopilmaganAvans(x, r.natija.obyektlar) : null);
    });
    return () => { faol = false; };
  }, [kid, aloqaId, obyektId]);
  if (!o) return null;
  if (pulsiz) return <div className="space-y-2" data-testid="buyurtmachi-puli"><PulsizIzoh />{(o.f3 != null || o.tolangan != null) && <SverkaTugma kid={kid} o={o} pulsiz />}</div>;
  const katak = (nom: string, v: number | null | undefined, id: string) => (
    <div className="rounded-xl border border-border bg-surface p-3" data-testid={id}>
      <div className="text-[20px] font-bold leading-none">{pul(v)}</div>
      <div className="mt-1 text-[13px] text-text-dim">{t(nom)}</div>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="buyurtmachi-puli">
      {katak('Pudratchiga to‘landi (QQS bilan)', o.tolangan?.summa, 'puli-tolandi')}
      <PulHolatiKatak o={o} testId="puli-kerak" />
      <div className="sm:col-span-2"><SmetaShartnoma o={o} barchasi={barchasi} yol="/q/a/murojaatlar" /></div>
      {(o.f3 != null || o.tolangan != null) && <div className="sm:col-span-2"><SverkaTugma kid={kid} o={o} /></div>}
      {avans != null && !(o.qarz != null && o.qarz < 0) && (
        <p className="text-[13px] sm:col-span-2" data-testid="puli-avans">
          {t('shundan avans (hali yopilmagan)')}: <b>{pul(avans)}</b>
          <span className="block text-text-dim">{t('Hisoblangan: to‘langan − pudratchi tasdiqlagan F2 (QQS bilan). Alohida saqlanmaydi.')}</span>
        </p>
      )}
    </div>
  );
}

function TomonKorinishi({ o, kid }: { o: UlashilganObyekt; kid: number }) {
  const nazorat = nazoratRolimi(o.menRol);
  /* Bank, investor, sug'urta faqat ko'radi: qaror, remark va buyurtmachi portali o'rniga shu obyektning o'zi. */
  const moliyachi = o.aloqaId != null && moliyachiRolimi(o.menRol);
  const beruvchiNom = useKompaniya().joriy?.nom ?? null;
  const sub = o.menRol?.trim().toLowerCase() === 'subpudratchi';
  /* Faqat shu obyekt: `?obyekt=`/`?obyekt_id=` ni PTO ish maydoni o'z obyekti deb oladi va begonasini manzildan o'chiradi. */
  const shu = `?taqdim_obyekt=${o.obyektId}&obyekt_nom=${encodeURIComponent(o.nom)}`;
  return (
    <div data-testid="tomon-korinishi">
      <div className="mx-auto flex max-w-[960px] flex-col gap-3 px-4 pt-3">
        <p className="text-[15px]">
          <b>{t(egaYorligi(o.egaRol))}:</b> {o.egaNom ?? '—'}
          {o.menRol && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent-text">{t('Siz')}: {t(rolNomi(o.menRol))}</span>}
        </p>
        {sub && (
          <div className="flex flex-wrap gap-2" data-testid="sub-amallar">
            <Link to={`/q/a/subpudratchi?obyekt=${o.obyektId}`} data-testid="sub-kabinet" className={asosiy}>{t('Mening ishlarim (shu obyekt)')}</Link>
            <Link to="/q/a/subpudratchi?bolim=kun" className={ikkinchi}>{t('Ishimni yozish')}</Link>
          </div>
        )}
        {moliyachi && o.aloqaId != null && <MoliyachiKorinish faqat={{ aloqaId: o.aloqaId, obyektId: o.obyektId }} />}
        {o.aloqaId != null && !moliyachi && (
          <div className="flex flex-wrap gap-2" data-testid="tomon-amallar">
            <Link to={`/q/a/taqdimlar${shu}`} data-testid="tomon-qabul" className={sub ? ikkinchi : asosiy}>{t(nazorat ? 'Imzo va qabul navbati' : 'Qaroringizni kutayotgan hujjatlar')}{o.kutayotgan ? ` · ${o.kutayotgan}` : ''}</Link>
            <Link to={nazorat ? '/q/a/murojaatlar?yangi=predpisaniya' : '/q/a/murojaatlar'} className={ikkinchi}>{t(nazorat ? 'Predpisaniya yozish' : 'Remark va savollar')}</Link>
            {nazorat && <Link to="/q/a/nazorat" className={ikkinchi}>{t('Tekshiruvlar')}</Link>}
          </div>
        )}
        {o.aloqaId != null && buyurtmachiRolimi(o.menRol) && <BuyurtmachiPuli kid={kid} aloqaId={o.aloqaId} obyektId={o.obyektId} />}
      </div>
      {o.aloqaId != null && nazorat && !davlatAloqami(o.menRol) && <NazoratQabul kompaniyaId={kid} aloqaId={o.aloqaId} obyektId={o.obyektId} obyektNom={o.nom} beruvchiNom={beruvchiNom} ijrochiNom={o.egaNom} />}
      {moliyachi ? null : o.aloqaId != null ? (
        <SanalYonaltirgich manzil={`/admin/zakazchik/obyekt/${o.aloqaId}/${o.obyektId}`}>
          <Routes><Route path="/admin/zakazchik/obyekt/:aloqaId/:obyektId" element={<ObyektPortali qobiq />} /></Routes>
        </SanalYonaltirgich>
      ) : (
        <div className="mx-auto flex max-w-[960px] flex-col items-start gap-2 p-4">
          <p className="text-[15px] text-text-dim">{t('Bu obyekt sizga bitim orqali ochilgan: ulashilgan narsalar bitim ichida.')}</p>
          <Link to={o.bitimId != null ? `/q/bitim/${o.bitimId}` : '/q/bitim'} className={asosiy}>{t('Bitimni ochish')}</Link>
        </div>
      )}
    </div>
  );
}

export function UlashilganOyna({ obyektId, u, ozYuklanmoqda, orqaga }: { obyektId: number; u: Ulashilgan; ozYuklanmoqda: boolean; orqaga: ReactNode }) {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const o = u.royxat.find((x) => x.obyektId === obyektId) ?? null;
  const boshqa = kid != null && !o ? boshqaIshJoyi(u.umumiy, kid, obyektId) : null;
  let ichi: ReactNode;
  if (o && kid != null) ichi = <TomonKorinishi o={o} kid={kid} />;
  else if (ozYuklanmoqda || u.yuklanmoqda) ichi = <SahifaYuklanmoqda />;
  else {
    ichi = (
      <div className="mx-auto flex max-w-[640px] flex-col items-start gap-3 p-4" data-testid={boshqa ? 'obyekt-boshqa-ish-joyi' : 'obyekt-ochilmagan'}>
        {boshqa ? (<>
          <p className="text-[15px]">{t('Bu obyekt boshqa ish joyingizda: {kompaniya}', { kompaniya: boshqa.kompaniyaNom })}</p>
          <button type="button" className={asosiy} onClick={() => k.tanla(boshqa.kompaniyaId)}>{t('{kompaniya} ish joyiga o‘tib ochish', { kompaniya: boshqa.kompaniyaNom })}</button>
        </>) : (<>
          <p className="text-[15px]">{t(u.xato ? 'Ulashilgan obyektlar to‘liq yuklanmadi.' : 'Bu obyekt shu ish joyiga ochilmagan yoki topilmadi.')}</p>
          <p className="text-[13px] text-text-dim">{t('Obyekt egasidan shu ish joyiga ruxsat ochishni so‘rang.')}</p>
          {u.xato ? <button type="button" className={asosiy} onClick={u.qayta}>{t('Qayta urinish')}</button> : <Link to="/q/tarmoq" className={ikkinchi}>{t('Tarmoq va hamkorlar')}</Link>}
        </>)}
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">{orqaga}<h2 className="truncate text-base font-semibold">{o?.nom ?? boshqa?.nom ?? t('Obyekt')}</h2></div>
      <div className="min-h-0 flex-1 overflow-y-auto">{ichi}</div>
    </div>
  );
}
