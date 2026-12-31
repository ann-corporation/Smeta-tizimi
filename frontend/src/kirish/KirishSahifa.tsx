import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Lock, User, ArrowRight, Phone, Send, Mail } from 'lucide-react';
import { toast } from '../umumiy/ui/Toast';
import GoogleKirish, { type GoogleNatija } from './GoogleKirish';
import { EmailKodKirish, type EmailKirishNatija } from './EmailKodKirish';
import { TelegramKirish, type TelegramNatija } from './TelegramKirish';
import { RozilikKatakchalar } from './RozilikKatakchalar';
import { IlovaTugmalari } from '../components/public-entry/IlovaTugmalari';
import { ilovaWebViewmi, brauzerdaKirishBoshla } from './IlovaKirish';
import { telefonNiqob } from '../lib/telefon-niqob';
import { t } from '../i18n/til';
import { PublicEntry } from '../components/public-entry/PublicEntry';
import { BONUS_TOKEN, sonFormat } from '../components/public-entry/narxlar';
import { telefonHolat } from '../api/telefon-tasdiq';
import { xushKelibsizMatni } from '../lib/sinov-bonus-xabar';
import { kutilayotganYol } from './kutilayotgan-kod';
import { MAVJUD_FOYDALANUVCHI_KIRISH } from '../lib/nav/boshSahifa';
import { holatdanQaytish, qaytishOlibTozalash, qaytishSaqla } from '../lib/nav/qaytish';
import { sessiyaOl } from '../lib/sessiya-holat';

/** Yangi hisobdan keyin xabar: bonus FAQAT haqiqatan berilgan bo'lsa «sovg'a» (aks holda telefon tasdig'i kerakligi aytiladi); holat o'qilmasa hech narsa va'da qilinmaydi. */
async function xushKelibsiz(): Promise<void> {
  const h = await telefonHolat().catch(() => null);
  toast(xushKelibsizMatni(h), 'ok');
}

/** Intro: sessiya javobi shuncha kutiladi, so'ng kirish tugmalari ko'rsatiladi. */
export const SESSIYA_SKELET_MAX_MS = 3000;

/** Yuk tashish niyati bilan kelgan odam (/yuk sahifasidan): qurilish haqidagi matn emas, o'z yo'li ko'rsatiladi va kirish shakli darhol ochiladi. */
const yukNiyati = (n: string | null | undefined): 'haydovchi' | 'yuk' | null => (n?.startsWith('/admin/haydovchi') ? 'haydovchi' : n?.startsWith('/admin/yuk-chaqirish') ? 'yuk' : null);

