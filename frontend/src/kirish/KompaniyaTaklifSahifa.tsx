/**
 * /kompaniya-taklif/:kod — tashqi kompaniya taklifini qabul qilish ekrani (KOMPANIYA-ONBOARDING-20261203).
 * Kirmagan odam ham kim va kim sifatida chaqirganini ko'radi, kirgach shu sahifaga o'zi qaytadi. Taklif oldindan ko'rsatiladi; «Kompaniyani ochish» yangi kompaniya yaratadi (o'zi boss)
 * va shartnoma tomoni avtomatik ulanadi. INN mavjud kompaniyaga to'g'ri kelsa — faqat o'sha kompaniya boshqaruvchisi ulay oladi,
 * qolgan hollarda superadmin ko'rigi. Yakka texnik nazoratchi (kompaniyasi yo'q) o'z shaxsiy ish joyi bilan STIRsiz qabul qiladi. Taklif qiluvchi kompaniyada hech qanday huquq berilmaydi.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Building2, Loader2 } from 'lucide-react';
import { ishJoylarim, type IshJoyiKarta } from '../api/t2-ish-joyi';
import { taklifKorish, taklifQabul, type TaklifKoruv } from '../api/t2-kompaniya-taklif';
import { joriyIshJoyiQoy } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';
import { taklifRolNomi } from '../admin/components/taklif-rollari';
import { TaklifDoirasi } from './TaklifDoirasi';
import { OlikTaklif, TaklifKimdan, useTaklifKimdan } from './TaklifKimdan';
import { KOMPANIYA_TAKLIF_KALIT as KALIT, kodniEslab, kodniTozala as tozala, kodniUnut } from './kutilayotgan-kod';

const BOSHQARUVCHI = new Set(['superadmin', 'admin', 'boss', 'rahbar', 'director']);
/** Texnik nazoratchi taklifi, unda STIR oldindan ko'rsatilmagan: shaxsiy ish joyi bilan STIRsiz qabul mumkin (server `_t2_yakka_texnadzor_mi_v1`). */
const stirsizTaklif = (x: TaklifKoruv) => x.qabul_rol.trim().toLowerCase() === 'texnadzor' && !x.qabul_inn;
const eslab = (kod: string) => kodniEslab(KALIT, kod);   // kirgach KirishSahifa shu havolaga o'zi qaytaradi (kutilayotganYol)
const unut = () => kodniUnut(KALIT);

