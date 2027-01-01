/**
 * LOGISTIKA — alohida bo'lim (docs/LOGISTIKA.md): har rol o'z muhitiga kiradi. Doska (logist) · Yuk buyurtma (prorab, ta'minotchi) · Haydovchi · Tashuvchi · Joylar.
 * Mavjud oqim va sahifalar shu yerga yig'ilgan, parallel oqim yo'q. Eski havolalar ishlaydi: ?id= (yuk), ?chaqirish=1 (buyurtma), ?yangi=1 (e'lon), ?royxat=1 (jadval).
 * Birinchi muhit: rol bo'yicha (useLogistikaRoli) — yetkazuvchi: jo'natmalari, tashuvchi firma: o'z ish joyi, boshqasi: ta'minot huquqi bor — Doska, yo'q — Haydovchi.
 * Oxirgi tanlov har rol uchun ALOHIDA eslanadi: buyurtmachi paytida qolgan tanlov tashuvchini «Yuk buyurtma»ga qamab qo'ymaydi.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { kompaniyaProfilOl } from '../../api/kompaniya-profil-yuklovchi';
import { BuyurtmaKabinet } from '../../components/buyurtma/BuyurtmaKabinet';
import { ytPark } from '../../api/t2-yuk-tashish';
import { useSearchParams } from 'react-router-dom';
import { Building2, LayoutDashboard, MapPin, Package, Tag, Truck } from 'lucide-react';
import { t } from '../../i18n/til';
import { OpsTablar } from '../../components/kompaniya-ops/OpsUi';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { sahifaKalitKorinadi } from '../../qobiq/reestr';
import { useNavKontekst } from '../../qobiq/useNavKontekst';

const LogistDoska = lazy(() => import('./LogistDoska'));
const JoylarDaftari = lazy(() => import('./JoylarDaftari'));
const YukChaqirish = lazy(() => import('../yuk-tashish/YukChaqirish'));
const HaydovchiSahifa = lazy(() => import('../yuk-tashish/HaydovchiSahifa'));
const Dispetcher = lazy(() => import('../yuk-tashish/Dispetcher'));
const YukTariflari = lazy(() => import('../yuk-tashish/YukTariflari'));
const YukBirjasiSahifa = lazy(() => import('../yuk-birjasi/YukBirjasiSahifa'));

export const MUHITLAR = ['doska', 'buyurtma', 'haydovchi', 'tashuvchi', 'joylar', 'tarif', 'jonatma'] as const;
export type Muhit = (typeof MUHITLAR)[number];
const KALIT = 'logistika:muhit';
export type LogistikaRol = 'yetkazuvchi' | 'tashuvchi';
const kalit = (rol: LogistikaRol | null) => (rol === 'tashuvchi' ? `${KALIT}:tashuvchi` : KALIT);
const eslangan = (rol: LogistikaRol | null = null): Muhit | null => { try { const v = localStorage.getItem(kalit(rol)) as Muhit | null; return v && MUHITLAR.includes(v) ? v : null; } catch { return null; } };

/** Qaysi muhit: havola > oxirgi tanlov > rol. Ta'minot huquqi yo'q odamga doska, buyurtma va joylar ochilmaydi. */
export function muhitTanla(p: URLSearchParams, taminot: boolean, oxirgi: Muhit | null, yetkazuvchi = false, tashuvchi = false): Muhit {
  const ochiq = (m: Muhit | null): m is Muhit => m != null && MUHITLAR.includes(m) && (m === 'jonatma' ? yetkazuvchi : taminot || m === 'haydovchi' || m === 'tashuvchi');
  if (p.get('chaqirish') === '1' && taminot) return 'buyurtma';
  const m = p.get('m') as Muhit | null;
  if (ochiq(m)) return m;
  /* Material yetkazuvchi haydovchi emas: unga o'z jo'natmalari ochiladi. */
  if (yetkazuvchi) return ochiq(oxirgi) && oxirgi !== 'haydovchi' ? oxirgi : 'jonatma';
  return ochiq(oxirgi) ? oxirgi : tashuvchi ? 'tashuvchi' : taminot ? 'doska' : 'haydovchi';
}

/**
 * Kompaniyaning logistikadagi roli — bitta joyda. Yetkazuvchi: kompaniya profilidagi mavqe. Tashuvchi: profilda bunday mavqe YO'Q (server ro'yxatida ham),
 * shuning uchun dalil — tashuvchi firma profili va parkida mashina, yoki faqat dispetcherlik huquqi (ta'minotsiz). `null` — aniqlanmadi, taxmin qilinmaydi.
 */
export function useLogistikaRoli(kid: number | undefined, dispetcher: boolean): { rol: LogistikaRol | null; aniq: boolean } {
  const [holat, setHolat] = useState<{ kid: number; rol: LogistikaRol | null } | null>(null);
  useEffect(() => {
    if (!kid) return;
    let bekor = false;
    const mavqe = kompaniyaProfilOl(kid).then((p) => p?.mavqe === 'yetkazuvchi' || p?.mavqe === 'taminotchi').catch(() => false);
    const park = Promise.resolve(ytPark()).then((r) => !!r?.ok && r.natija.tur === 'firma' && !!r.natija.mashinalar?.length).catch(() => false);
    void Promise.all([mavqe, park]).then(([yet, tash]) => { if (!bekor) setHolat({ kid, rol: yet ? 'yetkazuvchi' : tash || dispetcher ? 'tashuvchi' : null }); });
    return () => { bekor = true; };
  }, [kid, dispetcher]);
  const joriy = !!kid && holat?.kid === kid;
  return { rol: joriy ? holat.rol : null, aniq: joriy };
}

