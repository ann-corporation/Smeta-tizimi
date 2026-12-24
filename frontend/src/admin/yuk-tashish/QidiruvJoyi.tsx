/**
 * «Qayerdan yuk qidiramiz?» — hozir turgan joy, viloyat, joy nomi yoki xarita. Koordinata so'ralmaydi va ko'rsatilmaydi.
 * Joylashuvga ruxsat berilmasa ham yuk topish mumkin: viloyat yoki joy nomi yetarli (avval ruxsatsiz odamga «yuk yo'q» deb ko'rinardi).
 */
import { useState } from 'react';
import { LocateFixed, Map as XaritaIkon, MapPin, Search } from 'lucide-react';
import { t } from '../../i18n/til';
import TileMap from '../../components/yuk/TileMap';
import ManzilTakliflari from '../../components/logistika/ManzilTakliflari';
import { useGoogleXarita } from '../../lib/xarita/google';
import { HUDUDLAR } from '../../lib/hudud';
import { GEO_PROVAYDER, UZ_MARKAZ, UZ_ZOOM, type ManzilNatija, type Nuqta } from '../../lib/yuk-tashish/geo';
import { qurilmaJoy, rozilikYoz } from '../../lib/logistika/qurilma-joy';
import type { QidiruvJoyi as Joy } from '../../lib/yuk-tashish/yuk-topish';

const MAYDON = 'dz-maydon';

export function QidiruvJoyi({ joy, onJoy }: { joy: Joy | null; onJoy: (j: Joy) => void }) {
  const [ochiq, setOchiq] = useState(joy == null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const [matn, setMatn] = useState('');
  const [natija, setNatija] = useState<ManzilNatija[] | null>(null);
  const [xarita, setXarita] = useState(false);
  const google = useGoogleXarita() === 'tayyor';
  const [surilgan, setSurilgan] = useState<Nuqta | null>(null);
  const tanla = (j: Joy) => { setXato(null); setNatija(null); setMatn(''); setXarita(false); setOchiq(false); onJoy(j); };
  const hozirgi = async () => {
    setBand(true); setXato(null);
    /* Tugmani bosish — ruxsat: joy faqat yukni topish uchun, shu paytda so'raladi. */
    rozilikYoz('ha');
    const q = await qurilmaJoy();
    setBand(false);
    if (!q) { setXato(t('Telefon joylashuvni bermadi. Viloyatni tanlang yoki joy nomini yozing.')); return; }
    tanla({ nom: t('Hozir turgan joyim'), p: { lat: q.lat, lng: q.lng }, manba: 'qurilma' });
  };
  const qidir = async () => {
    if (google || matn.trim().length < 3) return; // Google takliflari yozayotganda chiqadi
    setBand(true); setXato(null);
    try { setNatija(await GEO_PROVAYDER.qidir(matn)); } catch { setNatija([]); }
    setBand(false);
  };
  if (!ochiq && joy) {
    return (
      <div className="dz-karta flex items-center gap-3 !py-2" data-testid="qidiruv-joyi">
        <span className="dz-avatar"><MapPin aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="dz-izoh block">{t('Qayerdan')}</span><b className="block break-words text-[16px] font-semibold leading-[21px]">{joy.nom}</b></span>
        <button type="button" className="dz-havola shrink-0" onClick={() => setOchiq(true)}>{t('O‘zgartirish')}</button>
      </div>
    );
  }
  return (
    <section className="dz-karta dz-chiq flex flex-col gap-3" aria-label={t('Qayerdan yuk qidiramiz?')}>
      <h2 className="dz-sarlavha">{t('Qayerdan yuk qidiramiz?')}</h2>
      <button type="button" className="dz-btn dz-btn--keng dz-btn--asosiy" disabled={band} onClick={() => void hozirgi()}><LocateFixed aria-hidden="true" />{band ? t('Aniqlanmoqda…') : t('Hozir turgan joyim')}</button>
      {xato && <p role="alert" className="m-0 text-[14px]">{xato}</p>}
      <select className={MAYDON} aria-label={t('Viloyatni tanlang')} value="" onChange={(e) => { const h = HUDUDLAR.find((x) => x.kalit === e.target.value); if (h) tanla({ nom: t(h.nom), p: { lat: h.lat, lng: h.lng }, manba: 'nom' }); }}>
        <option value="">{t('Viloyatni tanlang')}</option>{HUDUDLAR.map((h) => <option key={h.kalit} value={h.kalit}>{t(h.nom)}</option>)}
      </select>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void qidir(); }}>
        <input type="search" className={MAYDON} aria-label={t('Shahar, tuman yoki joy nomi')} placeholder={t('Shahar, tuman yoki joy nomi')} value={matn} onChange={(e) => { setMatn(e.target.value); setNatija(null); }} />
        <button type="submit" className="dz-btn dz-btn--doira" aria-label={t('Qidirish')} disabled={band || matn.trim().length < 3}><Search size={20} aria-hidden="true" /></button>
      </form>
      {google && <ManzilTakliflari matn={matn} onJoy={(p) => { setSurilgan(p); setXarita(true); }} />}
      {surilgan && xarita && <p className="m-0 text-[13px] text-text-mute">{t('Joyni xaritada bosib belgilang.')}</p>}
      {natija != null && (natija.length === 0 ? <p className="m-0 text-[13px] text-text-mute">{t('Topilmadi. Joyni xaritadan ko‘rsating.')}</p>
        : natija.map((n, i) => <button key={i} type="button" className="dz-btn dz-btn--kichik !justify-start !text-left" onClick={() => tanla({ nom: n.nom, p: { lat: n.lat, lng: n.lng }, manba: 'nom' })}>{n.nom}</button>))}
      {!xarita ? <button type="button" className="dz-havola self-start" onClick={() => setXarita(true)}><XaritaIkon size={18} aria-hidden="true" />{t('Xaritadan ko‘rsatish')}</button>
        : <TileMap markaz={surilgan ?? joy?.p ?? UZ_MARKAZ} zoom={surilgan ? 14 : joy ? 9 : UZ_ZOOM} yorliq={t('Joyni belgilash xaritasi')} balandlik={260} onTanla={(p) => tanla({ nom: t('Xaritada belgilangan joy'), p, manba: 'xarita' })} />}
      {joy && <button type="button" className="dz-havola dz-havola--sokin self-start" onClick={() => setOchiq(false)}>{t('Bekor qilish')}</button>}
    </section>
  );
}