export default function KirishSahifa() {
  const [isLogin, setIsLogin] = useState(true);
  /* Huquqiy rozilik: ro'yxat usullari uchala katakcha belgilanmaguncha yopiq (lib/huquqiy/rozilik-yuk). */
  const [rozilikTayyor, setRozilikTayyor] = useState(false);

  // Login form state
  const [login, setLogin] = useState('');
  const [parol, setParol] = useState('');
  const [parolKor, setParolKor] = useState(false);
  
  /* Login-parol bilan kirish — ikkinchi darajali usul (asosiysi: email kod va Google). */
  const [usul, setUsul] = useState<'email' | 'parol' | 'telegram'>('email');
  const parolOchiq = usul === 'parol';
  /* Telegram tugmasi FAQAT server yoqqanda (KIRISH_TELEGRAM_YOQILGAN + bot sozlangan) ko'rinadi — o'chiqligida chalg'itmaydi. */
  const [tgYoqilgan, setTgYoqilgan] = useState(false);
  useEffect(() => {
    let tirik = true;
    try { void fetch('/api/kirish-telegram').then((r) => r.json()).then((j: { yoqilgan?: boolean }) => { if (tirik && j?.yoqilgan === true) setTgYoqilgan(true); }).catch(() => undefined); } catch { /* tarmoq yo'q */ }
    return () => { tirik = false; };
  }, []);

  /* Ro'yxat: Google tugmasi doim ko'rinadi, ostida Email kod va Telegram teng plitkalar. Yarim qolgan Telegram so'rovi bo'lsa — o'sha ochiladi. */
  const [royxatUsul, setRoyxatUsul] = useState<'email' | 'telegram'>(() => { try { return sessionStorage.getItem('kirish_tg_holat') ? 'telegram' : 'email'; } catch { return 'email'; } });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigateAsl = useNavigate();
  /* Kirishdagi niyat: ommaviy sahifadagi amal tugmasi (`state.qaytish`) — kirgach o'sha ichki manzilga qaytariladi.
     sessionStorage ga ham yoziladi (sahifa qayta yuklansa / kirish boshqa oynadan qaytsa yo'qolmasin). Faqat ichki yo'l (lib/nav/qaytish). */
  const joyHolat = useLocation();
  const niyat = holatdanQaytish(joyHolat.state);
  useEffect(() => { if (niyat) qaytishSaqla(niyat); }, [niyat]);
  const yuk = yukNiyati(niyat);
  /* Faqat /yuk dagi «Haydovchi bo‘lish» yangi hisob shaklini ochadi; seansi tugab qaytgan haydovchiga oddiy kirish shakli qoladi. */
  const yangiHisob = yuk != null && (joyHolat.state as { yangi?: unknown } | null)?.yangi === true;
  /* Taklif havolasidan kelgan odam (state.taklif — chaqirgan kompaniya nomi yoki bo'sh): reklama matni emas, darhol kirish shakli va kirgach nima bo'lishi. */
  const taklifHolat = (joyHolat.state as { taklif?: unknown } | null)?.taklif;
  const [taklifKutmoqda] = useState(() => typeof taklifHolat === 'string' || kutilayotganYol() != null);
  useEffect(() => {
    if (typeof taklifHolat !== 'string') return;
    const id = window.setTimeout(() => document.getElementById('entry-account')?.scrollIntoView?.({ block: 'start' }), 60);
    return () => window.clearTimeout(id);
  }, [taklifHolat]);
  useEffect(() => {
    if (!yangiHisob) return;
    setIsLogin(false);
    const id = window.setTimeout(() => document.getElementById('entry-account')?.scrollIntoView?.({ block: 'start' }), 60);
    return () => window.clearTimeout(id);
  }, [yangiHisob]);
  /* Allaqachon tizimda bo'lgan foydalanuvchi (navigatsiya oqimi): «Tizimga kirish» formaga siljitmaydi — bevosita rol/oxirgi obyekt sahifasiga olib boradi. */
  const [kirgan, setKirgan] = useState(false);
  /* Sessiya javobi kelguncha kirish tugmalari o'rniga neytral skelet (aks holda kirgan odam avval «Tizimga kirish / Hisob ochish»ni ko'rib, keyin almashtirilardi).
     Javob sekin bo'lsa SESSIYA_SKELET_MAX_MS dan so'ng odatiy tugmalar ko'rsatiladi (keyin javob kelsa baribir almashadi). */
  const [sessiyaKutilmoqda, setSessiyaKutilmoqda] = useState(true);
  useEffect(() => {
    let tirik = true;
    const max = window.setTimeout(() => { if (tirik) setSessiyaKutilmoqda(false); }, SESSIYA_SKELET_MAX_MS);
    void sessiyaOl().then((s) => {
      if (!tirik) return;
      setSessiyaKutilmoqda(false);
      if (s.holat !== 'bor') return;
      setKirgan(true);
      /* Allaqachon kirgan odam amal tugmasini bosgan (niyat shu o'tishda kelgan) — formani ko'rsatmay o'sha manzilga. */
      if (niyat) { qaytishOlibTozalash(); navigateAsl(niyat, { replace: true }); }
    }).catch(() => { if (tirik) setSessiyaKutilmoqda(false); });
    return () => { tirik = false; window.clearTimeout(max); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat birinchi ochilishda: niyat shu o'tishning holatidan olinadi
  }, []);
  /* «Telegram modeli» (2026-10-22): taklif havolasidan kelgan odam kirgach/ro'yxatdan o'tgach o'sha havolaga qaytadi.
     Ustuvorlik: taklif/ulash havolasi (kutilayotganYol) → kirishdagi niyat (qaytish) → sukut manzil. Niyat bir marta ishlatiladi. */
  const navigate = (yol: string) => {
    const havola = kutilayotganYol();
    const qaytish = qaytishOlibTozalash() ?? niyat;
    window.dispatchEvent(new Event('qulf:yangila')); // kirish tugadi: ilova qulfi sessiyani yangidan o'qiydi
    navigateAsl(havola ?? qaytish ?? yol);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const r = await fetch('/api/kirish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, parol }),
      });
      const data = await r.json();

      if (data.ok) {
        /* Kompaniya-aware `/admin` indeksi (RolBoshSahifa) JORIY KOMPANIYADAGI effektiv rol bo'yicha bosh sahifani
           tanlaydi — sessiyadagi global rol emas (bir odam A da boss, B da pto bo'lishi mumkin). Taklif/ulash
           havolasi ustuvor (navigate o'rami). */
        navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
      } else {
        setError(data.xato || 'Xato yuz berdi');
      }
    } catch {
      setError('Tizimga ulanish amalga oshmadi. Qayta urinib ko‘ring.');
    } finally {
      setLoading(false);
    }
  };

  /* Email kod (egasi 2026-10-26): hisob bo'lmasa server o'zi ochadi — yangi → «Kompaniyangizni oching» (o'zi ochadi, #404), mavjud → rol sahifasi. */
  const emailNatija = (n: EmailKirishNatija) => {
    if (n.yangi) {
      void xushKelibsiz();
      navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
    } else navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
  };

  /* Telegram orqali (telefon kontakti bilan tasdiqlangan): yangi hisob -> «Kompaniyangizni oching», mavjud -> rol sahifasi. */
  const telegramNatija = (n: TelegramNatija) => {
    if (n.yangi) { void xushKelibsiz(); navigate(MAVJUD_FOYDALANUVCHI_KIRISH); }
    else navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
  };

  /* «Bu raqam bilan akkaunt bor»: ikkinchi akkaunt ochilmaydi — mavjudiga telefon+parol (yoki yonidagi email/Google) bilan kiriladi. */
  const mavjudgaKirish = () => { setIsLogin(true); setError(''); setUsul('parol'); };

  const parolMaydoni = useRef<HTMLInputElement>(null);

  /* Google bilan kirish (egasi 2026-10-02): yangi hisob → «Kompaniyangizni oching»; mavjud hisob → odatdagi rol sahifasi. */
  const googleNatija = (n: GoogleNatija) => {
    setLoading(false);
    if (!n.ok) { setError(n.xato); return; }
    if (n.yangi) {
      void xushKelibsiz();
      navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
    } else {
      if (n.ulandi) toast('Google kirish usuli akkauntingizga qo‘shildi.', 'ok');
      navigate(MAVJUD_FOYDALANUVCHI_KIRISH);
    }
  };
  const googleBoshlandi = () => { setError(''); setLoading(true); };


  const field = 'entry-input';
  return (
    <PublicEntry kirgan={kirgan} sessiyaKutilmoqda={sessiyaKutilmoqda && !kirgan} onOpenApp={() => navigate(MAVJUD_FOYDALANUVCHI_KIRISH)} onChooseAuth={(mode) => { setIsLogin(mode === "login"); setError(""); }}>
        <div className="entry-auth">
          {yuk && <p className="entry-auth-note" role="status" data-testid="yuk-niyati"><b>{yuk === 'haydovchi' ? t('Haydovchi bo‘lib kirasiz.') : t('Mashina chaqirish uchun kirasiz.')}</b> {yuk === 'haydovchi' ? t('Hisob ochilgach mashinangizni kiritasiz va yuklar ro‘yxati ochiladi. Kompaniya yoki taklif kodi kerak emas.') : t('Hisob ochilgach yukni belgilaysiz va haydovchilar ko‘radi.')}</p>}
          {!yuk && taklifKutmoqda && <p className="entry-auth-note" role="status" data-testid="taklif-niyati"><b>{typeof taklifHolat === 'string' && taklifHolat ? t('«{nom}» taklifini qabul qilish uchun kiring.', { nom: taklifHolat }) : t('Taklifni qabul qilish uchun kiring.')}</b> {t('Hisobingiz bo‘lmasa, shu yerda ochasiz. Kirgach taklif o‘zi qayta ochiladi.')}</p>}
          <div className="entry-auth-switch">
            <button type="button" aria-pressed={isLogin} onClick={() => { setIsLogin(true); setError(''); }}>
              {isLogin && <motion.span layoutId="entry-auth-pill" className="entry-auth-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span>{t('Kirish')}</span>
            </button>
            <button type="button" aria-pressed={!isLogin} onClick={() => { setIsLogin(false); setError(''); }}>
              {!isLogin && <motion.span layoutId="entry-auth-pill" className="entry-auth-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span>{t("Ro'yxatdan o'tish")}</span>
            </button>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="entry-auth-error-wrap">
                <div className="entry-auth-error" role="alert">{t(error)}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            {isLogin ? (
              <motion.div
                key="login"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="entry-auth-title">{t('Tizimga kirish')}</h2>
                <p className="entry-auth-note">{t('Email yoki Google orqali — parol shart emas. Hisobingiz bo‘lmasa, avtomatik ochiladi.')}</p>
                <p className="entry-auth-foot" data-testid="yangi-hisob-rozilik">{t('Yangi hisob ochilsa, keyingi qadamda shartlar va rozilikni qabul qilasiz.')}</p>

                {/* Uch aniq yo'l (emailsiz kirish, 2026-11-13): telefon+parol | Telegram | email kod (Google — sozlangan bo'lsa, email panelida). */}
                <div className="entry-auth-tiles" role="group" aria-label={t('Kirish usuli')}>
                  {([
                    ['parol', t('Telefon va parol'), <Phone key="p" size={18} aria-hidden="true" />],
                    ...(tgYoqilgan ? [['telegram', t('Telegram orqali'), <Send key="t" size={18} aria-hidden="true" />] as const] : []),
                    ['email', t('Email kod'), <Mail key="e" size={18} aria-hidden="true" />],
                  ] as const).map(([k, nom, ikon]) => (
                    <button key={k} type="button" className="entry-auth-alt entry-auth-tile" aria-pressed={usul === k} aria-expanded={usul === k}
                      aria-controls={k === 'parol' ? 'entry-parol-forma' : `entry-usul-${k}`}
                      onClick={() => { setUsul(k); setError(''); }}>
                      {ikon}<span>{nom}</span>
                    </button>
                  ))}
                </div>
                <div id="entry-usul-email" hidden={usul !== 'email'}>
                  {ilovaWebViewmi()
                    ? <div className="entry-auth-google">
                        <button type="button" className="entry-auth-submit" data-testid="brauzer-kirish" onClick={() => void brauzerdaKirishBoshla()}>
                          {t('Brauzer orqali kirish (Google)')} <ArrowRight size={16} aria-hidden="true" />
                        </button>
                        <div className="text-center text-[11px] text-text-mute">{t('Google ilova ichida ishlamaydi: brauzerda kirib, ilovaga qaytasiz')}</div>
                      </div>
                    : <div className="entry-auth-google"><GoogleKirish matn="signin_with" onNatija={googleNatija} onBoshlandi={googleBoshlandi} /></div>}
                  <EmailKodKirish onKirdi={emailNatija} onXizmatYoq={() => setUsul('parol')} />
                </div>
                <div id="entry-usul-telegram" hidden={usul !== 'telegram'}>
                  {usul === 'telegram' && <TelegramKirish ismKerak onKirdi={telegramNatija} onBoshqaUsul={mavjudgaKirish} />}
                </div>
                <div id="entry-parol-forma" hidden={!parolOchiq}>
                <form onSubmit={handleLogin} className="entry-auth-form">
                  <div className="entry-field">
                    <label htmlFor="entry-login">{t('Telefon, login yoki email')}</label>
                    <div className="entry-input-wrap">
                      <User aria-hidden="true" size={17} />
                      <input
                        type="text"
                        id="entry-login"
                        autoComplete="username"
                        value={login}
                        onChange={e => { const v = e.target.value; setLogin(/^\+?[\d\s()-]+$/.test(v) && /\d/.test(v) ? telefonNiqob(v) : v); }}
                        className={field}
                        placeholder={t('Telefon raqam yoki login')}
                      />
                    </div>
                  </div>

                  <div className="entry-field">
                    <label htmlFor="entry-password">{t('Parol')}</label>
                    <div className="entry-input-wrap">
                      <Lock aria-hidden="true" size={17} />
                      <input
                        ref={parolMaydoni}
                        id="entry-password"
                        autoComplete="current-password"
                        type={parolKor ? 'text' : 'password'}
                        value={parol}
                        onChange={e => setParol(e.target.value)}
                        className={field}
                        placeholder="••••••••"
                      />
                      <button type="button" onClick={() => setParolKor(!parolKor)} aria-label={t(parolKor ? 'Parolni yashirish' : 'Parolni ko‘rsatish')} className="entry-eye">{parolKor ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                    </div>
                  </div>

                  <button type="submit" disabled={loading || !login || !parol} className="entry-auth-submit">
                    {loading ? t('Tekshirilmoqda...') : (
                      <>{t('Kirish')} <ArrowRight size={18} aria-hidden="true" /></>
                    )}
                  </button>
                </form>
                </div>
                <IlovaTugmalari />

              </motion.div>
            ) : (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="entry-auth-title">{yuk ? t("Ro'yxatdan o'tish") : t("Bepul sinab ko'rish")}</h2>
                <p className="entry-auth-note">{yuk ? t('Email yoki Google orqali. Emailingizga kod keladi, parol o‘ylab topish shart emas.') : t('1 daqiqada hisob oching: emailingizga kod keladi — parol o‘ylab topish shart emas. Bepul tokenlar bilan smeta import, F2 va hujjatlarni o‘zingiz sinab ko‘ring.')}</p>

                <RozilikKatakchalar onTayyor={setRozilikTayyor} />
                <div {...(rozilikTayyor ? {} : { inert: '' } as object)} style={rozilikTayyor ? undefined : { opacity: 0.5, pointerEvents: 'none' }} aria-disabled={!rozilikTayyor} data-testid="royxat-usullari">
                <div className="entry-auth-google"><GoogleKirish matn="signup_with" onNatija={googleNatija} onBoshlandi={googleBoshlandi} /></div>
                {tgYoqilgan && <div className="entry-auth-tiles" role="group" aria-label={t('Ro‘yxatdan o‘tish usuli')}>
                  {([
                    ['telegram', t('Telegram orqali'), Send],
                    ['email', t('Email kod'), Mail],
                  ] as const).map(([k, nom, Ikon]) => (
                    <button key={k} type="button" className="entry-auth-alt entry-auth-tile" aria-pressed={royxatUsul === k} aria-controls={`royxat-usul-${k}`} onClick={() => { setRoyxatUsul(k); setError(''); }}>
                      <Ikon size={18} aria-hidden="true" /><span>{nom}</span>
                    </button>
                  ))}
                </div>}
                <div id="royxat-usul-email" hidden={tgYoqilgan && royxatUsul !== 'email'}><EmailKodKirish royxat onKirdi={emailNatija} /></div>
                {tgYoqilgan && <div id="royxat-usul-telegram" hidden={royxatUsul !== 'telegram'}><TelegramKirish ismKerak onKirdi={telegramNatija} onBoshqaUsul={mavjudgaKirish} /></div>}
                <p className="entry-auth-foot" data-testid="telefon-royxat">
                  {t('Telefon raqamingizga taklif kodi kelganmi?')} <Link className="underline" to="/taklif">{t('Telefon va kod bilan ro‘yxatdan o‘ting')}</Link>
                </p>
                </div>
                {!rozilikTayyor && <p className="entry-auth-foot" data-testid="rozilik-eslatma">{t('Davom etish uchun uchala katakchani belgilang.')}</p>}

                <p className="entry-auth-foot">
                  {t('Bepul tarif: {n} token — telefon raqamingizni tasdiqlagach. Har hujjat narxi «Tokenlar» bo‘limidagi narx jadvalida. Keyin tarifni «Tokenlar va obuna» bo‘limida tanlaysiz.', { n: sonFormat(BONUS_TOKEN) })}
                </p>
              </motion.div>
            )}
          </div>
        </div>
    </PublicEntry>
  );
}
