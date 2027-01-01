import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { transportSorovYoli } from '../../lib/yetkazuvchi/transport-sorov';
import { toast } from '../../umumiy/ui/Toast';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { IJROCHI_IZOHI, IJROCHI_QADAM, BUYURTMA_HOLAT_NOMI, type BuyurtmaHolat } from '../../lib/yetkazuvchi/buyurtma-holat';
import { qabulQilingan } from '../../lib/yetkazuvchi/hisob-qatorlari';
import { ayirma2 } from '../../lib/hisob-yadro';
import { bugunToshkent } from '../../lib/aosr-sana';
import { JonatmaForma } from './Jonatma';
import { RasmiyHujjat } from './RasmiyHujjat';
import {
  buyurtmaOlishYoz, buyurtmaOtish, buyurtmaTafsilotOl, buyurtmaTolovHolatiOl, buyurtmaXatosi, buyurtmalarOl, type BuyurtmaRoyxatQator, type BuyurtmaTafsilot, type TolovHolatiQator,
} from '../../api/t2-buyurtma';
import { BuyurtmaChip } from './BuyurtmaChip';
import { BuyurtmaMuddat } from './BuyurtmaMuddat';
import { kompaniyaNomi, useFaolAloqalar } from './aloqalar';

const TOLOV_NOMI = { tolangan: 'To‘langan', qisman: 'Qisman to‘langan', tolanmagan: 'To‘lanmagan' } as const;

/**
 * «Menga kelgan buyurtmalar» (yetkazuvchi kabineti): har holatda BITTA asosiy tugma -
 * Qabul qilish > Bajarishni boshlash > Tayyor > Topshirdim. «Tayyor» dan oldin baza olib ketish joyini talab qiladi:
 * ombor/manzil so'raladi (faqat kerak bo'lganda). Yakuniy qabulni xaridor beradi (yetkazuvchi shu yerda kutadi).
 */
