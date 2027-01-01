/**
 * Taklifni qabul qilish (emailsiz kirish): /taklif/:token (havola) yoki /taklif (telefon + 8 xonali kod).
 * Yangi odam o'z parolini o'rnatadi; lavozim aynan taklifdagidek (mijoz tanlamaydi). Telefon raqami allaqachon hisobda
 * bo'lsa — jim ulanmaydi: egasi avval kiradi (havola eslab qolinadi, kirgach o'zi shu yerga qaytadi), so'ng «Mavjud hisobga ulash»ni bosadi.
 * Qabul qilishdan oldin kim va qaysi lavozimga chaqirgani ko'rsatiladi; keyin aynan shu kompaniya joriy bo'lib ochiladi.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { t } from '../i18n/til';
import { taklifQabulQil, taklifUlash } from '../api/kirish-taklif';
import { telefonE164, telefonNiqob } from '../lib/telefon-niqob';
import { MAVJUD_FOYDALANUVCHI_KIRISH } from '../lib/nav/boshSahifa';
import { PublicEntry } from '../components/public-entry/PublicEntry';
import { qoshilganJoygaOt } from '../lib/taklif/yangi-azo';
import { RozilikKatakchalar } from './RozilikKatakchalar';
import { OlikTaklif, TaklifKimdan, useTaklifKimdan } from './TaklifKimdan';
import { TELEFON_TAKLIF_KALIT, kodniEslab, kodniUnut } from './kutilayotgan-kod';

const XATO: Record<string, string> = {
  TAKLIF_RAD: 'Kod yoki havola noto‘g‘ri, muddati tugagan yoki ishlatilgan.', HISOB_BOR: 'Bu raqam bilan hisob allaqachon bor. Avval o‘sha hisobga kiring, taklif o‘zi qayta ochiladi.',
  PAROL_QISQA: 'Parol kamida 8 belgidan iborat bo‘lsin.', PAROL_UZUN: 'Parol juda uzun.', PAROL_OSON: 'Parol juda oddiy. Boshqasini tanlang.',
  PAROL_TELEFON: 'Parol telefon raqamingizni o‘z ichiga olmasin.', PAROL_KOD: 'Parol taklif kodiga teng bo‘lmasin.', LIMIT: 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.',
  YOQILMAGAN: 'Taklif orqali kirish hali yoqilmagan.', AUTH_REQUIRED: 'Avval tizimga kiring.', ALLAQACHON_AZO: 'Siz allaqachon shu kompaniya a‘zosisiz.',
};

export default function TaklifSahifa() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [tel, setTel] = useState('');
  const [kod, setKod] = useState('');
  const [parol, setParol] = useState('');
  const [parol2, setParol2] = useState('');
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [rozilikTayyor, setRozilikTayyor] = useState(false);   // huquqiy rozilik: uchala katakcha belgilanmaguncha yopiq
  const [kirgan, setKirgan] = useState(false);
  const [hisobBor, setHisobBor] = useState(false);
  const [yangiHisob, setYangiHisob] = useState(false);   // tizimda bo'lgan odam ham boshqa odam uchun yangi hisob ocha oladi (umumiy telefon)
  const [yoqilgan, setYoqilgan] = useState(true);
  const uid = useRef<number | null>(null);
  const kimdan = useTaklifKimdan('telefon', token);
  const olik = kimdan.holat === 'olik' ? kimdan.code : null;

  useEffect(() => {
    let tirik = true;
    void fetch('/api/sessiya').then(async (r) => {
      if (!r.ok) return;
      const s = await r.json().catch(() => null) as { foydalanuvchi_id?: unknown } | null;
      if (!tirik) return;
      uid.current = typeof s?.foydalanuvchi_id === 'number' ? s.foydalanuvchi_id : null; setKirgan(true);
    }).catch(() => undefined);
    /* O'chiq bo'lsa — shaklni to'ldirtirib, oxirida emas, darhol aytiladi. */
    void fetch('/api/kirish-taklif').then((r) => r.json()).then((j: { taklif?: boolean }) => { if (tirik && j?.taklif === false) setYoqilgan(false); }).catch(() => undefined);
    return () => { tirik = false; };
  }, []);

  useEffect(() => { if (olik) kodniUnut(TELEFON_TAKLIF_KALIT); }, [olik]);
  const kirishga = () => { kodniEslab(TELEFON_TAKLIF_KALIT, token ?? 'kod'); navigate('/', { state: { taklif: kimdan.holat === 'bor' ? kimdan.kompaniya : '' } }); };
  const qoshildi = (r: { foydalanuvchi_id?: number; kompaniya_id?: number | null }) => { kodniUnut(TELEFON_TAKLIF_KALIT); qoshilganJoygaOt(r.foydalanuvchi_id ?? uid.current, r.kompaniya_id); };

  const asos = token ? { token } : { telefon: telefonE164(tel) ?? '', kod: kod.replace(/\s+/g, '') };
  const asosTayyor = token ? true : !!telefonE164(tel) && /^\d{8}$/.test(kod.replace(/\s+/g, ''));

  async function qabul(e: React.FormEvent) {
    e.preventDefault();
    if (parol !== parol2) { setXato(t('Parollar bir xil emas.')); return; }
    setBand(true); setXato('');
    const r = await taklifQabulQil({ ...asos, parol });
    setBand(false);
    if (r.ok) { qoshildi(r); return; }
    if (r.code === 'HISOB_BOR') setHisobBor(true);
    setXato(t(XATO[r.code || ''] ?? r.xabar ?? 'Qabul qilib bo‘lmadi.'));
  }
  async function ulash() {
    setBand(true); setXato('');
    const r = await taklifUlash(asos);
    setBand(false);
    if (r.ok) { qoshildi(r); return; }
    setXato(t(XATO[r.code || ''] ?? r.xabar ?? 'Ulab bo‘lmadi.'));
  }

  const shakl = !kirgan || yangiHisob;
  return (
    <PublicEntry kirgan={kirgan} onOpenApp={() => navigate(MAVJUD_FOYDALANUVCHI_KIRISH)} onChooseAuth={() => navigate('/')}>
      <div className="entry-auth">
        <h2 className="entry-auth-title">{t('Taklifni qabul qilish')}</h2>
        {!yoqilgan && <p className="entry-auth-error" role="alert">{t('Telefon orqali taklif hozircha yoqilmagan. Sizni taklif qilgan odamdan oddiy taklif havolasini so‘rang.')}</p>}
        {yoqilgan && olik && <OlikTaklif code={olik} onKeyingi={() => navigate(kirgan ? MAVJUD_FOYDALANUVCHI_KIRISH : '/')} tugma={kirgan ? t('Ish joyimga o‘tish') : t('Bosh sahifaga o‘tish')} />}
        {yoqilgan && !olik && <>
        {kimdan.holat === 'bor' && <TaklifKimdan tur="telefon" kompaniya={kimdan.kompaniya} rol={kimdan.rol} />}
        {shakl && <p className="entry-auth-note">{t('Email kerak emas: o‘zingiz parol tanlaysiz, keyin telefon raqamingiz va shu parol bilan kirasiz.')}</p>}
        <form className="entry-auth-form" onSubmit={(e) => { if (shakl) void qabul(e); else e.preventDefault(); }} noValidate>
          {!token && <>
            <div className="entry-field"><label htmlFor="taklif-tel">{t('Telefon raqamingiz')}</label>
              <div className="entry-input-wrap"><input id="taklif-tel" className="entry-input" inputMode="tel" autoComplete="tel" value={tel} onChange={(e) => setTel(telefonNiqob(e.target.value))} placeholder="+998 90 123 45 67" /></div></div>
            <div className="entry-field"><label htmlFor="taklif-kod">{t('Taklif kodi (8 xona)')}</label>
              <div className="entry-input-wrap"><input id="taklif-kod" className="entry-input entry-input--code" inputMode="numeric" autoComplete="one-time-code" maxLength={9} value={kod} onChange={(e) => setKod(e.target.value.replace(/[^\d\s]/g, ''))} placeholder="••••••••" /></div></div>
          </>}
          {shakl && <>
          <div className="entry-field"><label htmlFor="taklif-parol">{t('Yangi parol')}</label>
            <div className="entry-input-wrap"><input id="taklif-parol" className="entry-input" type="password" autoComplete="new-password" value={parol} onChange={(e) => setParol(e.target.value)} /></div></div>
          <div className="entry-field"><label htmlFor="taklif-parol2">{t('Parolni takrorlang')}</label>
            <div className="entry-input-wrap"><input id="taklif-parol2" className="entry-input" type="password" autoComplete="new-password" value={parol2} onChange={(e) => setParol2(e.target.value)} /></div></div>
          <p className="entry-auth-note">{t('Parol kamida 8 belgi; telefon raqamingiz yoki kod bo‘lmasin.')}</p>
          <RozilikKatakchalar onTayyor={setRozilikTayyor} /></>}
          {xato && <div className="entry-auth-error" role="alert">{xato}</div>}
          {shakl && <button type="submit" className="entry-auth-submit" disabled={band || !asosTayyor || !rozilikTayyor || parol.length < 8 || parol !== parol2}>
            {band ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null} {t('Parol o‘rnatib kirish')}
          </button>}
        </form>
        {(hisobBor || kirgan) && <div className="entry-auth-form">
          <p className="entry-auth-note">{kirgan ? t('Sizda hisob bor va tizimdasiz: taklifni mavjud hisobingizga ulash mumkin.') : t('Avval hisobingizga kiring. Kirgach shu taklif o‘zi ochiladi.')}</p>
          {kirgan ? <button type="button" className="entry-auth-alt" disabled={band || !asosTayyor} onClick={() => void ulash()}>{t('Mavjud hisobga ulash')}</button>
            : <button type="button" className="entry-auth-alt" onClick={kirishga}>{t('Kirish')}</button>}
          {kirgan && !yangiHisob && <button type="button" className="entry-auth-alt" onClick={() => setYangiHisob(true)}>{t('Bu mening hisobim emas: yangi hisob ochish')}</button>}
        </div>}
        {!kirgan && !hisobBor && <button type="button" className="entry-auth-alt" onClick={kirishga}>{t('Hisobim bor: avval kiraman')}</button>}
        </>}
      </div>
    </PublicEntry>
  );
}
