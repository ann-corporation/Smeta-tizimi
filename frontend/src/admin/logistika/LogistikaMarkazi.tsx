/**
 * LOGISTIKA — alohida bo'lim (docs/LOGISTIKA.md): har rol o'z muhitiga kiradi. Doska (logist) · Yuk buyurtma (prorab, ta'minotchi) · Haydovchi · Tashuvchi · Joylar.
 * Mavjud oqim va sahifalar shu yerga yig'ilgan, parallel oqim yo'q. Eski havolalar ishlaydi: ?id= (yuk), ?chaqirish=1 (buyurtma), ?yangi=1 (e'lon), ?royxat=1 (jadval).
 * Birinchi muhit: ta'minot huquqi bor — Doska, yo'q — Haydovchi; oxirgi tanlov eslab qolinadi.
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
const eslangan = (): Muhit | null => { try { const v = localStorage.getItem(KALIT) as Muhit | null; return v && MUHITLAR.includes(v) ? v : null; } catch { return null; } };

/** Qaysi muhit: havola > oxirgi tanlov > rol. Ta'minot huquqi yo'q odamga doska, buyurtma va joylar ochilmaydi. */
export function muhitTanla(p: URLSearchParams, taminot: boolean, oxirgi: Muhit | null, yetkazuvchi = false): Muhit {
  const ochiq = (m: Muhit | null): m is Muhit => m != null && MUHITLAR.includes(m) && (m === 'jonatma' ? yetkazuvchi : taminot || m === 'haydovchi' || m === 'tashuvchi');
  if (p.get('chaqirish') === '1' && taminot) return 'buyurtma';
  const m = p.get('m') as Muhit | null;
  if (ochiq(m)) return m;
  /* Material yetkazuvchi haydovchi emas: unga o'z jo'natmalari ochiladi. */
  if (yetkazuvchi) return ochiq(oxirgi) && oxirgi !== 'haydovchi' ? oxirgi : 'jonatma';
  return ochiq(oxirgi) ? oxirgi : taminot ? 'doska' : 'haydovchi';
}

/** Kompaniya o'zini profilida «Yetkazib beruvchi» deb belgilaganmi. */
function useYetkazuvchimi(kid: number | undefined): boolean {
  const [holat, setHolat] = useState<{ kid: number; ha: boolean } | null>(null);
  useEffect(() => {
    if (!kid) return;
    let bekor = false;
    void kompaniyaProfilOl(kid).then((p) => p?.mavqe === 'yetkazuvchi' || p?.mavqe === 'taminotchi').catch(() => false).then((ha) => { if (!bekor) setHolat({ kid, ha }); });
    return () => { bekor = true; };
  }, [kid]);
  return !!kid && holat?.kid === kid && holat.ha;
}

export default function LogistikaMarkazi() {
  const { joriy } = useKompaniya();
  const nk = useNavKontekst();
  const [params, setParams] = useSearchParams();
  const taminot = !!joriy && sahifaKalitKorinadi('yuk-birjasi', nk) != null;
  const yetkazuvchi = useYetkazuvchimi(joriy?.id);
  const muhit = muhitTanla(params, taminot, eslangan(), yetkazuvchi);
  const bolim = params.get('m');
  useEffect(() => { if (bolim && MUHITLAR.includes(bolim as Muhit)) { try { localStorage.setItem(KALIT, bolim); } catch { /* xotira yopiq — rol bo'yicha ochiladi */ } } }, [bolim]);
  const tanla = (m: Muhit) => setParams({ m });
  /* Tashuvchi firma (parkida mashinasi bor) birinchi kirishda mijoz shakliga emas, o‘z uyiga tushadi. Havola yoki oxirgi tanlov bo‘lsa — tegilmaydi. */
  const birinchi = taminot && !yetkazuvchi &&!['m', 'id', 'yangi', 'royxat', 'chaqirish'].some((k) => params.has(k)) && eslangan() == null;
  useEffect(() => {
    if (!birinchi) return;
    let tirik = true;
    void ytPark().then((r) => { if (tirik && r.ok && r.natija.tur === 'firma' && r.natija.mashinalar?.length) setParams({ m: 'tashuvchi' }, { replace: true }); });
    return () => { tirik = false; };
  }, [birinchi]); // eslint-disable-line react-hooks/exhaustive-deps -- faqat birinchi ochilishda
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
      <div className="shrink-0 px-3 pt-2 sm:px-6"><OpsTablar<Muhit> yorliq={t('Logistika muhitlari')} joriy={yukSahifasi ? 'doska' : muhit} onTanla={tanla} tablar={tablar} /></div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto" data-testid="logistika-ichi">
        <Suspense fallback={<p className="p-4 text-[14px] text-text-mute">{t('Yuklanmoqda…')}</p>}>
          {yukSahifasi ? <YukBirjasiSahifa /> : <>
          {muhit === 'jonatma' && joriy && <div className="p-3 sm:px-6"><BuyurtmaKabinet kompaniyaId={joriy.id} kompaniyaNom={joriy.nom} holatlar={['bajarilmoqda', 'tayyor', 'topshirildi']} /></div>}
          {muhit === 'doska' && joriy && <LogistDoska kompaniyaId={joriy.id} onYuk={(id) => setParams({ id: String(id) })} onBuyurtma={() => tanla('buyurtma')} onRoyxat={() => setParams({ royxat: '1' })} />}
          {muhit === 'buyurtma' && <YukChaqirish />}
          {muhit === 'haydovchi' && <HaydovchiSahifa />}
          {muhit === 'tashuvchi' && <Dispetcher />}
          {muhit === 'joylar' && joriy && <JoylarDaftari kompaniyaId={joriy.id} />}
          {muhit === 'tarif' && joriy && <YukTariflari key={joriy.id} kompaniyaId={joriy.id} />}</>}
        </Suspense>
        {!joriy && muhit !== 'haydovchi' && muhit !== 'tashuvchi' && <Sahifa sarlavha="Logistika"><p className="p-4">{t('Kompaniya tanlang.')}</p></Sahifa>}
      </div>
    </div>
  );
}
