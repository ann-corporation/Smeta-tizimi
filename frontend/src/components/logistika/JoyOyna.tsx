/**
 * Joy tanlash oynasi: yaqinda ishlatilgan · manzillar daftari (loyiha › shartnoma › obyekt, omborlar, yetkazuvchilar) · hozir turgan joyim · xaritadan · internetdan.
 * Koordinata hech qachon so'ralmaydi va ko'rsatilmaydi. Nuqtasi yo'q joy bir marta belgilanadi va daftarga yoziladi — keyin so'ralmaydi.
 */
import { useMemo, useState } from 'react';
import { ArrowLeft, Clock, LocateFixed, Map as XaritaIkon, MapPin, Search } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import TileMap from '../yuk/TileMap';
import ManzilTakliflari from './ManzilTakliflari';
import { useGoogleXarita } from '../../lib/xarita/google';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { lgJoySaqla, lgXato } from '../../api/t2-logistika';
import { GEO_PROVAYDER, UZ_MARKAZ, UZ_ZOOM, type ManzilNatija, type Nuqta } from '../../lib/yuk-tashish/geo';
import { manzilRoyxati, type XotiraOmbori } from '../../lib/yuk-tashish/buyurtma';
import { JOY_TUR_NOM, yaqinJoy, type Joy, type JoyTur, type TanlanganJoy } from '../../lib/logistika/joylar';
import { useJoylar } from '../../lib/logistika/useJoylar';
import { qurilmaJoy } from '../../lib/logistika/qurilma-joy';

type Manba = 'xarita' | 'qidiruv' | 'qurilma';
type Belgilash = { nom: string; joy: Joy | null; p: Nuqta | null; manba: Manba; xarita: boolean };
const xotira = (): XotiraOmbori | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const KATTA = 'flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-border px-3 text-left text-[15px] font-medium disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0 [&_svg]:text-accent';
const QATOR = 'flex min-h-[44px] w-full items-center gap-2 rounded px-2 py-1 text-left text-[14px] hover:bg-surface-2 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-text-mute';
/** Qo'lda qo'shiladigan joy turlari (obyekt, ombor, yetkazuvchi — tizimdan o'zi keladi). */
const YANGI_TUR: readonly JoyTur[] = ['boshqa', 'karyer', 'zavod'];

