/**
 * «Telefonni tasdiqlang → {n} token oling» (egasi 2026-12-15: bepul bonus faqat tasdiqlangan noyob telefon bilan).
 * Bonus ushlangan (kutmoqda) foydalanuvchiga «Bugun» va sinov kartasida ko'rinadi. Yo'llar (faqat serverda YOQILGANLARI ko'rsatiladi, o'lik tugma yo'q):
 *   • Telegram Gateway: telefon kiritiladi, kod Telegramga keladi (TELEGRAM_GATEWAY_TOKEN bo'lsa);
 *   • Telegram bot: botda «Raqamimni yuborish» (KIRISH_TELEGRAM_YOQILGAN + bot bo'lsa) — Gateway'siz, bepul;
 *   • ikkalasi ham o'chiq bo'lsa: halol xabar (bonus usul yoqilgach beriladi; hisob bonussiz ishlayveradi).
 * Bonus berish/rad etish qarori bazada (20270212004950); bu yerda faqat holat va tasdiqlash. Balans 0 bo'lishi sababi shu yerda aytiladi.
 */
import { useEffect, useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { BIRLASHTIRISH_YOLI } from '../../kirish/RaqamBand';
import { t } from '../../i18n/til';
import { telefonHolat, telefonKodTasdiq, telefonKodYubor, telegramBoshla, telegramHolat, type BonusHolat, type TelefonHolat } from '../../api/telefon-tasdiq';
import { bonusKorinish } from '../../lib/sinov-bonus-xabar';

const XATO: Record<string, string> = {
  TELEFON_NOTOGRI: 'Telefon raqami noto‘g‘ri (+998 …).',
  TELEFON_BAND: 'Bu raqam boshqa hisobda. Boshqa raqam yoki usulni tanlang.',
  TELEFON_BOSHQA: 'Hisobingizda boshqa tasdiqlangan telefon bor.',
  ALLAQACHON_TASDIQLANGAN: 'Bu raqam allaqachon tasdiqlangan.',
  LIMIT_IP: 'Juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring.',
  LIMIT_TELEFON: 'Bu raqamga bugun ko‘p kod yuborilgan. Ertaga urinib ko‘ring.',
  LIMIT_HISOB: 'Bugun juda ko‘p urinish. Ertaga urinib ko‘ring.',
  LIMIT_KUNLIK: 'Bugungi kodlar limiti tugadi. Ertaga urinib ko‘ring yoki boshqa usulni tanlang.',
  LIMIT_URINISH: 'Kod urinishlari tugadi. Yangi kod so‘rang.',
  LIMIT: 'Juda ko‘p urinish. Birozdan keyin urinib ko‘ring.',
  TOPILMADI: 'Faol kod so‘rovi yo‘q. Yangi kod so‘rang.',
  MUDDAT_OTGAN: 'Kod muddati tugadi. Yangi kod so‘rang.',
  MUDDATI_OTGAN: 'Muddat tugadi. Qaytadan boshlang.',
  KOD_XATO: 'Kod noto‘g‘ri.',
  KOD_NOTOGRI: 'Kod 4–8 ta raqam.',
  TELEGRAM_YOQ: 'Bu raqamga Telegramda kod yuborib bo‘lmadi. Boshqa usulni tanlang.',
  YOQILMAGAN: 'Telegram orqali tasdiqlash hozir yoqilmagan.',
};
const xatoMatni = (code: string) => t(XATO[code] ?? 'Bajarilmadi. Keyinroq urinib ko‘ring.');
const TG_SOROV_MS = 2500;

export function TelefonBonusKarta() {
  const [h, setH] = useState<TelefonHolat | null>(null);
  const [qadam, setQadam] = useState<'telefon' | 'kod' | 'tayyor'>('telefon');
  const [tel, setTel] = useState('+998');
  const [kod, setKod] = useState('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const [raqamBand, setRaqamBand] = useState(false);
  const [natija, setNatija] = useState('');
  const [yopildi, setYopildi] = useState(false);
  const [tg, setTg] = useState<{ nonce: string; sir: string; belgi: string; havola: string } | null>(null);
  const tgTugadi = useRef(false);
  useEffect(() => {
    let tirik = true;
    void telefonHolat().then((x) => { if (tirik) setH(x); }).catch(() => undefined);
    return () => { tirik = false; };
  }, []);

  const tayyor = (bonus: BonusHolat | string | undefined, miqdor: number) => {
    setNatija(bonus === 'berilgan' || bonus === 'berildi' ? t('Telefon tasdiqlandi. {n} token hisobingizga qo‘shildi.', { n: miqdor })
      : bonus === 'rad' ? t('Telefon tasdiqlandi, lekin bu raqam bilan bonus avval olingan. Hisobingiz bonussiz ishlayveradi.')
        : t('Telefon tasdiqlandi.'));
    setQadam('tayyor');
  };

  /* Telegram bot yo'li: brauzer serverdan tasdiq kelguncha so'raydi (5 daqiqa muddat serverda). */
  useEffect(() => {
    if (!tg || !h) return undefined;
    tgTugadi.current = false;
    const id = window.setInterval(async () => {
      const r = await telegramHolat(tg.nonce, tg.sir);
      if (tgTugadi.current) return;
      if (r.ok && r.holat === 'tayyor') { tgTugadi.current = true; setTg(null); tayyor(r.bonus, h.miqdor); return; }
      if (!r.ok && r.code !== 'TARMOQ' && !r.code.startsWith('HTTP_5')) { tgTugadi.current = true; setTg(null); setXato(xatoMatni(r.code)); setRaqamBand(r.code === 'TELEFON_BAND'); }
    }, TG_SOROV_MS);
    return () => { tgTugadi.current = true; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tg]);

  if (yopildi || !h) return null;
  const ushlangan = bonusKorinish(h) === 'kutmoqda';
  if (!ushlangan && qadam !== 'tayyor') return null;

  const yubor = async () => {
    setBand(true); setXato(''); setRaqamBand(false);
    const r = await telefonKodYubor(tel.replace(/[\s()-]/g, ''));
    setBand(false);
    if (r.ok) setQadam('kod'); else { setXato(xatoMatni(r.code)); setRaqamBand(r.code === 'TELEFON_BAND'); }
  };
  const tasdiq = async () => {
    setBand(true); setXato(''); setRaqamBand(false);
    const r = await telefonKodTasdiq(kod.trim());
    setBand(false);
    if (!r.ok) { setXato(xatoMatni(r.code)); setRaqamBand(r.code === 'TELEFON_BAND'); return; }
    tayyor(r.bonus, h.miqdor);
  };
  const tgBoshla = async () => {
    setBand(true); setXato(''); setRaqamBand(false);
    const r = await telegramBoshla();
    setBand(false);
    if (r.ok) setTg({ nonce: r.nonce, sir: r.sir, belgi: r.belgi, havola: r.havola }); else setXato(xatoMatni(r.code));
  };

  const yollarYoq = !h.yoqilgan && !h.telegramYoqilgan;
  return (
    <section className="fz-card mb-3 max-w-3xl" aria-label={t('Telefonni tasdiqlang')} data-testid="telefon-bonus-karta">
      <div className="px-3 py-3">
        <p className="m-0 flex items-center gap-2 text-[13px]"><Send size={16} aria-hidden="true" className="shrink-0 text-accent" />
          <b>{t('Telefonni tasdiqlang → {n} token oling', { n: h.miqdor })}</b></p>
        {qadam !== 'tayyor' && <p className="mt-1 text-[12px] text-text-dim" data-testid="telefon-bonus-sabab">{t('{n} token telefon raqamingiz tasdiqlangach hisobingizga tushadi. Shu paytgacha balans 0 bo‘ladi — bu xato emas.', { n: h.miqdor })}</p>}
        {qadam === 'tayyor' && <p role="status" className="mt-2 text-[12px] text-emerald-400">{natija}</p>}
        {qadam !== 'tayyor' && yollarYoq && (
          <p role="status" className="mt-2 text-[12px] text-text-dim" data-testid="telefon-yol-yoq">
            {t('Telefonni tasdiqlash usuli hozircha yoqilmagan, shuning uchun bonusni hozir olib bo‘lmaydi. Usul yoqilgach shu yerda ko‘rinadi. Hisobingiz bonussiz ishlayveradi.')}
          </p>
        )}
        {qadam === 'telefon' && h.yoqilgan && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" aria-label={t('Telefon raqami')} placeholder="+998 90 123 45 67" className="w-52 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void yubor()}>
              {band && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {t('Telegramga kod yuborish')}
            </button>
            <p className="m-0 basis-full text-[11px] text-text-mute">{t('Kod Telegramga keladi (SMS emas).')}</p>
          </div>
        )}
        {qadam !== 'tayyor' && h.telegramYoqilgan && !tg && qadam !== 'kod' && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className={`fz-btn fz-btn--sm ${h.yoqilgan ? 'fz-btn--ghost' : 'fz-btn--primary'}`} disabled={band} onClick={() => void tgBoshla()} data-testid="telefon-tg-boshla">
              {band && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {t('Telegram botida tasdiqlash')}
            </button>
            <p className="m-0 basis-full text-[11px] text-text-mute">{t('Botda «Raqamimni yuborish» tugmasini bosasiz — kod kiritish shart emas.')}</p>
          </div>
        )}
        {tg && (
          <div className="mt-2 flex flex-col gap-2" role="status" aria-live="polite" data-testid="telefon-tg-kutish">
            <p className="m-0 text-[12px] text-text-dim">{t('Telegramda botni oching, moslik raqamini solishtiring va «Raqamimni yuborish» tugmasini bosing:')} <strong data-testid="telefon-tg-belgi">{tg.belgi}</strong></p>
            <a className="fz-btn fz-btn--sm fz-btn--primary self-start" href={tg.havola} target="_blank" rel="noreferrer noopener"><Send size={14} aria-hidden="true" />{t('Telegramni ochish')}</a>
            <p className="m-0 text-[12px] text-text-dim">{t('Tasdiq kutilmoqda… (5 daqiqa)')}</p>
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
        {qadam !== 'tayyor' && !yollarYoq && <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost mt-2" onClick={() => setYopildi(true)}>{t('Keyinroq')}</button>}
        {xato && <p role="alert" className="mt-2 text-[12px] text-rose-300">{xato}</p>}
        {raqamBand && <div className="mt-2 text-[12px]" data-testid="raqam-band">
          <p className="m-0 text-text-dim">{t('Raqam sizniki bo‘lsa, eski akkauntingiz bor. Uni shu akkauntga qo‘shing: baho, tarix va kompaniyalaringiz birga qoladi.')}</p>
          <a className="fz-btn fz-btn--sm fz-btn--primary mt-2" href={BIRLASHTIRISH_YOLI}>{t('Bu mening raqamim')}</a>
        </div>}
      </div>
    </section>
  );
}
