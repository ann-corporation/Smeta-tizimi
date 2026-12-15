import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n/til';
import { RozilikKatakchalar } from '../kirish/RozilikKatakchalar';
import { rozilikHolatOl, rozilikQabul, type RozilikHolat } from '../api/rozilik';
import { sessiyaOl } from '../lib/sessiya-holat';
import { tizimdanChiq } from '../umumiy/kontekst/chiqish';

/** Boshqa joylar (masalan, profildagi «Rozilikni qaytarib olish») darvozani qayta tekshirtirish uchun yuboradigan hodisa. */
export const ROZILIK_YANGILA = 'rozilik:yangila';
/** Fokusda holatni qayta o'qishning eng kam oralig'i. */
const FOKUS_MIN_MS = 300_000;

/**
 * Huquqiy rozilik darvozasi (kirgan har foydalanuvchi): joriy hujjat versiyalariga rozilik yo'q bo'lsa - to'sib turuvchi oyna; rozilik berilmaguncha
 * ilova ishlamaydi (orqa fon `inert`). «Rad etaman» - tizimdan chiqish + hisobni o'chirish sahifasiga havola.
 * Holat serverdan (`/api/rozilik`): bu veb, Android/Windows bir xil API; native ekranlar uchun - docs/huquqiy/README.md (keyingi ish).
 * Aniqlab bo'lmasa (kirmagan, server javob bermadi, migratsiya yo'q) - oyna ko'rsatilmaydi (ilovani qulflab qo'ymaydi).
 */
export function RozilikDarvoza({ children }: { children: ReactNode }) {
  const [holat, setHolat] = useState<RozilikHolat>({ holat: "noma'lum" });
  const [tayyor, setTayyor] = useState(false);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const oxirgi = useRef(0);

  const yangila = useCallback(async () => {
    const s = await sessiyaOl();
    if (s.holat !== 'bor') { setHolat({ holat: "noma'lum" }); return; }
    oxirgi.current = Date.now();
    setHolat(await rozilikHolatOl());
  }, []);

  useEffect(() => {
    void yangila();
    const kirdi = () => { void yangila(); };
    const f = () => { if (document.visibilityState === 'visible' && Date.now() - oxirgi.current > FOKUS_MIN_MS) void yangila(); };
    window.addEventListener('qulf:yangila', kirdi);   // kirish tugadi
    window.addEventListener(ROZILIK_YANGILA, kirdi);
    window.addEventListener('focus', f);
    return () => { window.removeEventListener('qulf:yangila', kirdi); window.removeEventListener(ROZILIK_YANGILA, kirdi); window.removeEventListener('focus', f); };
  }, [yangila]);

  const kerak = holat.holat === 'kerak';

  async function qabul() {
    if (!tayyor || band) return;
    setBand(true); setXato('');
    const r = await rozilikQabul();
    setBand(false);
    if (r.ok) { setHolat({ holat: 'tayyor' }); return; }
    setXato(r.code === 'VERSIYA_ESKIRGAN' ? t('Hujjatlar yangilandi. Sahifani qayta yuklang.') : t('Rozilikni saqlab boʻlmadi. Qayta urinib koʻring.'));
  }

  return (
    <>
      <div style={{ display: 'contents' }} {...(kerak ? ({ inert: '' } as object) : {})}>{children}</div>
      {kerak && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="rozilik-sarlavha" data-testid="rozilik-darvoza">
          <div className="fz-card max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto p-5">
            <h2 id="rozilik-sarlavha" className="text-[16px] font-semibold text-text">{t('Davom etish uchun hujjatlarni qabul qiling')}</h2>
            <p className="text-[13px] text-text-dim">{t('Shartlar va shaxsga doir ma\'lumotlar siyosati yangilandi (yoki hali qabul qilinmagan). Matnlarni oʻqib chiqing va uchala katakchani belgilang.')}</p>
            <RozilikKatakchalar onTayyor={setTayyor} className="space-y-2" />
            {xato && <p role="alert" className="text-[13px] text-danger">{xato}</p>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || band} onClick={() => void qabul()} data-testid="rozilik-davom">{band ? t('Saqlanmoqda…') : t('Qabul qilaman va davom etaman')}</button>
              <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void tizimdanChiq()} data-testid="rozilik-rad">{t('Rad etaman')}</button>
            </div>
            <p className="text-[12px] text-text-mute">{t('«Rad etaman» — tizimdan chiqasiz. Hisob va ma\'lumotlarni oʻchirish uchun:')} <a className="underline" href="/hisobni-ochirish">{t('hisobni oʻchirish')}</a></p>
          </div>
        </div>
      )}
    </>
  );
}
