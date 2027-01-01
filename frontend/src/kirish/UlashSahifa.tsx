/**
 * /ulash/:kod — obyekt ulashish havolasi (T5 «Telegram modeli», egasi 2026-10-22).
 * Odam havolani ochadi, qaysi ish joyida ko'rishni tanlaydi (odatda shaxsiy) va «Qabul qilish» bosadi.
 * Shundan so'ng obyekt «Zakazchik kabineti» da faqat ko'rish uchun chiqadi. Kirmagan bo'lsa — kirgach shu sahifaga qaytadi.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, Loader2 } from 'lucide-react';
import { ishJoylarim, type IshJoyiKarta } from '../api/t2-ish-joyi';
import { kodBilanQabul } from '../api/t2-tomon';
import { shaxsiyTaminla } from '../api/t2-shaxsiy';
import { t } from '../i18n/til';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';

import { ULASH_KALIT as KALIT, kodniEslab as eslab, kodniTozala as tozala, kodniUnut as unut, kutilayotganUlashKodi } from './kutilayotgan-kod';
export { kutilayotganUlashKodi };
/** Havolani qabul qila oladigan rollar (bazadagi «boshqarish» bilan bir xil). */
const BOSHQARUVCHI = new Set(['superadmin', 'admin', 'boss', 'rahbar', 'director']);

const kodniUnut = () => unut(KALIT);
const kodniEslab = (kod: string) => eslab(KALIT, kod);
const KONTEKST_KALIT = 't2_kompaniya_kontekst';
function ishJoyiniTanla(id: number) {
  try {
    const p = JSON.parse(localStorage.getItem(KONTEKST_KALIT) ?? 'null') as { uid?: unknown } | null;
    if (p && typeof p.uid === 'number') localStorage.setItem(KONTEKST_KALIT, JSON.stringify({ uid: p.uid, id, global: false }));
  } catch { /* ixtiyoriy */ }
}
/** Qabul qila oladigan ish joylari: shaxsiy birinchi. */
export function qabulQilaOladigan(joylar: IshJoyiKarta[]): IshJoyiKarta[] {
  return joylar.filter((j) => BOSHQARUVCHI.has(j.rol)).sort((a, b) => Number(b.turi === 'shaxsiy') - Number(a.turi === 'shaxsiy'));
}

export default function UlashSahifa() {
  const { kod: xom = '' } = useParams();
  const kod = tozala(decodeURIComponent(xom));
  const navigate = useNavigate();
  const [holat, setHolat] = useState<'tekshir' | 'kirish' | 'tayyor' | 'band' | 'xato' | 'ok'>('tekshir');
  const [joylar, setJoylar] = useState<IshJoyiKarta[]>([]);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [xabar, setXabar] = useState('');

  useEffect(() => {
    let tirik = true;
    fetch('/api/sessiya').then(async (r) => {
      if (!tirik) return;
      if (!r.ok) { kodniEslab(kod); setHolat('kirish'); return; }
      try {
        const q = qabulQilaOladigan((await ishJoylarim()).ishJoylari);
        if (!tirik) return;
        setJoylar(q); setTanlangan(q[0]?.kompaniya_id ?? null); setHolat('tayyor');
      } catch (e) { if (tirik) { setXabar(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); setHolat('xato'); } }
    }).catch(() => { if (tirik) { kodniEslab(kod); setHolat('kirish'); } });
    return () => { tirik = false; };
  }, [kod]);

  /* Boshqa kompaniyaning oddiy xodimi (boshqaradigan ish joyi yo'q): shaxsiy ish joyi shu yerda ochiladi va obyekt darhol qabul qilinadi. */
  async function shaxsiyOch() {
    setHolat('band'); setXabar('');
    try {
      const r = await shaxsiyTaminla();
      setTanlangan(r.kompaniya_id);
      setJoylar(qabulQilaOladigan((await ishJoylarim()).ishJoylari));
      await bos(r.kompaniya_id);
    } catch (e) { setXabar(e instanceof Error ? e.message : t('Ma’lumot o‘qilmadi')); setHolat('xato'); }
  }

  async function bos(joy = tanlangan) {
    if (!joy) return;
    setHolat('band');
    const r = await kodBilanQabul(joy, kod);
    if (!r.ok) { kodniUnut(); setXabar(r.error); setHolat('xato'); return; }
    kodniUnut(); ishJoyiniTanla(joy);
    setXabar(`${t('Ulashildi')}: ${r.natija.nom ?? ''}`); setHolat('ok');
    setTimeout(() => navigate('/admin/zakazchik'), 900);
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-4">
      <div className="karta w-full max-w-md space-y-3 p-6 text-center">
        <Eye className="mx-auto text-accent" size={28} />
        <h1 className="text-lg font-semibold text-text">{t('Sizga obyekt ulashildi')}</h1>
        <p className="font-mono text-sm text-text-dim">{kod || '—'}</p>
        {holat === 'tekshir' && <p className="text-sm text-text-dim"><Loader2 size={14} className="inline animate-spin" /> {t('Tekshirilmoqda…')}</p>}
        {holat === 'kirish' && <>
          <p className="text-sm text-text-dim">{t('Ko‘rish uchun avval tizimga kiring yoki ro‘yxatdan o‘ting — keyin shu sahifaga qaytasiz.')}</p>
          <button type="button" className="tugma tugma-asosiy w-full" onClick={() => navigate('/', { state: { taklif: '' } })}>{t('Kirish / ro‘yxatdan o‘tish')}</button>
        </>}
        {(holat === 'tayyor' || holat === 'band' || holat === 'xato') && joylar.length > 0 && <>
          <p className="text-sm text-text-dim">{t('Obyektni faqat ko‘rasiz: holati va sizga ochilgan hujjatlar. Hech narsani o‘zgartirmaysiz.')}</p>
          {joylar.length > 1 && <label className="block text-left text-[12.5px] text-text-dim">{t('Qaysi ish joyida ko‘rasiz')}
            <select className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={tanlangan ?? ''} onChange={(e) => setTanlangan(Number(e.target.value))}>
              {joylar.map((j) => <option key={j.kompaniya_id} value={j.kompaniya_id}>{j.turi === 'shaxsiy' ? '👤 ' : '🏢 '}{j.nom}</option>)}
            </select></label>}
          <button type="button" className="tugma tugma-asosiy w-full" disabled={holat === 'band' || !kod || !tanlangan} onClick={() => void bos()}>
            {holat === 'band' ? <Loader2 size={14} className="animate-spin" /> : null} {t('Qabul qilish')}</button>
        </>}
        {(holat === 'tayyor' || holat === 'band') && !joylar.length && <>
          <p className="text-sm text-text-dim">{t('Obyekt sizning shaxsiy ish joyingizda ochiladi. Hozir ishlayotgan kompaniyangiz buni ko‘rmaydi.')}</p>
          <button type="button" className="tugma tugma-asosiy w-full" disabled={holat === 'band' || !kod} onClick={() => void shaxsiyOch()}>
            {holat === 'band' ? <Loader2 size={14} className="animate-spin" /> : null} {t('Shaxsiy ish joyimda ochish')}</button>
        </>}
        {xabar && <p role={holat === 'xato' ? 'alert' : 'status'} className={holat === 'xato' ? 'text-sm text-rose-400' : 'text-sm text-emerald-400'}>{xabar}</p>}
        {holat === 'xato' && <button type="button" className="tugma w-full" onClick={() => navigate('/admin')}>{t('Ish joyimga o‘tish')}</button>}
      </div>
      <QuraiBelgisi manba="taklif" />
    </div>
  );
}