export default function JoyOyna({ kompaniyaId, sarlavha, onTanla, onYop, belgila, onSaqlandi }: {
  kompaniyaId: number; sarlavha: string; onYop: () => void; onTanla?: (j: TanlanganJoy) => void;
  /** Daftar rejimi: `yangi` — yangi joy qo'shish; Joy — shu joyning nuqtasini belgilash yoki tuzatish. */
  belgila?: Joy | 'yangi'; onSaqlandi?: () => void;
}) {
  const d = useJoylar(kompaniyaId);
  const google = useGoogleXarita() === 'tayyor';
  const [surilgan, setSurilgan] = useState<Nuqta | null>(null);
  const [filtr, setFiltr] = useState('');
  const [b, setB] = useState<Belgilash | null>(() => (!belgila ? null : belgila === 'yangi' ? { nom: '', joy: null, p: null, manba: 'xarita', xarita: false }
    : { nom: belgila.nom, joy: belgila, p: belgila.p, manba: 'xarita', xarita: belgila.p != null }));
  const [tur, setTur] = useState<JoyTur>('boshqa');
  const [saqla, setSaqla] = useState(true);
  const [band, setBand] = useState(false);
  const [netda, setNetda] = useState<ManzilNatija[] | null>(null);
  const yaqinda = useMemo(() => (belgila ? [] : manzilRoyxati(xotira(), kompaniyaId, 4)), [kompaniyaId, belgila]);
  const guruhlar = useMemo(() => {
    if (!filtr.trim()) return d.guruhlar;
    return d.guruhlar.map((g) => ({ ...g, joylar: g.joylar.filter((j) => qidiruvdaBor(`${j.nom} ${j.manzil ?? ''} ${g.nom}`, filtr)) })).filter((g) => g.joylar.length);
  }, [d.guruhlar, filtr]);
  const saqlashMumkin = d.yozaOladi && d.server;

  const joriyJoy = async () => {
    setBand(true); const q = await qurilmaJoy(); setBand(false);
    if (!q) { toast(t('Joylashuv aniqlanmadi. Telefonda joylashuvni yoqing yoki xaritadan ko‘rsating.'), 'warn'); return; }
    const p = { lat: q.lat, lng: q.lng };
    const yaqin = b?.joy ? null : yaqinJoy(p, d.joylar);
    if (yaqin && !belgila && onTanla) { onTanla({ nom: yaqin.nom, p: yaqin.p, obyekt_id: yaqin.obyekt_id }); return; }
    setB((x) => ({ nom: x?.nom || yaqin?.nom || filtr.trim(), joy: x?.joy ?? null, p, manba: 'qurilma', xarita: true }));
  };
  const joyBos = (j: Joy) => {
    if (j.p && onTanla) onTanla({ nom: j.nom, p: j.p, obyekt_id: j.obyekt_id });
    else setB({ nom: j.nom, joy: j, p: j.p, manba: 'xarita', xarita: false });
  };
  const netQidir = async () => { setBand(true); try { setNetda(await GEO_PROVAYDER.qidir(filtr)); } catch { setNetda([]); } setBand(false); };

  const tayyor = async () => {
    if (!b?.p || b.nom.trim().length < 2) return;
    const nom = b.nom.trim(), j = b.joy;
    if (saqlashMumkin && (belgila || j || saqla)) {
      setBand(true);
      const kim = j?.id != null && j.versiya != null ? { id: j.id, versiya: j.versiya }
        : { tur: j?.tur ?? tur, ...(j?.obyekt_id != null ? { obyekt_id: j.obyekt_id } : {}), ...(j?.sklad_id != null ? { sklad_id: j.sklad_id } : {}), ...(j?.kontragent_id != null ? { kontragent_id: j.kontragent_id } : {}) };
      const r = await lgJoySaqla(kompaniyaId, { ...kim, nom, lat: b.p.lat, lng: b.p.lng, manba: b.manba, ...(j?.manzil ? { manzil: j.manzil } : {}) });
      setBand(false);
      if (r.ok) { toast(t('Joy daftarga yozildi.'), 'ok'); onSaqlandi?.(); }
      else { toast(t(lgXato(r.code)), 'danger'); if (belgila) return; }
    } else if (belgila) { toast(t('Joyni saqlash uchun ta’minot huquqi kerak.'), 'warn'); return; }
    if (onTanla) onTanla({ nom, p: b.p, obyekt_id: j?.obyekt_id ?? null }); else onYop();
  };

  return (
    <OpsOyna ochiq onYop={onYop} band={band} kenglik={560} sarlavha={sarlavha}
      amallar={b ? <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || !b.p || b.nom.trim().length < 2} onClick={() => void tayyor()}>{belgila ? t('Saqlash') : t('Shu joyni tanlash')}</button> : undefined}>
      {!b ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className={KATTA} disabled={band} onClick={() => void joriyJoy()}><LocateFixed />{t('Hozir turgan joyim')}</button>
            <button type="button" className={KATTA} disabled={band} onClick={() => setB({ nom: filtr.trim(), joy: null, p: null, manba: 'xarita', xarita: true })}><XaritaIkon />{t('Xaritadan ko‘rsatish')}</button>
          </div>
          <input type="search" className="h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]" aria-label={t('Joy nomi bo‘yicha qidirish')} placeholder={t('Joy nomi bo‘yicha qidirish')}
            value={filtr} onChange={(e) => { setFiltr(e.target.value); setNetda(null); }} />
          {google && <ManzilTakliflari matn={filtr} onJoy={(p, nom) => { setSurilgan(p); setB({ nom, joy: null, p: null, manba: 'xarita', xarita: true }); }} />}
          {!filtr.trim() && yaqinda.length > 0 && (
            <section aria-label={t('Yaqinda ishlatilgan')}><h3 className="m-0 mb-1 text-[12px] font-semibold text-text-mute">{t('Yaqinda ishlatilgan')}</h3>
              {yaqinda.map((y) => <button key={y.nom} type="button" className={QATOR} onClick={() => onTanla?.({ nom: y.nom, p: y.p })}><Clock />{y.nom}</button>)}</section>
          )}
          {d.yukl && <p className="m-0 text-[13px] text-text-mute">{t('Yuklanmoqda…')}</p>}
          {d.xato && <p className="m-0 text-[13px]" role="alert">{t(lgXato(d.xato))}</p>}
          {guruhlar.map((g) => {
            const nom = g.tur === 'obyekt' ? g.nom : t(g.nom);
            return (
              <section key={g.kalit} aria-label={nom}>
                <h3 className="m-0 mb-1 text-[12px] font-semibold text-text-mute">{nom}</h3>
                {g.joylar.map((j) => (
                  <button key={j.kalit} type="button" className={QATOR} onClick={() => joyBos(j)}><MapPin />
                    <span className="min-w-0 flex-1"><span className="block break-words">{j.nom}</span>{j.manzil && <span className="block break-words text-[12px] text-text-mute">{j.manzil}</span>}</span>
                    {!j.p && <span className="shrink-0 text-[12px] text-text-mute">{t('belgilanmagan')}</span>}
                  </button>
                ))}
              </section>
            );
          })}
          {!google && !d.yukl && filtr.trim().length >= 3 && netda == null && <button type="button" className={QATOR} disabled={band} onClick={() => void netQidir()}><Search />{t('«{n}» ni internetdan qidirish', { n: filtr.trim() })}</button>}
          {netda != null && (netda.length === 0 ? <p className="m-0 text-[13px] text-text-mute">{t('Topilmadi. Joyni xaritadan ko‘rsating.')}</p>
            : netda.map((n, i) => <button key={i} type="button" className={QATOR} onClick={() => setB({ nom: n.nom, joy: null, p: { lat: n.lat, lng: n.lng }, manba: 'qidiruv', xarita: true })}><Search />{n.nom}</button>))}
        </>
      ) : (
        <>
          {!belgila && <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" onClick={() => { setSurilgan(null); setB(null); }}><ArrowLeft /> {t('Ro‘yxatga qaytish')}</button>}
          {b.joy && !b.joy.p && <p className="m-0 text-[14px]">{t('«{n}» qayerdaligini bir marta belgilang — keyin so‘ralmaydi.', { n: b.joy.nom })}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className={KATTA} disabled={band} onClick={() => void joriyJoy()}><LocateFixed />{t('Hozir turgan joyim')}</button>
            {!b.xarita && <button type="button" className={KATTA} onClick={() => setB({ ...b, xarita: true })}><XaritaIkon />{t('Xaritadan ko‘rsatish')}</button>}
          </div>
          {b.xarita && <TileMap markaz={b.p ?? surilgan ?? UZ_MARKAZ} zoom={b.p || surilgan ? 15 : UZ_ZOOM} yorliq={t('Joyni belgilash xaritasi')} balandlik={260} onTanla={(p) => setB({ ...b, p, manba: 'xarita' })} belgiMarkazlamaydi
            belgilar={b.p ? [{ id: 'p', lat: b.p.lat, lng: b.p.lng, yorliq: b.nom || t('Joy'), rang: 'b' }] : []} />}
          <p className={`m-0 text-[13px] ${!b.p && surilgan ? 'font-semibold text-accent' : 'text-text-mute'}`} aria-live="polite">{b.p ? `✓ ${t('Joy belgilandi.')}` : surilgan ? t('Aniq nuqtani tasdiqlash uchun xaritada bosing.') : b.xarita ? t('Xaritani yaqinlashtiring va kerakli joyni bosing.') : t('Joy hali belgilanmagan.')}</p>
          <label className="block text-[13px]">{t('Joy nomi')}
            <input type="text" maxLength={200} className="mt-1 h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]" value={b.nom} placeholder={t('Masalan: 3-darvoza yoki Qum karyeri')} onChange={(e) => setB({ ...b, nom: e.target.value })} /></label>
          {saqlashMumkin && !b.joy && (
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              {!belgila && <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" checked={saqla} onChange={(e) => setSaqla(e.target.checked)} />{t('Manzillar daftariga yozish')}</label>}
              {(belgila || saqla) && <select aria-label={t('Joy turi')} className="h-11 rounded-lg border border-border bg-surface px-2 text-[14px]" value={tur} onChange={(e) => setTur(e.target.value as JoyTur)}>{YANGI_TUR.map((x) => <option key={x} value={x}>{t(JOY_TUR_NOM[x])}</option>)}</select>}
            </div>
          )}
        </>
      )}
    </OpsOyna>
  );
}
