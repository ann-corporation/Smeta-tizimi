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

const TUGMA = 'flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-border px-3 text-[15px] font-semibold disabled:opacity-50 [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0';
const MAYDON = 'h-12 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-[16px]';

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
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-1" data-testid="qidiruv-joyi">
        <span className="flex min-w-0 items-center gap-2 text-[15px]"><MapPin size={18} className="shrink-0 text-accent" aria-hidden="true" /><span className="min-w-0 break-words">{t('Qayerdan')}: <b>{joy.nom}</b></span></span>
        <button type="button" className="min-h-[44px] shrink-0 text-[13px] text-accent underline" onClick={() => setOchiq(true)}>{t('O‘zgartirish')}</button>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-accent p-3" aria-label={t('Qayerdan yuk qidiramiz?')}>
      <h2 className="m-0 text-[17px] font-semibold">{t('Qayerdan yuk qidiramiz?')}</h2>
      <button type="button" className={`${TUGMA} bg-accent text-white`} disabled={band} onClick={() => void hozirgi()}><LocateFixed aria-hidden="true" />{band ? t('Aniqlanmoqda…') : t('Hozir turgan joyim')}</button>
      {xato && <p role="alert" className="m-0 text-[14px]">{xato}</p>}
      <select className={MAYDON} aria-label={t('Viloyatni tanlang')} value="" onChange={(e) => { const h = HUDUDLAR.find((x) => x.kalit === e.target.value); if (h) tanla({ nom: t(h.nom), p: { lat: h.lat, lng: h.lng }, manba: 'nom' }); }}>
        <option value="">{t('Viloyatni tanlang')}</option>{HUDUDLAR.map((h) => <option key={h.kalit} value={h.kalit}>{t(h.nom)}</option>)}
      </select>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void qidir(); }}>
        <input type="search" className={MAYDON} aria-label={t('Shahar, tuman yoki joy nomi')} placeholder={t('Shahar, tuman yoki joy nomi')} value={matn} onChange={(e) => { setMatn(e.target.value); setNatija(null); }} />
        <button type="submit" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border disabled:opacity-50" aria-label={t('Qidirish')} disabled={band || matn.trim().length < 3}><Search size={20} aria-hidden="true" /></button>
      </form>
      {google && <ManzilTakliflari matn={matn} onJoy={(p) => { setSurilgan(p); setXarita(true); }} />}
      {surilgan && xarita && <p className="m-0 text-[13px] text-text-mute">{t('Joyni xaritada bosib belgilang.')}</p>}
      {natija != null && (natija.length === 0 ? <p className="m-0 text-[13px] text-text-mute">{t('Topilmadi. Joyni xaritadan ko‘rsating.')}</p>
        : natija.map((n, i) => <button key={i} type="button" className="min-h-[44px] rounded-lg border border-border px-3 text-left text-[14px]" onClick={() => tanla({ nom: n.nom, p: { lat: n.lat, lng: n.lng }, manba: 'nom' })}>{n.nom}</button>))}
      {!xarita ? <button type="button" className="flex min-h-[44px] items-center gap-2 self-start text-[14px] text-accent underline" onClick={() => setXarita(true)}><XaritaIkon size={18} aria-hidden="true" />{t('Xaritadan ko‘rsatish')}</button>
        : <TileMap markaz={surilgan ?? joy?.p ?? UZ_MARKAZ} zoom={surilgan ? 14 : joy ? 9 : UZ_ZOOM} yorliq={t('Joyni belgilash xaritasi')} balandlik={260} onTanla={(p) => tanla({ nom: t('Xaritada belgilangan joy'), p, manba: 'xarita' })} />}
      {joy && <button type="button" className="min-h-[44px] self-start text-[13px] text-text-mute underline" onClick={() => setOchiq(false)}>{t('Bekor qilish')}</button>}
    </section>
  );
}
