import { lazy, Suspense, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useModullar } from '../../api/t2-modul';
import { useTizimRuxsat } from '../../api/t2-tizim-xaritasi';
import { ishJoyiMenyu } from '../../lib/nav/ishJoyiMenyu';
import { menyuQur, menyuYollari, type NavKontekst } from '../../lib/nav/navFiltr';
import { SAHIFALAR } from '../../lib/reestr/sahifa';
import { ISH_JOYI_META } from '../../lib/reestr/ishJoyi';
import { bugunEkrani, rolTugmalari } from '../../lib/reestr/tomonProfil';
import { amalRoyxati } from '../../lib/reestr/amal-motor';
import { amalIshga } from '../../lib/reestr/amal-mavzu';
import { IJROCHILAR } from '../../lib/reestr/amal-ijro';
import { t } from '../../i18n/til';
import { useIshStoli } from '../../api/t2-ish-stoli';
import IshStoli from '../components/IshStoli';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { MenKimmanIxcham } from '../components/MenKimmanIxcham';
import { TelefonBonusKarta } from '../../components/telefon/TelefonBonusKarta';
import { BirinchiQadamlar } from '../../components/modullarim/BirinchiQadamlar';
import { KeyingiQadamQatori } from '../components/KeyingiQadamQatori';

/* Usta/brigadir: telefon ekrani (bitta «Bugun»: /admin/bugun) — alohida yo'l emas, shu qobiq ichida. */
const UstaBugun = lazy(() => import('./UstaBugun'));
const DarvozaUyi = lazy(() => import('../darvoza/DarvozaUyi'));
const IshchiBugun = lazy(() => import('../darvoza/IshchiBugun'));
const HseBugun = lazy(() => import('../darvoza/HseBugun'));
const ROL_EKRANI = { usta: UstaBugun, geodezist: lazy(() => import('../quruvchi/GeodezistUyi')), qorovul: DarvozaUyi, ishchi: IshchiBugun, hse: HseBugun, haydovchi: lazy(() => import('../yuk-tashish/HaydovchiSahifa')),
  bosh_muhandis: lazy(() => import('../idora/BoshMuhandisBugun')), smetachi: lazy(() => import('../idora/SmetachiBugun')),
  kassir: lazy(() => import('../idora/KassirBugun')), mexanik: lazy(() => import('../idora/MexanikBugun')) } as const;

/** «Bugun» tugmalari soni: rol profilidan 4–6 ta (profil kamroq bersa — ko'rinadigan sahifalardan to'ldiriladi). */
const MIN_TUGMA = 4;
const MAX_TUGMA = 6;

/**
 * «BUGUN» — rol bosh sahifasi (ekotizim V2, 2-qadam). Katta tugmalar rol profilidan (lib/reestr/tomonProfil.ts ROL_PROFILLARI),
 * faqat foydalanuvchiga ko'rinadigan sahifalar (navFiltr bilan bir xil filtr). Pastda — 7 ish joyiga tezkor o'tish va qidiruv.
 */
export default function Bugun() {
  const k = useKompaniya();
  const ekran = bugunEkrani(k.joriy?.rol, k.joriy?.permissions, !!k.superadmin);
  if (ekran !== 'tugmalar') { const Ekran = ROL_EKRANI[ekran]; return <Suspense fallback={<div className="p-6 text-text-dim">{t('Yuklanmoqda...')}</div>}><Ekran /></Suspense>; }
  return <BugunTugmalar />;
}