export default function KompaniyaTaklifSahifa() {
  const { kod: xom = '' } = useParams();
  const kod = tozala(decodeURIComponent(xom));
  const navigate = useNavigate();
  const [holat, setHolat] = useState<'tekshir' | 'kirish' | 'tayyor' | 'band' | 'xato' | 'ok' | 'ko_rik'>('tekshir');
  const [taklif, setTaklif] = useState<TaklifKoruv | null>(null);
  const [joylar, setJoylar] = useState<IshJoyiKarta[]>([]);
  const [rejim, setRejim] = useState<'yangi' | 'mavjud'>('yangi');
  const [mavjud, setMavjud] = useState<number | null>(null);
  const [nom, setNom] = useState('');
  const [inn, setInn] = useState('');
  const [telefon, setTelefon] = useState('');
  const [xabar, setXabar] = useState('');
  /** Server shu joy uchun ham STIR so'radi (baza hali yangilanmagan) — maydon qaytariladi. */
  const [stirSoraldi, setStirSoraldi] = useState(false);
  const uid = useRef<number | null>(null);
  const kimdan = useTaklifKimdan('kompaniya', kod);
  /* Taklif ochilmadi (muddati o'tgan / bekor / ishlatilgan): kod unutiladi va chiqish yo'li beriladi, aks holda har kirishda shu yerga qaytariladi. */
  const olik = kimdan.holat === 'olik' && !taklif ? kimdan.code : null;
  const ochilmadi = holat === 'xato' && !taklif;
  useEffect(() => { if (olik || ochilmadi) kodniUnut(KALIT); }, [olik, ochilmadi, holat]);

  useEffect(() => {
    let tirik = true;
    fetch('/api/sessiya').then(async (r) => {
      if (!tirik) return;
      if (!r.ok) { eslab(kod); setHolat('kirish'); return; }
      const s = await r.json().catch(() => null) as { foydalanuvchi_id?: unknown } | null;
      uid.current = typeof s?.foydalanuvchi_id === 'number' ? s.foydalanuvchi_id : null;
      const k = await taklifKorish(kod);
      if (!tirik) return;
      if (!k.ok) { setXabar(k.error); setHolat('xato'); return; }
      setTaklif(k.natija); setNom(k.natija.qabul_nom ?? ''); setInn(k.natija.qabul_inn ?? '');
      try {
        const q = (await ishJoylarim()).ishJoylari.filter((j) => BOSHQARUVCHI.has(j.rol));
        if (tirik) {
          setJoylar(q); setMavjud(q[0]?.kompaniya_id ?? null);
          // Faqat shaxsiy ish joyi bor nazoratchi: kompaniya ochish (STIR) emas, darrov o'zi bilan ulash.
          if (stirsizTaklif(k.natija) && q.length > 0 && q.every((j) => j.turi === 'shaxsiy')) setRejim('mavjud');
        }
      } catch { /* ixtiyoriy */ }
      setHolat('tayyor');
    }).catch(() => { if (tirik) { eslab(kod); setHolat('kirish'); } });
    return () => { tirik = false; };
  }, [kod]);

  const yakka = !!taklif && stirsizTaklif(taklif) && rejim === 'mavjud' && joylar.find((j) => j.kompaniya_id === mavjud)?.turi === 'shaxsiy';
  const stirKerak = !yakka || stirSoraldi;

  async function bos() {
    setHolat('band');
    const r = await taklifQabul(kod, rejim === 'mavjud' ? { rejim, mavjud_kompaniya_id: mavjud ?? undefined, ...(stirKerak ? { inn } : {}) } : { rejim, nom, inn, telefon });
    if (!r.ok) { if (r.code === 'INN_KERAK') setStirSoraldi(true); setXabar(r.error); setHolat('xato'); return; }
    unut();
    if (r.natija.holat === 'tekshiruvda') { setXabar(t('Taklif qabul qilindi. Kompaniya platforma administratori tekshiruvidan so‘ng ochiladi.')); setHolat('ko_rik'); return; }
    setXabar(t('Kompaniya ulandi')); setHolat('ok');
    // Yangi ulangan kompaniya joriy bo'lsin va odam bo'sh sozlamaga emas, o'zidan kutilayotgan ishlarga tushsin.
    const joriy = r.natija.kompaniya_id;
    if (joriy) joriyIshJoyiQoy(uid.current, joriy);
    setTimeout(() => navigate(taklif?.doira ? '/admin/kutilmoqda' : '/admin/kompaniya'), 900);
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-4">
      <div className="karta w-full max-w-md space-y-3 p-6">
        <Building2 className="mx-auto text-accent" size={28} />
        <h1 className="text-center text-lg font-semibold text-text">{t('Kompaniyangizni platformaga ulang')}</h1>
        {olik ? <OlikTaklif code={olik} onKeyingi={() => navigate(holat === 'kirish' ? '/' : '/admin')} tugma={holat === 'kirish' ? t('Bosh sahifaga o‘tish') : t('Ish joyimga o‘tish')} /> : <>
        {holat === 'tekshir' && <p className="text-center text-sm text-text-dim"><Loader2 size={14} className="inline animate-spin" /> {t('Tekshirilmoqda…')}</p>}
        {holat === 'kirish' && <>
          {kimdan.holat === 'bor' && <TaklifKimdan tur="kompaniya" kompaniya={kimdan.kompaniya} rol={kimdan.rol} />}
          <p className="text-center text-sm text-text-dim">{t('Avval tizimga kiring yoki ro‘yxatdan o‘ting. Keyin shu taklif o‘zi qayta ochiladi.')}</p>
          <button type="button" className="tugma tugma-asosiy w-full" onClick={() => navigate('/', { state: { taklif: kimdan.holat === 'bor' ? kimdan.kompaniya : '' } })}>{t('Kirish / ro‘yxatdan o‘tish')}</button>
        </>}
        {taklif && (holat === 'tayyor' || holat === 'band' || holat === 'xato') && <>
          <p className="text-sm text-text-dim">{taklif.taklif_qiluvchi ?? '—'} {t('sizni')} <b>{t(taklifRolNomi(taklif.qabul_rol))}</b> {t('sifatida platformaga taklif qildi.')}</p>
          {taklif.doira && <TaklifDoirasi doira={taklif.doira} />}
          {taklif.ozi_azo && <p className="text-sm text-warn">{t('Siz taklif qiluvchi kompaniya a‘zosisiz — taklifni qabul qila olmaysiz.')}</p>}
          <p className="text-[12px] text-text-mute">{t('Taklif qiluvchi kompaniyada sizga hech qanday huquq berilmaydi; ma‘lumotlari faqat u o‘zi ochganicha ko‘rinadi.')}</p>
          {joylar.length > 0 && <div className="flex gap-3 text-sm">
            <label><input type="radio" checked={rejim === 'yangi'} onChange={() => setRejim('yangi')} /> {t('Yangi kompaniya ochish')}</label>
            <label><input type="radio" checked={rejim === 'mavjud'} onChange={() => setRejim('mavjud')} /> {t('Mavjud kompaniyamga ulash')}</label>
          </div>}
          {rejim === 'yangi' ? <>
            <label className="block text-[12.5px] text-text-dim">{t('Kompaniya nomi')}
              <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={200} /></label>
            <label className="block text-[12.5px] text-text-dim">{t('Telefon (ixtiyoriy)')}
              <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={telefon} onChange={(e) => setTelefon(e.target.value)} maxLength={40} /></label>
          </> : <label className="block text-[12.5px] text-text-dim">{t('Qaysi kompaniya')}
            <select className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={mavjud ?? ''} onChange={(e) => setMavjud(Number(e.target.value))}>
              {joylar.map((j) => <option key={j.kompaniya_id} value={j.kompaniya_id}>{j.nom}</option>)}</select></label>}
          {yakka && !stirSoraldi && <p className="text-[12.5px] text-text-dim">{t('Shaxsiy ish joyingiz bilan ulanasiz — kompaniya va STIR kerak emas.')}</p>}
          {stirKerak && <label className="block text-[12.5px] text-text-dim">{t('STIR (INN)')}
            <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" inputMode="numeric" value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 9))} /></label>}
          <button type="button" className="tugma tugma-asosiy w-full" disabled={holat === 'band' || taklif.ozi_azo || (stirKerak && inn.length !== 9) || (rejim === 'yangi' && nom.trim().length < 2)} onClick={() => void bos()}>
            {holat === 'band' ? <Loader2 size={14} className="animate-spin" /> : null} {rejim === 'yangi' ? t('Kompaniyani ochish') : t('Ulash')}</button>
        </>}
        {xabar && <p role={holat === 'xato' ? 'alert' : 'status'} className={holat === 'xato' ? 'text-sm text-rose-400' : 'text-sm text-emerald-400'}>{xabar}</p>}
        {(ochilmadi || holat === 'ko_rik') && <button type="button" className="tugma w-full" onClick={() => navigate('/admin')}>{t('Ish joyimga o‘tish')}</button>}
        </>}
      </div>
      <QuraiBelgisi manba="taklif" />
    </div>
  );
}
