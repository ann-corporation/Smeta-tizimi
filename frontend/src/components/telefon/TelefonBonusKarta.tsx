/**
 * «Telefonni tasdiqlang → {n} token oling» (egasi 2026-12-15: bepul bonus faqat tasdiqlangan noyob telefon bilan).
 * Ro'yxatdan keyin «Bugun» da, faqat bonus hali berilmagan va telefon tasdiqlanmagan foydalanuvchiga. Telegram Gateway: kod Telegramga keladi (SMS yo'q).
 * Telegram bo'lmasa yoki funksiya yoqilmagan bo'lsa — mavjud muqobil: Akkaunt markazi (Telegram bot kontakti bilan kirish usulini ulash).
 * Bonus berish/rad etish qarori bazada (20270212004950); bu yerda faqat holat va kod kiritish. Akkaunt bonussiz ham ishlayveradi.
 */
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Loader2, Send } from 'lucide-react';
import { t } from '../../i18n/til';
import { telefonHolat, telefonKodTasdiq, telefonKodYubor, type TelefonHolat } from '../../api/telefon-tasdiq';

const XATO: Record<string, string> = {
  TELEFON_NOTOGRI: 'Telefon raqami noto‘g‘ri (+998 …).',
  TELEFON_BAND: 'Bu raqam boshqa hisobda. Boshqa raqam yoki usulni tanlang.',
  ALLAQACHON_TASDIQLANGAN: 'Bu raqam allaqachon tasdiqlangan.',
  LIMIT_IP: 'Juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring.',
  LIMIT_TELEFON: 'Bu raqamga bugun ko‘p kod yuborilgan. Ertaga urinib ko‘ring.',
  LIMIT_HISOB: 'Bugun juda ko‘p urinish. Ertaga urinib ko‘ring.',
  LIMIT_KUNLIK: 'Bugungi kodlar limiti tugadi. Ertaga urinib ko‘ring yoki boshqa usulni tanlang.',
  LIMIT_URINISH: 'Kod urinishlari tugadi. Yangi kod so‘rang.',
  TOPILMADI: 'Faol kod so‘rovi yo‘q. Yangi kod so‘rang.',
  MUDDAT_OTGAN: 'Kod muddati tugadi. Yangi kod so‘rang.',
  KOD_XATO: 'Kod noto‘g‘ri.',
  KOD_NOTOGRI: 'Kod 4–8 ta raqam.',
  TELEGRAM_YOQ: 'Bu raqamga Telegramda kod yuborib bo‘lmadi. Boshqa usulni tanlang.',
};
const xatoMatni = (code: string) => t(XATO[code] ?? 'Bajarilmadi. Keyinroq urinib ko‘ring.');

export function TelefonBonusKarta() {
  const [h, setH] = useState<TelefonHolat | null>(null);
  const [qadam, setQadam] = useState<'telefon' | 'kod' | 'tayyor'>('telefon');
  const [tel, setTel] = useState('+998');
  const [kod, setKod] = useState('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const [natija, setNatija] = useState('');
  const [yopildi, setYopildi] = useState(false);
  useEffect(() => {
    let tirik = true;
    void telefonHolat().then((x) => { if (tirik) setH(x); }).catch(() => undefined);
    return () => { tirik = false; };
  }, []);
  if (yopildi || !h || (h.bonus !== 'kutmoqda' && qadam !== 'tayyor')) return null;

  const yubor = async () => {
    setBand(true); setXato('');
    const r = await telefonKodYubor(tel.replace(/[\s()-]/g, ''));
    setBand(false);
    if (r.ok) setQadam('kod'); else setXato(xatoMatni(r.code));
  };
  const tasdiq = async () => {
    setBand(true); setXato('');
    const r = await telefonKodTasdiq(kod.trim());
    setBand(false);
    if (!r.ok) { setXato(xatoMatni(r.code)); return; }
    setNatija(r.bonus === 'berilgan' || r.bonus === 'berildi' ? t('Telefon tasdiqlandi. {n} token hisobingizga qo‘shildi.', { n: h.miqdor }) : t('Telefon tasdiqlandi.'));
    setQadam('tayyor');
  };

  return (
    <section className="fz-card mb-3 max-w-3xl" aria-label={t('Telefonni tasdiqlang')} data-testid="telefon-bonus-karta">
      <div className="px-3 py-3">
        <p className="m-0 flex items-center gap-2 text-[13px]"><Send size={16} aria-hidden="true" className="shrink-0 text-accent" />
          <b>{t('Telefonni tasdiqlang → {n} token oling', { n: h.miqdor })}</b></p>
        {qadam === 'tayyor' && <p role="status" className="mt-2 text-[12px] text-emerald-400">{natija}</p>}
        {qadam !== 'tayyor' && !h.yoqilgan && (
          <p className="mt-2 text-[12px] text-text-dim" data-testid="telefon-muqobil">
            {t('Telegram orqali tasdiqlash hozir yoqilmagan. Telefonni Telegram bot orqali ulang:')}{' '}
            <NavLink to="/admin/akkaunt" className="text-accent underline">{t('Akkaunt markazi')}</NavLink>
          </p>
        )}
        {qadam === 'telefon' && h.yoqilgan && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" aria-label={t('Telefon raqami')} placeholder="+998 90 123 45 67" className="w-52 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void yubor()}>
              {band && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {t('Telegramga kod yuborish')}
            </button>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => setYopildi(true)}>{t('Keyinroq')}</button>
            <p className="m-0 basis-full text-[11px] text-text-mute">{t('Kod Telegramga keladi (SMS emas). Telegram bo‘lmasa, Akkaunt markazidagi boshqa usulni tanlang.')}</p>
          </div>
        )}
        {qadam === 'kod' && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input value={kod} onChange={(e) => setKod(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" aria-label={t('Telegramdagi kod')} className="w-36 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm tracking-widest" />
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || kod.length < 4} onClick={() => void tasdiq()}>
              {band && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {t('Tasdiqlash')}
            </button>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => { setQadam('telefon'); setKod(''); setXato(''); }}>{t('Raqamni o‘zgartirish')}</button>
          </div>
        )}
        {xato && <p role="alert" className="mt-2 text-[12px] text-rose-300">{xato}</p>}
      </div>
    </section>
  );
}
