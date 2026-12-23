/**
 * Haydovchi bo'lish (docs/HAYDOVCHI_YOLI.md): 3 qadam — mashina → yuk → yetkazish. Ism va telefon hisobdan olinadi (qayta so'ralmaydi),
 * mashina turi va sig'im ro'yxatdan tanlanadi, qo'lda faqat davlat raqami. Hujjat, guvohnoma, kompaniya, taklif kodi SO'RALMAYDI.
 * Sig'im majburiy: serverda sig'imsiz mashina bilan yuk olib bo'lmaydi (daraja 0) — avval shu yerda haydovchi to'xtab qolardi.
 */
import { useEffect, useId, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { UchQadam } from './UchQadam';
import { MashinaRasm } from './MashinaRasm';
import { profilOl } from '../../api/profil';
import { telefonE164, telefonNiqob } from '../../lib/telefon-niqob';
import { mashinaTurNomi, MASHINA_TURLARI, raqamTozala, raqamYaroqli, SIGIMLAR, tonnaOl, type MashinaTuri, type Yangilash } from '../../lib/yuk-tashish/yuk-topish';
import { YT_XATO, ytSaqla, type MashinaQator, type TashuvchiProfil } from '../../api/t2-yuk-tashish';

const xabar = (code: string) => t(YT_XATO[code] ?? 'Xatolik yuz berdi. Qayta urining.');
const KATTA = 'min-h-[52px] w-full rounded-xl px-4 text-[16px] font-semibold disabled:opacity-50';
const MAYDON = 'h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]';
const TANLOV = (on: boolean) => `min-h-[52px] rounded-xl border px-3 py-2 text-left ${on ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-border'}`;

export type MashinaQiymat = { turi: MashinaTuri | null; yuk_t: string; davlat_raqami: string };
export const mashinaTayyor = (q: MashinaQiymat) => q.turi != null && tonnaOl(q.yuk_t) != null && raqamYaroqli(q.davlat_raqami);

/** Mashina: turi va sig'im — bosib tanlash, davlat raqami — yozish. `raqamQotgan`: mavjud mashinada raqam o'zgarmaydi (raqam — mashinaning kaliti). */
export function MashinaMaydonlari({ q, onQ, raqamQotgan = false }: { q: MashinaQiymat; onQ: (q: MashinaQiymat) => void; raqamQotgan?: boolean }) {
  const id = useId();
  const [qolda, setQolda] = useState(() => q.yuk_t !== '' && !SIGIMLAR.some((s) => String(s) === q.yuk_t));
  const t0 = tonnaOl(q.yuk_t);
  return (
    <>
      <div role="group" aria-labelledby={`${id}-tur`} className="flex flex-col gap-2">
        <h2 id={`${id}-tur`} className="m-0 text-[15px] font-semibold">{t('Mashinangiz qanday?')}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MASHINA_TURLARI.map((m) => (
            <button key={m.kalit} type="button" aria-pressed={q.turi === m.kalit} onClick={() => onQ({ ...q, turi: m.kalit })} className={TANLOV(q.turi === m.kalit)}>
              <MashinaRasm tur={m.kalit} /><span className="block text-[15px] font-semibold">{t(m.nom)}</span><span className="block text-[12px] text-text-mute">{t(m.izoh)}</span>
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-labelledby={`${id}-sigim`} className="flex flex-col gap-2">
        <h2 id={`${id}-sigim`} className="m-0 text-[15px] font-semibold">{t('Necha tonna ko‘taradi?')}</h2>
        <div className="grid grid-cols-4 gap-2">
          {SIGIMLAR.map((s) => {
            const on = !qolda && q.yuk_t === String(s);
            return <button key={s} type="button" aria-pressed={on} onClick={() => { setQolda(false); onQ({ ...q, yuk_t: String(s) }); }} className={`min-h-[48px] rounded-xl border text-[15px] font-semibold ${on ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-border'}`}>{String(s).replace('.', ',')} {t('t')}</button>;
          })}
          <button type="button" aria-pressed={qolda} onClick={() => { setQolda(true); onQ({ ...q, yuk_t: '' }); }} className={`min-h-[48px] rounded-xl border text-[14px] ${qolda ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-border'}`}>{t('Boshqa')}</button>
        </div>
        {qolda && <input className={MAYDON} inputMode="decimal" aria-label={t('Sig‘im, tonna')} placeholder={t('Sig‘im, tonna')} value={q.yuk_t} onChange={(e) => onQ({ ...q, yuk_t: e.target.value })} />}
        {qolda && q.yuk_t.trim() !== '' && t0 == null && <p role="alert" className="m-0 text-[13px] text-danger">{t('0 dan 100 tonnagacha yozing.')}</p>}
      </div>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">{t('Davlat raqami')}
        <input className={`${MAYDON} font-normal uppercase`} autoCapitalize="characters" autoComplete="off" maxLength={14} placeholder={t('01 A 123 BC')} readOnly={raqamQotgan} value={q.davlat_raqami} onChange={(e) => onQ({ ...q, davlat_raqami: e.target.value })} /></label>
    </>
  );
}

export function HaydovchiRoyxat({ onTayyor }: { onTayyor: Yangilash }) {
  const [ism, setIsm] = useState('');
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
  const yetmaydi = ism.trim().length < 2 ? t('Ismingizni yozing.') : !tel ? t('Telefon raqamingizni yozing.') : !q.turi ? t('Mashina turini tanlang.') : tonnaOl(q.yuk_t) == null ? t('Sig‘imni tanlang.') : !raqamYaroqli(q.davlat_raqami) ? t('Davlat raqamini yozing.') : null;
  const yubor = async () => {
    if (yetmaydi || !q.turi || !tel) return;
    setBand(true);
    const r = await ytSaqla({ ism: ism.trim(), telefon: tel, davlat_raqami: raqamTozala(q.davlat_raqami), turi: q.turi, yuk_t: tonnaOl(q.yuk_t) as number });
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    await onTayyor();
  };
  return (
    <form className="mx-auto flex w-full max-w-xl flex-col gap-5 p-3" onSubmit={(e) => { e.preventDefault(); void yubor(); }}>
      <UchQadam joriy={1} />
      <p className="m-0 text-[14px] text-text-mute">{t('Kompaniya, taklif kodi yoki hujjat kerak emas. Bir daqiqa — va yuklar ro‘yxati ochiladi.')}</p>
      {kimOchiq === false
        ? <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2" data-testid="haydovchi-kim"><span className="min-w-0 break-words text-[15px]">{ism} · {telefon}</span><button type="button" className="min-h-[44px] shrink-0 text-[13px] text-accent underline" onClick={() => setKimOchiq(true)}>{t('O‘zgartirish')}</button></div>
        : kimOchiq === true && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-[15px] font-semibold">{t('Ismingiz')}<input className={`${MAYDON} font-normal`} autoComplete="name" maxLength={80} value={ism} onChange={(e) => setIsm(e.target.value)} /></label>
            <label className="flex flex-col gap-2 text-[15px] font-semibold">{t('Telefon')}<input className={`${MAYDON} font-normal`} inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" value={telefon} onChange={(e) => setTelefon(telefonNiqob(e.target.value))} /></label>
          </div>)}
      <MashinaMaydonlari q={q} onQ={setQ} />
      <div className="flex flex-col gap-2">
        <button type="submit" disabled={band || !!yetmaydi} className={`${KATTA} bg-accent text-white`}>{t('Yuklarni ko‘rish')}</button>
        {yetmaydi && <p className="m-0 text-center text-[13px] text-text-mute" aria-live="polite">{yetmaydi}</p>}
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
  const saqla = async () => {
    if (!tahrir || !mashinaTayyor(tahrir.q) || !tahrir.q.turi) return;
    setBand(true);
    /* Firma profili: kompaniya_id uzatilmasa server uni yakka haydovchiga aylantirib qo'yadi. Mavjud raqam o'zgartirilmasdan yuboriladi. */
    const r = await ytSaqla({ ism: profil.ism, davlat_raqami: tahrir.eski ? tahrir.q.davlat_raqami : raqamTozala(tahrir.q.davlat_raqami), turi: tahrir.q.turi, yuk_t: tonnaOl(tahrir.q.yuk_t) as number, ...(profil.kompaniya_id != null ? { kompaniya_id: profil.kompaniya_id } : {}) });
    setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    toast(t('Mashina saqlandi.'), 'ok'); setTahrir(null); void onYangila();
  };
  const och = (m?: MashinaQator) => setTahrir(m ? { eski: true, q: { turi: MASHINA_TURLARI.find((x) => x.kalit === m.turi)?.kalit ?? 'boshqa', yuk_t: m.yuk_t != null ? String(m.yuk_t) : '', davlat_raqami: m.davlat_raqami } } : { eski: false, q: { turi: null, yuk_t: '', davlat_raqami: '' } });
  return (
    <section aria-label={t('Mashinalarim')} className={`flex flex-col gap-2 rounded-xl border p-3 ${sigimsiz ? 'border-warn' : 'border-border'}`}>
      <h2 className="m-0 text-[15px] font-semibold">{t('Mashinalarim')}</h2>
      {sigimsiz && <p className="m-0 text-[14px]" role="status">{t('Yuk olish uchun mashina va necha tonna ko‘tarishini kiriting.')}</p>}
      {!tahrir && faol.map((m) => (
        <div key={m.id} className="flex items-center justify-between gap-2 text-[14px]"><MashinaRasm tur={m.turi} kichik /><span className="min-w-0 flex-1 break-words"><b>{m.davlat_raqami}</b> · {t(mashinaTurNomi(m.turi))} · {m.yuk_t != null ? `${String(m.yuk_t).replace('.', ',')} ${t('t')}` : t('sig‘im yo‘q')}</span>
          <button type="button" className="min-h-[44px] shrink-0 text-[13px] text-accent underline" onClick={() => och(m)}>{t('O‘zgartirish')}</button></div>
      ))}
      {!tahrir && <button type="button" className={sigimsiz && !faol.length ? `${KATTA} bg-accent text-white` : 'min-h-[44px] self-start text-[14px] text-accent underline'} onClick={() => och()}>{t('Mashina qo‘shish')}</button>}
      {tahrir && (
        <div className="flex flex-col gap-4 pt-1">
          <MashinaMaydonlari q={tahrir.q} raqamQotgan={tahrir.eski} onQ={(q) => setTahrir({ ...tahrir, q })} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={`${KATTA} border border-border`} onClick={() => setTahrir(null)}>{t('Bekor qilish')}</button>
            <button type="button" className={`${KATTA} bg-accent text-white`} disabled={band || !mashinaTayyor(tahrir.q)} onClick={() => void saqla()}>{t('Saqlash')}</button>
          </div>
        </div>)}
    </section>
  );
}