export default function LogistikaMarkazi() {
  const { joriy } = useKompaniya();
  const nk = useNavKontekst();
  const [params, setParams] = useSearchParams();
  const taminot = !!joriy && sahifaKalitKorinadi('yuk-birjasi', nk) != null;
  const { rol, aniq } = useLogistikaRoli(joriy?.id, !taminot && !!joriy?.permissions?.includes('logistics.dispatch'));
  const yetkazuvchi = rol === 'yetkazuvchi';
  const muhit = muhitTanla(params, taminot, eslangan(rol), yetkazuvchi, rol === 'tashuvchi');
  const bolim = params.get('m');
  useEffect(() => { if (bolim && MUHITLAR.includes(bolim as Muhit)) { try { localStorage.setItem(kalit(rol), bolim); } catch { /* xotira yopiq — rol bo'yicha ochiladi */ } } }, [bolim, rol]);
  const tanla = (m: Muhit) => setParams({ m });
  /* Rol aniqlanmadi va odam hali hech narsa tanlamagan: tashuvchi o'z ish joyini bir bosishda topadi (kompaniya profilida tashuvchi mavqesi yo'q). */
  const soralsin = aniq && rol == null && taminot && eslangan() == null && !['m', 'id', 'yangi', 'royxat', 'chaqirish'].some((k) => params.has(k));
  /* Rol aniqlanguncha begona muhit chaqnab, keyin almashib qolmasin. Oldin tanlangan yoki havoladagi muhit kutmaydi. */
  const rolKutiladi = !!joriy && !aniq && (eslangan() == null || eslangan('tashuvchi') != null) && !['m', 'id', 'yangi', 'royxat', 'chaqirish'].some((k) => params.has(k));
  const ochiqMuhit = rolKutiladi ? null : muhit;
  /* Mavjud yuk sahifasi (tafsilot, takliflar, e'lon formasi, jadval) — o'z holicha, Doska muhiti ichida. */
  const yukSahifasi = taminot && (!!params.get('id') || params.get('yangi') === '1' || params.get('royxat') === '1');
  const tablar = [
    ...(yetkazuvchi ? [{ id: 'jonatma' as const, nom: t('Jo‘natmalarim'), ikon: <Package /> }] : []),
    ...(taminot ? [{ id: 'doska' as const, nom: t('Doska'), ikon: <LayoutDashboard /> }, { id: 'buyurtma' as const, nom: t('Yuk buyurtma'), ikon: <Package /> }] : []),
    { id: 'haydovchi' as const, nom: t('Reyslarim'), ikon: <Truck /> }, { id: 'tashuvchi' as const, nom: t('Tashuvchi'), ikon: <Building2 /> },
    ...(taminot ? [{ id: 'joylar' as const, nom: t('Joylar'), ikon: <MapPin /> }, { id: 'tarif' as const, nom: t('Tariflar'), ikon: <Tag /> }] : []),
  ];
  return (
    /* O‘z aylantirish qutisi: yangi qobiqda main overflow-hidden, shuning uchun sahifa g‘ildirak bilan aylanmas, maydonga yozganda esa tablar ekrandan chiqib qaytmas edi. */
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-testid="logistika-markazi">
      <div className="shrink-0 px-3 pt-2 sm:px-6"><OpsTablar<Muhit> yorliq={t('Logistika muhitlari')} joriy={yukSahifasi ? 'doska' : muhit} onTanla={tanla} tablar={tablar} />
        {soralsin && <p className="dz-izoh m-0 pt-2" data-testid="tashuvchi-taklif">{t('Yuk tashiysizmi, mashinalaringiz bormi?')} <button type="button" className="dz-havola" onClick={() => tanla('tashuvchi')}>{t('Tashuvchi ish joyini ochish')}</button></p>}</div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto" data-testid="logistika-ichi">
        <Suspense fallback={<p className="p-4 text-[14px] text-text-mute">{t('Yuklanmoqda…')}</p>}>
          {yukSahifasi ? <YukBirjasiSahifa /> : <>
          {rolKutiladi && <p className="p-4 text-[14px] text-text-mute" role="status">{t('Yuklanmoqda…')}</p>}
          {ochiqMuhit === 'jonatma' && joriy && <div className="p-3 sm:px-6"><BuyurtmaKabinet kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} holatlar={['bajarilmoqda', 'tayyor', 'topshirildi']} /></div>}
          {ochiqMuhit === 'doska' && joriy && <LogistDoska kompaniyaId={joriy.id} onYuk={(id) => setParams({ id: String(id) })} onBuyurtma={() => tanla('buyurtma')} onRoyxat={() => setParams({ royxat: '1' })} />}
          {ochiqMuhit === 'buyurtma' && <YukChaqirish />}
          {ochiqMuhit === 'haydovchi' && <HaydovchiSahifa />}
          {ochiqMuhit === 'tashuvchi' && <Dispetcher />}
          {ochiqMuhit === 'joylar' && joriy && <JoylarDaftari kompaniyaId={joriy.id} />}
          {ochiqMuhit === 'tarif' && joriy && <YukTariflari key={joriy.id} kompaniyaId={joriy.id} />}</>}
        </Suspense>
        {!joriy && muhit !== 'haydovchi' && muhit !== 'tashuvchi' && <Sahifa sarlavha="Logistika"><p className="p-4">{t('Kompaniya tanlang.')}</p></Sahifa>}
      </div>
    </div>
  );
}
