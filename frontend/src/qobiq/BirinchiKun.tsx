/**
 * TAKLIF QILINGAN ODAMNING BIRINCHI KUNI: Bosh'da bitta karta — qayerga qo'shildingiz, bu yerda nima qilasiz va birinchi ish tugmasi.
 * Direktorga chizilmaydi (unda «Birinchi qadamlar» bor). Belgi taklif qabul qilinganda qo'yiladi (lib/taklif/yangi-azo), 14 kun yoki «Tushundim» gacha.
 * Obyekt kerak bo'lgan ishda obyekt yo'q bo'lsa — bo'sh sahifaga yuborilmaydi: kim nima qilishi kerakligi aytiladi.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { ROLE_LABELS } from '../lib/company-authorization/permission-labels';
import { rolTugmalari } from '../lib/reestr/tomonProfil';
import { BIRINCHI_ISHLAR } from '../lib/taklif/birinchi-ish';
import { yangiAzoYop, yangiAzomi } from '../lib/taklif/yangi-azo';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { obyektOchaOladi, sahifaKalitKorinadi } from './reestr';
import { t } from '../i18n/til';

/** Lavozimning birinchi ishi; o'z sahifasi yopiq bo'lsa — rol tugmalaridan birinchi ko'rinadigani (yo'q sahifaga havola berilmaydi). */
export function birinchiIsh(nk: NavKontekst): { yol: string; nom: string } | null {
  const b = Object.prototype.hasOwnProperty.call(BIRINCHI_ISHLAR, nk.rol) ? BIRINCHI_ISHLAR[nk.rol] : undefined;
  const s = b ? sahifaKalitKorinadi(b.ish.sahifa, nk) : null;
  if (b && s) return { yol: s.qobiqYol + (b.ish.qidiruv ?? ''), nom: b.ish.tugma };
  for (const k of rolTugmalari(nk.rol)) { const x = sahifaKalitKorinadi(k, nk); if (x) return { yol: x.qobiqYol, nom: x.nom }; }
  return null;
}

/** Karta kerakmi: shu odam shu ish joyiga taklif bilan yaqinda qo'shilgan, direktor yoki superadmin emas. */
export function useBirinchiKun(): { kerak: boolean; yop: () => void } {
  const k = useKompaniya();
  const uid = k.foydalanuvchi?.id ?? null, kid = k.globalRejim ? null : k.joriy?.id ?? null;
  const [yopilgan, setYopilgan] = useState<number | null>(null);
  return {
    kerak: kid != null && yopilgan !== kid && !k.superadmin && !k.joriy?.is_director && yangiAzomi(uid, kid),
    yop: () => { if (uid != null && kid != null) { yangiAzoYop(uid, kid); setYopilgan(kid); } },
  };
}

const TUGMA = 'inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-[15px] font-semibold text-white hover:opacity-90';

export function BirinchiKun({ nk, obyektBor, onYop, className = '' }: { nk: NavKontekst; obyektBor: boolean; onYop: () => void; className?: string }) {
  const k = useKompaniya();
  const b = Object.prototype.hasOwnProperty.call(BIRINCHI_ISHLAR, nk.rol) ? BIRINCHI_ISHLAR[nk.rol] : undefined;
  const ish = birinchiIsh(nk);
  const obyektYoq = !!b?.obyektKerak && !obyektBor;
  const ochadi = obyektYoq && obyektOchaOladi(nk);
  /* Bitta tugma: obyekt kerak va yo'q bo'lsa — ocha oladigan odam ochadi, qolganlar rahbarga yozadi; aks holda lavozimning birinchi ishi. */
  const tugma = ochadi ? { yol: '/q/a/obyektlar?yangi=1', nom: 'Obyekt ochish' } : obyektYoq ? { yol: '/q/bosh?yangi=1', nom: 'Rahbarga yozish' } : ish;
  return (
    <section className={`rounded-xl border border-accent/40 bg-accent/5 p-4 ${className}`} data-testid="birinchi-kun" aria-label={t('Birinchi kuningiz')}>
      <h2 className="text-[17px] font-semibold">{t('Xush kelibsiz!')} {k.joriy?.nom}</h2>
      <p className="mt-1 text-[15px] text-text-dim">{t('Lavozimingiz')}: <b className="text-text">{t(ROLE_LABELS[nk.rol] ?? nk.rol)}</b>. {b ? t(b.vazifa) : t('Quyidagi bo‘limlar sizga ochiq.')}</p>
      {obyektYoq && <p className="mt-2 text-[15px]" data-testid="birinchi-kun-obyekt">{ochadi
        ? t('Hali obyekt yo‘q. Obyekt oching va smetasini yuklang, keyin ish shu yerdan davom etadi.')
        : t('Hali sizga obyekt ochilmagan. Buni rahbaringiz qiladi: obyekt ochiladi yoki sizga biriktiriladi, keyin shu yerda ko‘rinadi.')}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {tugma && <Link to={tugma.yol} className={TUGMA} data-testid="birinchi-kun-ish">{t(tugma.nom)}<ArrowRight size={16} aria-hidden="true" /></Link>}
        <button type="button" className="text-[15px] text-text-dim underline" onClick={onYop}>{t('Tushundim')}</button>
      </div>
    </section>
  );
}
