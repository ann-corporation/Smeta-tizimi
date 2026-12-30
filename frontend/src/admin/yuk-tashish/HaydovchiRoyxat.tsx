/**
 * Haydovchi bo'lish (docs/HAYDOVCHI_YOLI.md): 3 qadam — mashina → yuk → yetkazish. Ism va telefon hisobdan olinadi (qayta so'ralmaydi),
 * mashina turi va sig'im ro'yxatdan tanlanadi, qo'lda faqat davlat raqami. Hujjat, guvohnoma, kompaniya, taklif kodi SO'RALMAYDI.
 * Sig'im majburiy: serverda sig'imsiz mashina bilan yuk olib bo'lmaydi (daraja 0) — avval shu yerda haydovchi to'xtab qolardi.
 */
import { useEffect, useId, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/tasdiq-yadro';
import { t } from '../../i18n/til';
import { UchQadam } from './UchQadam';
import { MashinaRasm } from './MashinaRasm';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { Avatar } from '../../umumiy/ui/Yuza';
import { profilOl } from '../../api/profil';
import { telefonE164, telefonNiqob } from '../../lib/telefon-niqob';
import { mashinaTurNomi, MASHINA_TURLARI, raqamTozala, raqamXato, raqamYaroqli, SIGIMLAR, tonnaOl, type MashinaTuri, type Yangilash } from '../../lib/yuk-tashish/yuk-topish';
import { YT_XATO, ytSaqla, type MashinaQator, type TashuvchiProfil } from '../../api/t2-yuk-tashish';

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
const KATTA = 'dz-btn dz-btn--keng';
const MAYDON = 'dz-maydon';

export type MashinaQiymat = { turi: MashinaTuri | null; yuk_t: string; davlat_raqami: string; /** Chet el yoki boshqa turdagi raqam: format qat’iy tekshirilmaydi. */ boshqaRaqam?: boolean };
/** Davlat raqami xatosi (i18n kaliti) yoki null. `eski` — mavjud mashina: raqam o‘zgarmaydi, tekshirilmaydi. */
const raqamSababi = (q: MashinaQiymat, eski: boolean): string | null => (eski ? null : q.boshqaRaqam ? (raqamYaroqli(q.davlat_raqami) ? null : 'Davlat raqamini yozing.') : raqamXato(q.davlat_raqami));
export const mashinaTayyor = (q: MashinaQiymat, eski = false) => q.turi != null && tonnaOl(q.yuk_t) != null && raqamSababi(q, eski) == null;
/** Saqlash tugmasi nega o‘chiq — bitta qator. */
function mashinaYetmaydi(q: MashinaQiymat, eski: boolean): string | null {
  if (!q.turi) return t('Mashina turini tanlang.');
  if (tonnaOl(q.yuk_t) == null) return t('Sig‘imni tanlang.');
  const x = raqamSababi(q, eski);
  return x ? t(x) : null;
}

/** Mashina: turi va sig'im — bosib tanlash, davlat raqami — yozish. `raqamQotgan`: mavjud mashinada raqam o'zgarmaydi (raqam — mashinaning kaliti). */
export function MashinaMaydonlari({ q, onQ, raqamQotgan = false }: { q: MashinaQiymat; onQ: (q: MashinaQiymat) => void; raqamQotgan?: boolean }) {
  const id = useId();
  const [qolda, setQolda] = useState(() => q.yuk_t !== '' && !SIGIMLAR.some((s) => String(s) === q.yuk_t));
  const t0 = tonnaOl(q.yuk_t);
  /* Xato har harfda emas: maydondan chiqqanda yoki raqam yetarlicha uzun bo‘lganda aytiladi. */
  const [chiqdi, setChiqdi] = useState(false);
  const xato = !raqamQotgan && q.davlat_raqami.trim() !== '' && (chiqdi || q.davlat_raqami.replace(/[\s-]/g, '').length >= 8) ? raqamSababi(q, false) : null;
  return (
    <>
      <div role="group" aria-labelledby={`${id}-tur`} className="flex flex-col gap-3">
        <h2 id={`${id}-tur`} className="dz-sarlavha">{t('Mashinangiz qanday?')}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MASHINA_TURLARI.map((m) => (
            <button key={m.kalit} type="button" aria-pressed={q.turi === m.kalit} onClick={() => onQ({ ...q, turi: m.kalit })} className="dz-plitka">
              <MashinaRasm tur={m.kalit} /><span className="block text-[15px] font-semibold">{t(m.nom)}</span><span className="block text-[12px] text-text-mute">{t(m.izoh)}</span>
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-labelledby={`${id}-sigim`} className="flex flex-col gap-3">
        <h2 id={`${id}-sigim`} className="dz-sarlavha">{t('Necha tonna ko‘taradi?')}</h2>
        <div className="grid grid-cols-4 gap-2">
          {SIGIMLAR.map((s) => {
            const on = !qolda && q.yuk_t === String(s);
            return <button key={s} type="button" aria-pressed={on} onClick={() => { setQolda(false); onQ({ ...q, yuk_t: String(s) }); }} className="dz-plitka dz-plitka--son">{String(s).replace('.', ',')} {t('t')}</button>;
          })}
          <button type="button" aria-pressed={qolda} onClick={() => { setQolda(true); onQ({ ...q, yuk_t: '' }); }} className="dz-plitka dz-plitka--son !text-[15px]">{t('Boshqa')}</button>
        </div>
        {qolda && <input className={MAYDON} inputMode="decimal" aria-label={t('Sig‘im, tonna')} placeholder={t('Sig‘im, tonna')} value={q.yuk_t} onChange={(e) => onQ({ ...q, yuk_t: e.target.value })} />}
        {qolda && q.yuk_t.trim() !== '' && t0 == null && <p role="alert" className="m-0 text-[13px] text-danger">{t('0 dan 100 tonnagacha yozing.')}</p>}
      </div>
      <label className="flex flex-col gap-3"><span className="dz-sarlavha">{t('Davlat raqami')}</span>
        <span className="dz-raqam"><input autoCapitalize="characters" autoComplete="off" maxLength={20} placeholder={t('01 A 123 BC')} readOnly={raqamQotgan} aria-invalid={xato != null} aria-describedby={xato ? `${id}-raqam-xato` : undefined} onBlur={() => setChiqdi(true)} value={q.davlat_raqami} onChange={(e) => onQ({ ...q, davlat_raqami: e.target.value })} /><span aria-hidden="true" /></span></label>
      {xato && <p id={`${id}-raqam-xato`} role="alert" className="m-0 -mt-4 text-[13px] text-danger">{t(xato)}</p>}
      {!raqamQotgan && (xato || q.boshqaRaqam) && <label className="-mt-4 flex min-h-[44px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={!!q.boshqaRaqam} onChange={(e) => onQ({ ...q, boshqaRaqam: e.target.checked })} />{t('Chet el yoki boshqa turdagi raqam')}</label>}
    </>
  );
}

/** `firma` — logistika firmasi profili (kompaniya bilan): nomi kompaniyadan, birinchi mashina shu yerda. Berilmasa — yakka haydovchi. */
export function HaydovchiRoyxat({ onTayyor, firma, yakkaBor = false }: { onTayyor: Yangilash; firma?: { id: number; nom: string }; /** Shu odamda yakka haydovchi profili bor: firma ochilsa u firmaga aylanadi — so‘ralmasdan qilinmaydi. */ yakkaBor?: boolean }) {
  const [ism, setIsm] = useState(firma?.nom ?? '');
  const [telefon, setTelefon] = useState('');
  const [kimOchiq, setKimOchiq] = useState<boolean | null>(null);
  const [q, setQ] = useState<MashinaQiymat>({ turi: null, yuk_t: '', davlat_raqami: '' });
  const [band, setBand] = useState(false);
  /* Ism va telefon hisobda bo'lsa — qayta so'ralmaydi, faqat bitta qatorda ko'rsatiladi. O'qilmasa — oddiy maydonlar. */
  useEffect(() => {
    let tirik = true;
    void profilOl().then((p) => {
      if (!tirik) return;
      const i = p.profil.ism?.trim() ?? '', tel = p.profil.telefon ? telefonNiqob(p.profil.telefon) : '';
      setIsm((x) => x || i); setTelefon((x) => x || tel); setKimOchiq((x) => x ?? !(i && telefonE164(tel)));
    }).catch(() => { if (tirik) setKimOchiq((x) => x ?? true); });
    return () => { tirik = false; };
  }, []);
  const tel = telefonE164(telefon);
  const yetmaydi = ism.trim().length < 2 ? t('Ismingizni yozing.') : !tel ? t('Telefon raqamingizni yozing.') : !q.turi ? t('Mashina turini tanlang.') : tonnaOl(q.yuk_t) == null ? t('Sig‘imni tanlang.') : raqamSababi(q, false) ? t(raqamSababi(q, false)!) : null;
  const yubor = async () => {
    if (yetmaydi || !q.turi || !tel) return;
    if (firma && yakkaBor && !(await tasdiqSora({ matn: t('Sizning yakka haydovchi profilingiz «{n}» firmasining profiliga aylanadi, mashinalaringiz firmaniki bo‘ladi. Davom etamizmi?', { n: firma.nom }) }))) return;
    setBand(true);
    const r = await ytSaqla({ ism: ism.trim(), telefon: tel, davlat_raqami: raqamTozala(q.davlat_raqami), turi: q.turi, yuk_t: tonnaOl(q.yuk_t) as number, ...(firma ? { kompaniya_id: firma.id } : {}) });
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    toast(t('Mashina saqlandi.'), 'ok');
    await onTayyor();
  };
  return (
    <form className="dz-ustun !gap-7" onSubmit={(e) => { e.preventDefault(); void yubor(); }}>
      {firma ? <p className="dz-matn text-text-dim">{t('«{n}» tashuvchi firma bo‘lib ochiladi: birinchi mashinani kiriting. Haydovchilarni keyin qo‘shasiz, ularga akkaunt shart emas.', { n: firma.nom })}</p> : <>
      <UchQadam joriy={1} />
      <p className="dz-matn text-text-dim">{t('Kompaniya, taklif kodi yoki hujjat kerak emas. Bir daqiqa — va yuklar ro‘yxati ochiladi.')}</p></>}
      {kimOchiq === false
        ? <div className="dz-karta flex items-center gap-3 !py-3" data-testid="haydovchi-kim"><Avatar nom={ism} /><span className="min-w-0 flex-1"><b className="block break-words text-[16px] font-semibold leading-[22px]">{ism}</b><span className="dz-izoh">{telefon}</span></span><button type="button" className="dz-havola shrink-0" onClick={() => setKimOchiq(true)}>{t('O‘zgartirish')}</button></div>
        : kimOchiq === true && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="dz-yorliq">{firma ? t('Firma nomi') : t('Ismingiz')}<input className={MAYDON} autoComplete="name" maxLength={80} value={ism} onChange={(e) => setIsm(e.target.value)} /></label>
            <label className="dz-yorliq">{t('Telefon')}<input className={MAYDON} inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" value={telefon} onChange={(e) => setTelefon(telefonNiqob(e.target.value))} /></label>
          </div>)}
      <MashinaMaydonlari q={q} onQ={setQ} />
      <div className="dz-pastki">
        <button type="submit" disabled={band || !!yetmaydi} className={`${KATTA} dz-btn--katta dz-btn--asosiy`}>{band ? t('Saqlanmoqda…') : firma ? t('Firmani ochish') : t('Yuklarni ko‘rish')}</button>
        {yetmaydi && <p className="dz-izoh text-center" aria-live="polite">{yetmaydi}</p>}
      </div>
    </form>
  );
}

/** Mashinalarim: ko'rish, sig'im/turini tuzatish, yangi mashina qo'shish. Sig'imi yo'q mashina bilan yuk olib bo'lmaydi — aytiladi va shu yerda tuzatiladi. */
export function Mashinalarim({ profil, mashinalar, onYangila }: { profil: TashuvchiProfil; mashinalar: MashinaQator[]; onYangila: Yangilash }) {
  const faol = mashinalar.filter((m) => m.holat === 'faol');
  const sigimsiz = !faol.some((m) => m.yuk_t != null);
  const [tahrir, setTahrir] = useState<{ q: MashinaQiymat; eski: boolean } | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const yetmaydi = tahrir ? mashinaYetmaydi(tahrir.q, tahrir.eski) : null;
  const saqla = async () => {
    if (!tahrir || !mashinaTayyor(tahrir.q, tahrir.eski) || !tahrir.q.turi) return;
    setBand(true); setXato(null);
    /* Firma profili: kompaniya_id uzatilmasa server uni yakka haydovchiga aylantirib qo'yadi. Mavjud raqam o'zgartirilmasdan yuboriladi. */
    const r = await ytSaqla({ ism: profil.ism, davlat_raqami: tahrir.eski ? tahrir.q.davlat_raqami : raqamTozala(tahrir.q.davlat_raqami), turi: tahrir.q.turi, yuk_t: tonnaOl(tahrir.q.yuk_t) as number, ...(profil.kompaniya_id != null ? { kompaniya_id: profil.kompaniya_id } : {}) });
    setBand(false);
    if (!r.ok) { setXato(r.code); toast(xabar(r.code), 'danger'); return; }
    toast(t('Mashina saqlandi.'), 'ok'); setTahrir(null); void onYangila();
  };
  const och = (m?: MashinaQator) => {
    setXato(null);
    setTahrir(m ? { eski: true, q: { turi: MASHINA_TURLARI.find((x) => x.kalit === m.turi)?.kalit ?? 'boshqa', yuk_t: m.yuk_t != null ? String(m.yuk_t) : '', davlat_raqami: m.davlat_raqami } } : { eski: false, q: { turi: null, yuk_t: '', davlat_raqami: '' } });
  };
  const { bog, menyu } = useKontekstMenyu();
  return (
    <section aria-label={t('Mashinalarim')} className="dz-karta flex flex-col gap-2">
      {menyu}
      <h2 className="dz-sarlavha">{t('Mashinalarim')}</h2>
      {sigimsiz && <p className="dz-matn text-warn" role="status">{t('Yuk olish uchun mashina va necha tonna ko‘tarishini kiriting.')}</p>}
      {!tahrir && faol.map((m) => (
        <div key={m.id} {...bog(() => [
          { nom: t('O‘zgartirish'), bos: () => och(m) },
          nusxaBandi(t('Raqamni nusxalash'), m.davlat_raqami),
        ], { nom: m.davlat_raqami })} className="dz-qator"><span className="shrink-0 text-accent"><MashinaRasm tur={m.turi} kichik /></span><span className="dz-qator__o break-words"><b className="block text-[16px] font-semibold leading-[22px]">{m.davlat_raqami}</b><span className="dz-izoh">{t(mashinaTurNomi(m.turi))} · {m.yuk_t != null ? `${String(m.yuk_t).replace('.', ',')} ${t('t')}` : t('sig‘im yo‘q')}</span></span>
          <button type="button" className="dz-havola shrink-0" onClick={() => och(m)}>{t('O‘zgartirish')}</button></div>
      ))}
      {!tahrir && <button type="button" className={sigimsiz && !faol.length ? `${KATTA} dz-btn--asosiy` : 'dz-havola self-start'} onClick={() => och()}>{t('Mashina qo‘shish')}</button>}
      {tahrir && (
        <div className="flex flex-col gap-5 pt-1">
          <MashinaMaydonlari q={tahrir.q} raqamQotgan={tahrir.eski} onQ={(q) => setTahrir({ ...tahrir, q })} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={KATTA} onClick={() => setTahrir(null)}>{t('Bekor qilish')}</button>
            <button type="button" className={`${KATTA} dz-btn--asosiy`} disabled={band || yetmaydi != null} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
          </div>
          {yetmaydi && <p className="dz-izoh m-0 -mt-3 text-center" aria-live="polite">{yetmaydi}</p>}
          {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xabar(xato)}</p>}
        </div>)}
    </section>
  );
}