export function BuyurtmaKabinet({ kompaniyaId, kompaniyaNom, holatlar, nomlar, bosh, ozgardi }: {
  kompaniyaId: number; kompaniyaNom?: string; nomlar?: ReadonlyMap<number, string>; holatlar?: readonly BuyurtmaHolat[];
  /** Shu bosqichda buyurtma bo'lmasa nima qilish kerakligi (tarjima qilinadi). */ bosh?: string; /** holat saqlangach: qadam sonlari yangilanadi */ ozgardi?: () => void;
}) {
  const navigate = useNavigate();
  const aloqalar = useFaolAloqalar(kompaniyaId);
  const [qatorlar, setQatorlar] = useState<BuyurtmaRoyxatQator[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [kalit, setKalit] = useState(0);
  const [bandId, setBandId] = useState<number | null>(null);
  const [olishId, setOlishId] = useState<number | null>(null);
  const [manzil, setManzil] = useState('');
  const [ochiq, setOchiq] = useState<number | null>(null);
  const [tarkib, setTarkib] = useState<BuyurtmaTafsilot | null>(null);
  const [jonatma, setJonatma] = useState<BuyurtmaTafsilot | null>(null);
  const [hujjat, setHujjat] = useState<{ tur: 'hisob' | 'yukxati'; b: BuyurtmaRoyxatQator; d: BuyurtmaTafsilot } | null>(null);

  useEffect(() => {
    let bekor = false;
    void buyurtmalarOl({ kompaniyaId, yonalish: 'menga', limit: 100 }).then((r) => {
      if (bekor) return;
      if (r.ok && Array.isArray(r.qatorlar)) { setQatorlar(r.qatorlar); setXato(null); }
      else { setXato(r.ok ? t('Server noto‘g‘ri javob qaytardi') : r.error); setQatorlar((q) => q ?? []); }
    });
    return () => { bekor = true; };
  }, [kompaniyaId, kalit]);
  const qaytaYukla = () => { setKalit((k) => k + 1); ozgardi?.(); };
  /* To'lov holati (xaridor 	olov_holati grant bergan bo'lsa). Alohida so'rov: yiqilsa ro'yxat ishlayveradi. */
  const [tolov, setTolov] = useState<Record<number, TolovHolatiQator>>({});
  useEffect(() => {
    let bekor = false;
    void buyurtmaTolovHolatiOl(kompaniyaId).then((r) => { if (!bekor && r.ok && Array.isArray(r.qatorlar)) setTolov(Object.fromEntries(r.qatorlar.map((x) => [x.buyurtma_id, x]))); });
    return () => { bekor = true; };
  }, [kompaniyaId, kalit]);

  const tarkibniKoz = async (b: BuyurtmaRoyxatQator) => {
    if (ochiq === b.id) { setOchiq(null); return; }
    setOchiq(b.id); setTarkib(null);
    const r = await buyurtmaTafsilotOl(kompaniyaId, b.id);
    if (r.ok && Array.isArray(r.qatorlar)) setTarkib(r); else { toast(t(r.ok ? 'Server noto‘g‘ri javob qaytardi' : r.error), 'danger'); setOchiq(null); }
  };

  /** Jo'natish va hujjat oynalari uchun tafsilot. */
  const tafsilotBilan = async (b: BuyurtmaRoyxatQator, keyin: (d: BuyurtmaTafsilot) => void) => {
    setBandId(b.id);
    try {
      const r = await buyurtmaTafsilotOl(kompaniyaId, b.id);
      if (!r.ok || !Array.isArray(r.qatorlar) || !r.buyurtma) { toast(t(r.ok ? 'Server noto‘g‘ri javob qaytardi' : r.error), 'danger'); return; }
      keyin(r);
    } finally { setBandId(null); }
  };
  const jonat = async (b: BuyurtmaRoyxatQator, izoh: string) => {
    setBandId(b.id);
    try {
      const r = await buyurtmaOtish(kompaniyaId, { buyurtmaId: b.id, kutilganVersiya: b.versiya, holat: 'topshirildi', izoh });
      if (!r.ok) { toast(t(buyurtmaXatosi(r)), 'danger'); if (r.code === 'VERSIYA_ESKI') qaytaYukla(); return; }
      toast(t('Saqlandi'), 'ok'); setJonatma(null); qaytaYukla();
    } finally { setBandId(null); }
  };

  const qadam = async (b: BuyurtmaRoyxatQator, ga: BuyurtmaRoyxatQator['holat']) => {
    setBandId(b.id);
    try {
      const r = await buyurtmaOtish(kompaniyaId, { buyurtmaId: b.id, kutilganVersiya: b.versiya, holat: ga });
      if (!r.ok) {
        if (r.code === 'OLISH_KERAK') { setOlishId(b.id); setManzil(''); return; }
        toast(t(buyurtmaXatosi(r)), 'danger');
        if (r.code === 'VERSIYA_ESKI') qaytaYukla();
        return;
      }
      toast(t('Saqlandi'), 'ok');
      setOlishId(null);
      qaytaYukla();
    } finally { setBandId(null); }
  };

  /** «Transport so'rash»: buyurtma tarkibi va manzillari bilan Yuk birjasida yangi e'lon (marshrut va og'irlik oldindan to'ldiriladi). */
  const transportSora = async (b: BuyurtmaRoyxatQator) => {
    setBandId(b.id);
    try {
      const r = await buyurtmaTafsilotOl(kompaniyaId, b.id);
      if (!r.ok) { toast(t(r.error), 'danger'); return; }
      const m = (v: unknown) => (typeof v === 'string' ? v : null);
      navigate(transportSorovYoli({ buyurtmaId: b.id, qatorlar: r.qatorlar, olishManzil: m(r.buyurtma.olish.manzil) ?? m(r.buyurtma.olish.ombor_nomi), yetkazishManzil: m(r.buyurtma.shart.manzil) }));
    } finally { setBandId(null); }
  };

  const olishVaTayyor = async (b: BuyurtmaRoyxatQator) => {
    const m = manzil.trim();
    if (!m) { toast(t('Qayerdan olib ketilishini kiriting.'), 'warn'); return; }
    setBandId(b.id);
    try {
      const o = await buyurtmaOlishYoz(kompaniyaId, { buyurtmaId: b.id, kutilganVersiya: b.versiya, olish: { manzil: m } });
      if (!o.ok) { toast(t(buyurtmaXatosi(o)), 'danger'); if (o.code === 'VERSIYA_ESKI') qaytaYukla(); return; }
      const r = await buyurtmaOtish(kompaniyaId, { buyurtmaId: b.id, kutilganVersiya: o.versiya ?? b.versiya + 1, holat: 'tayyor' });
      if (!r.ok) { toast(t(buyurtmaXatosi(r)), 'danger'); qaytaYukla(); return; }
      toast(t('Saqlandi'), 'ok');
      setOlishId(null);
      qaytaYukla();
    } finally { setBandId(null); }
  };

  const korinadigan = qatorlar && holatlar ? qatorlar.filter((b) => holatlar.includes(b.holat)) : qatorlar;
  const xaridorNomi = (b: BuyurtmaRoyxatQator) => {
    const n = kompaniyaNomi(aloqalar, b.xaridor_kompaniya_id);
    return n.startsWith('#') ? nomlar?.get(b.xaridor_kompaniya_id) ?? tolov[b.id]?.xaridor_nom ?? n : n;
  };

  return (
    <section className="fz-panel" aria-label={t('Menga kelgan buyurtmalar')}>
      <div className="fz-panel__h"><span className="inline-flex items-center gap-2"><Truck size={14} />{t('Menga kelgan buyurtmalar')}</span><span>{korinadigan?.length ?? ''}</span></div>
      {xato && <p className="fz-note" role="alert">{xato}</p>}
      {korinadigan === null ? <div className="skel h-12 rounded" /> : korinadigan.length === 0 ? (
        <p className="text-[12.5px] text-text-mute">{t(bosh ?? 'Hozircha sizga buyurtma kelmagan.')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {korinadigan.map((b) => {
            const q = IJROCHI_QADAM[b.holat];
            const band = bandId === b.id;
            return (
              <li key={b.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="fz-c-shifr">{'#' + b.id}</span>{' '}
                    <span className="font-medium">{xaridorNomi(b)}</span>{' '}
                    <span className="text-[12px] text-text-mute">{t('Qatorlar: {n}', { n: b.qator_soni })}</span>{' '}
                    {b.summa_nds_siz != null && <span className="fz-chip"><FmtN val={b.summa_nds_siz} /> {t('so‘m, QQS siz')}</span>}{' '}
                    <BuyurtmaMuddat b={b} />
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <BuyurtmaChip holat={b.holat} />
                    {tolov[b.id] && <span className="fz-chip" title={t('To‘lov holati xaridor ochgan ma’lumot bo‘yicha')}>{tolov[b.id].ruxsat ? (tolov[b.id].tolov_holati ? t(TOLOV_NOMI[tolov[b.id].tolov_holati as keyof typeof TOLOV_NOMI]) : t('To‘lov: ma’lumot yo‘q')) : t('To‘lov: xaridor ko‘rsatmagan')}</span>}
                    <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => void tarkibniKoz(b)}>{ochiq === b.id ? t('Yashirish') : t('Tarkibi')}</button>
                    {b.holat === 'tayyor' && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void tafsilotBilan(b, setJonatma)}>{t('Yuk xati bilan jo‘natdim')}</button>}
                    {!['yuborildi', 'rad', 'bekor'].includes(b.holat) && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void tafsilotBilan(b, (d) => setHujjat({ tur: 'hisob', b, d }))}>{t(qabulQilingan(b.holat) ? 'To‘lov hisobi' : 'Dastlabki hisob')}</button>}
                    {['tayyor', 'topshirildi', 'qisman', 'qabul_qilindi_yakuniy', 'nizo'].includes(b.holat) && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void tafsilotBilan(b, (d) => setHujjat({ tur: 'yukxati', b, d }))}>{t('Yuk xati')}</button>}
                    {(b.holat === 'bajarilmoqda' || b.holat === 'tayyor') && (
                      <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void transportSora(b)}>{t('Transport so‘rash')}</button>
                    )}
                    {band ? <span className="animate-pulse text-[12px] text-text-mute">{t('Kuting…')}</span> : q ? (<>
                      {b.holat === 'yuborildi' && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => void qadam(b, 'rad')}>{t('Rad etish')}</button>}
                      <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" onClick={() => void qadam(b, q.ga)}>{t(q.tugma)}</button>
                    </>) : b.holat === 'topshirildi' ? <span className="text-[12px] text-text-mute">{t('Xaridor qabul qilishini kutmoqda')}</span> : null}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[11.5px] text-text-mute" data-testid={`holat-qatori-${b.id}`}>
                  {(['yuborildi', 'qabul_qilindi', 'bajarilmoqda', 'tayyor', 'topshirildi', 'qabul_qilindi_yakuniy'] as const).map((h, i) => (
                    <span key={h} className={h === b.holat ? 'font-semibold text-text' : ''}>{i ? ' → ' : ''}{t(BUYURTMA_HOLAT_NOMI[h])}</span>))}
                  {['rad', 'bekor', 'qisman', 'nizo'].includes(b.holat) && <span className="font-semibold text-warn"> · {t(BUYURTMA_HOLAT_NOMI[b.holat])}</span>}
                </p>
                {IJROCHI_IZOHI[b.holat] && <p className="m-0 mt-1 text-[12px]" data-testid={`keyingi-${b.id}`}>{t('Keyingi qadam')}: {t(IJROCHI_IZOHI[b.holat]!)}</p>}
                {jonatma?.buyurtma.id === b.id && <JonatmaForma tafsilot={jonatma} band={band} yubor={(izoh) => void jonat(b, izoh)} yop={() => setJonatma(null)} />}
                {olishId === b.id && (
                  <div className="mt-2 flex flex-wrap items-end gap-2 rounded-md border border-border p-2">
                    <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[12px]">
                      <span>{t('Qayerdan olib ketiladi (ombor, manzil)')}</span>
                      <input type="text" value={manzil} onChange={(e) => setManzil(e.target.value)} aria-label={t('Qayerdan olib ketiladi (ombor, manzil)')} />
                    </label>
                    <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => void olishVaTayyor(b)}>{t('Saqlash va tayyor')}</button>
                  </div>
                )}
                {ochiq === b.id && (
                  <div className="mt-2 text-[12.5px]">
                    {tarkib === null ? <div className="skel h-8 rounded" /> : (
                      <>
                      {tarkib.buyurtma?.izoh && <p className="m-0 whitespace-pre-wrap text-text-mute">{tarkib.buyurtma.izoh}</p>}
                      <ul className="divide-y divide-border">
                        {tarkib.qatorlar.map((x) => {
                          const farq = x.qabul_miqdor == null ? null : ayirma2(x.qabul_miqdor, x.miqdor);
                          return (
                            <li key={x.id} className="flex flex-wrap justify-between gap-3 py-1">
                              <span>{x.nom}</span>
                              <span className="tabular-nums"><FmtN val={x.miqdor} /> {x.birlik}
                                {x.qabul_miqdor != null && <span className={farq || (x.qabul_holat && x.qabul_holat !== 'butun') ? 'text-warn' : 'text-ok'} data-testid={`qabul-${x.id}`}> · {t('qabul qilindi')}: <FmtN val={x.qabul_miqdor} />{farq ? <> ({t('farq')}: <FmtN val={farq} />)</> : null}{x.qabul_holat === 'shikast' ? ` · ${t('shikastlangan')}` : x.qabul_holat === 'kam' ? ` · ${t('kam keldi')}` : ''}</span>}
                              </span>
                            </li>);
                        })}
                      </ul>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hujjat && <RasmiyHujjat tur={hujjat.tur} kompaniyaId={kompaniyaId} kompaniyaNom={kompaniyaNom ?? ''} xaridorNom={xaridorNomi(hujjat.b)} tafsilot={hujjat.d} sana={bugunToshkent()} yop={() => setHujjat(null)} />}
    </section>
  );
}
