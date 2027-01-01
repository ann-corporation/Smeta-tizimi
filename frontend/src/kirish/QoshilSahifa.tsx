/**
 * /qoshil/:kod — taklif havolasi («Telegram modeli», egasi 2026-10-22). Odam havolani ochadi va avval kim, qaysi lavozimga
 * chaqirganini ko'radi (20270304150000), so'ng:
 *  • kirgan bo'lsa — «Qo'shilish» tugmasi, tasdiqsiz qo'shiladi va o'sha ish joyining bosh sahifasi ochiladi;
 *  • kirmagan bo'lsa — kod eslab qolinadi (sessionStorage), kirish/ro'yxatdan o'tishdan keyin shu sahifaga qaytadi.
 * O'lik havola kodi unutiladi: aks holda odam har kirishda shu sahifaga qaytaverardi.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Link2, Loader2 } from 'lucide-react';
import { ishJoyiXato, qoshil } from '../api/t2-ish-joyi';
import { t } from '../i18n/til';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';
import { MAVJUD_FOYDALANUVCHI_KIRISH } from '../lib/nav/boshSahifa';
import { qoshilganJoygaOt } from '../lib/taklif/yangi-azo';
import { OlikTaklif, TaklifKimdan, olikmi, useTaklifKimdan } from './TaklifKimdan';
import { QOSHIL_KALIT as KALIT, kodniEslab, kodniTozala as tozala, kodniUnut, kutilayotganTaklifKodi } from './kutilayotgan-kod';
export { kutilayotganTaklifKodi };

export default function QoshilSahifa() {
  const { kod: xom = '' } = useParams();
  const kod = tozala(decodeURIComponent(xom));
  const navigate = useNavigate();
  const [holat, setHolat] = useState<'tekshir' | 'kirish' | 'tayyor' | 'band' | 'xato' | 'ok'>('tekshir');
  const [xabar, setXabar] = useState('');
  const [xatoKodi, setXatoKodi] = useState<string | null>(null);
  const uid = useRef<number | null>(null);
  const kimdan = useTaklifKimdan('havola', kod);

  useEffect(() => {
    let tirik = true;
    const kirmagan = () => { if (tirik) { kodniEslab(KALIT, kod); setHolat('kirish'); } };
    fetch('/api/sessiya').then(async (r) => {
      if (!r.ok) { kirmagan(); return; }
      const s = await r.json().catch(() => null) as { foydalanuvchi_id?: unknown } | null;
      uid.current = typeof s?.foydalanuvchi_id === 'number' ? s.foydalanuvchi_id : null;
      if (tirik) setHolat('tayyor');
    }).catch(kirmagan);
    return () => { tirik = false; };
  }, [kod]);

  const olikKod = xatoKodi ?? (kimdan.holat === 'olik' ? kimdan.code : null);
  /* Kirmagan odamda kodni 'kirish' holati yozadi — o'lik bo'lsa shundan KEYIN o'chiriladi (holat bog'liqligi shart). */
  useEffect(() => { if (olikKod) kodniUnut(KALIT); }, [olikKod, holat]);

  async function bos() {
    setHolat('band'); setXabar('');
    const r = await qoshil(kod);
    if (!r.ok) {
      if (olikmi(r.code)) setXatoKodi(r.code!); else setXabar(t(ishJoyiXato(r)));
      setHolat('xato'); return;
    }
    kodniUnut(KALIT);
    setXabar(`${r.mavjud ? t('Siz allaqachon a’zosiz') : t('Qo‘shildingiz')}: ${r.nom ?? ''}`);
    setHolat('ok');
    const kid = r.kompaniya_id;
    setTimeout(() => qoshilganJoygaOt(uid.current, kid), 900);
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-4">
      <div className="karta w-full max-w-md space-y-3 p-6 text-center">
        <Link2 className="mx-auto text-accent" size={28} />
        <h1 className="text-lg font-semibold text-text">{t('Ish joyiga taklif')}</h1>
        {olikKod && holat !== 'ok' ? <OlikTaklif code={olikKod} onKeyingi={() => navigate(holat === 'kirish' ? '/' : MAVJUD_FOYDALANUVCHI_KIRISH)} tugma={holat === 'kirish' ? t('Bosh sahifaga o‘tish') : t('Ish joyimga o‘tish')} /> : <>
          {kimdan.holat === 'bor' ? <TaklifKimdan tur="havola" kompaniya={kimdan.kompaniya} rol={kimdan.rol} /> : <p className="font-mono text-sm text-text-dim">{kod || '—'}</p>}
          {holat === 'tekshir' && <p className="text-sm text-text-dim"><Loader2 size={14} className="inline animate-spin" /> {t('Tekshirilmoqda…')}</p>}
          {holat === 'kirish' && <>
            <p className="text-sm text-text-dim">{t('Qo‘shilish uchun avval tizimga kiring yoki ro‘yxatdan o‘ting — keyin shu sahifaga qaytasiz.')}</p>
            <button type="button" className="tugma tugma-asosiy w-full" onClick={() => navigate('/', { state: { taklif: kimdan.holat === 'bor' ? kimdan.kompaniya : '' } })}>{t('Kirish / ro‘yxatdan o‘tish')}</button>
          </>}
          {(holat === 'tayyor' || holat === 'band' || holat === 'xato') && <>
            {kimdan.holat !== 'bor' && <p className="text-sm text-text-dim">{t('Taklifni qabul qilsangiz, shu ish joyiga havolada ko‘rsatilgan rol bilan qo‘shilasiz.')}</p>}
            <button type="button" className="tugma tugma-asosiy w-full" disabled={holat === 'band' || !kod} onClick={() => void bos()}>
              {holat === 'band' ? <Loader2 size={14} className="animate-spin" /> : null} {t('Qo‘shilish')}</button>
          </>}
        </>}
        {xabar && <p role={holat === 'xato' ? 'alert' : 'status'} className={holat === 'xato' ? 'text-sm text-danger' : 'text-sm text-ok'}>{xabar}</p>}
      </div>
      <QuraiBelgisi manba="taklif" />
    </div>
  );
}