function BugunTugmalar() {
  const k = useKompaniya();
  const modullar = useModullar(k.globalRejim ? null : k.joriy?.id).data;
  const tizimRuxsat = useTizimRuxsat(true);
  const rol = k.superadmin ? 'superadmin' : (k.joriy?.rol ?? '');
  const navK: NavKontekst = { superadmin: !!k.superadmin, rol, permissions: k.joriy?.permissions, modullar, tizimXaritasi: tizimRuxsat.data?.ruxsat === true, ilova: 'hammasi' };
  const korinadi = new Set(menyuYollari(menyuQur(navK)));
  const tanlangan = rolTugmalari(rol === 'superadmin' ? 'admin' : rol)
    .map((kalit) => SAHIFALAR.find((s) => s.kalit === kalit))
    .filter((s): s is NonNullable<typeof s> => !!s && korinadi.has(s.yol) && s.yol !== '/admin/bugun');
  const tugmalar = tanlangan.slice(0, MAX_TUGMA);
  if (tugmalar.length < MIN_TUGMA) {
    for (const s of SAHIFALAR.slice().sort((a, b) => a.tartib - b.tartib)) {
      if (tugmalar.length >= MIN_TUGMA) break;
      if (s.yol !== '/admin/bugun' && s.holat === 'tayyor' && !s.qoshimcha && korinadi.has(s.yol) && !tugmalar.includes(s)) tugmalar.push(s);
    }
  }
  /* Tezkor amallar: AMAL REESTRIDAN (Jarvis bilan bir xil), faqat ijrochisi bor va foydalanuvchi bajara oladiganlar. */
  const tezkor = amalRoyxati({ permissions: k.joriy?.permissions ?? null, superadmin: !!k.superadmin, rol }).filter((a) => IJROCHILAR[a.kalit]).slice(0, 4);
  const ishJoylari = ishJoyiMenyu(navK).filter((b) => b.id !== 'bugun');
  /* Server-driven ish stoli: javob kelsa rol bo'limlari shundan chiziladi; kelmasa (offline/eski server) — yuqoridagi lokal ko'rinish. */
  const [kabinet, setKabinet] = useState<string | null>(null);
  const ish = useIshStoli(k.joriy?.id ?? null, kabinet);
  const qidiruv = <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('palitra:och'))} className="fz-btn" title={t('Sahifa, amal, obyekt, shartnoma yoki hujjat izlash…')}>
    <Search size={14} aria-hidden="true" /><span>{t('Qidirish')}</span></button>;

  return (
    // UX audit №10/№15: umumiy Sahifa karkasi (sarlavha, tavsif, amal) va IshJoylarim bilan bir xil konteyner eni.
    <Sahifa sarlavha="Bugun" tavsif="Kunlik ishlaringiz — bir bosishda." amallar={qidiruv}>
    <div className="mx-auto w-full max-w-6xl pt-1" data-testid="bugun">
      <TelefonBonusKarta />
      <MenKimmanIxcham />
      <BirinchiQadamlar className="mt-4" />
      <KeyingiQadamQatori className="mt-4" />
      {ish ? <IshStoli d={ish} onKabinet={setKabinet} /> : (
      <>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" role="list" aria-label={t('Asosiy ishlar')}>
        {tugmalar.map((s) => (
          <NavLink key={s.kalit} to={s.yol} role="listitem" className="karta flex min-h-[88px] flex-col justify-between p-4 transition-colors hover:border-accent">
            <span className="text-[16px] font-semibold text-text">{t(s.nom)}</span>
            <span className="text-[12px] text-text-dim">{t(ISH_JOYI_META[s.ishJoyi].nom)}</span>
          </NavLink>
        ))}
        {tugmalar.length === 0 && <p className="text-sm text-text-dim">{t('Hozircha sizga ochiq sahifa yo‘q.')}</p>}
      </div>

      {tezkor.length > 0 && (
        <div className="mt-5" data-testid="bugun-amallar">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[.06em] text-text-mute">{t('Amallar')}</div>
          <div className="flex flex-wrap gap-2">{tezkor.map((a) => <button key={a.kalit} type="button" onClick={() => amalIshga(a)} className="rounded-md border border-border px-3 py-2 text-sm text-text hover:border-accent">{t(a.nom ?? a.kalit)}</button>)}</div>
        </div>
      )}
      </>
      )}

      {/* Keng ekranda ish joylari yon menyuda turadi — takrorlanmaydi; telefon/planshetda tezkor o'tish sifatida qoladi. */}
      {ishJoylari.length > 0 && (
        <div className="mt-6 lg:hidden">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[.06em] text-text-mute">{t('Ish joylari')}</div>
          <div className="flex flex-wrap gap-2">
            {ishJoylari.map((b) => (
              <NavLink key={b.id} to={(b.bandlar[0] ?? b.yana[0]).yol} title={t(b.tavsif)} className="rounded-md border border-border px-3 py-2 text-sm text-text hover:border-accent">{t(b.nom)}</NavLink>
            ))}
          </div>
        </div>
      )}
    </div>
    </Sahifa>
  );
}