/**
 * «Mening transportim» — logistika firmasining o'z parki: bugun kim bo'sh / reysda / dam, haydovchilar (telefon, guvohnoma, biriktirilgan mashina, baho),
 * mashinalar va hujjat muddati, o'z buyurtmasiga haydovchi+mashina (tanlash = saqlash). Server: 20270228110000 (haydovchi kartochkasi, o'z reys)
 * va 20270302100000 (guvohnoma, muddat, biriktirish, dam). Funksiya yo'q bo'lsa o'sha qism sababi bilan yashiriladi, qolgani ishlaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { sanaMatn, StatusBadge } from '../../umumiy/ui/tizim';
import { bugunToshkent } from '../../lib/aosr-sana';
import { telefonE164, telefonNiqob } from '../../lib/telefon-niqob';
import { YT_XATO, ytProfil, type MashinaQator, type MenikiBron, type TashuvchiProfil } from '../../api/t2-yuk-tashish';
import { PARK_XATO, ytHaydovchiBogla, ytHaydovchiKarta, ytOzPark, ytOzReys, ytParkHaydovchi, ytParkHujjat, ytParkQayd } from '../../api/t2-yuk-park';
import { haydovchiHolati, HUJJAT_TURLARI, muddatSignali, takrorReys, tayinlashTosiqi, type HaydovchiQayd, type KunHolati, type MuddatSignal, type OzHaydovchi, type OzPark, type OzYuk, type ParkQayd, type QaytaOqish } from '../../lib/yuk-tashish/park';
import { Mashinalarim } from './HaydovchiRoyxat';
import { SanaKiritish } from './SanaKiritish';

export const parkXabari = (c: string) => t(PARK_XATO[c] ?? YT_XATO[c] ?? 'Xatolik yuz berdi. Qayta urining.');

export type Transport = { oz: OzPark | null; qayd: ParkQayd | null; ozXato: string | null; qaydXato: string | null; yukla: () => Promise<void> };
/** Park ma'lumoti bir joyda o'qiladi: dispetcher tezkor tayinlashi ham shundan foydalanadi. `faol` — faqat firma profili. */
export function useTransport(faol: boolean): Transport {
  const [oz, setOz] = useState<OzPark | null>(null);
  const [qayd, setQayd] = useState<ParkQayd | null>(null);
  const [ozXato, setOzXato] = useState<string | null>(null);
  const [qaydXato, setQaydXato] = useState<string | null>(null);
  const yukla = useCallback(async () => {
    const [a, b] = await Promise.all([ytOzPark(), ytParkQayd()]);
    if (a.ok) { setOz(a.natija); setOzXato(null); } else setOzXato(a.code);
    if (b.ok) { setQayd(b.natija); setQaydXato(null); } else setQaydXato(b.code);
  }, []);
  useEffect(() => { if (faol) void yukla(); }, [faol, yukla]);
  return { oz, qayd, ozXato, qaydXato, yukla };
}

/** Bugungi holat bo'yicha haydovchilar. */
export function kunHolatlari(oz: OzPark, qayd: ParkQayd | null, reyslar: readonly MenikiBron[], bugun: string): { h: OzHaydovchi; q: HaydovchiQayd | null; holat: KunHolati }[] {
  const bandIds = new Set(reyslar.filter((b) => (b.holat === 'bron' || b.holat === 'yolda') && b.haydovchi_id != null).map((b) => b.haydovchi_id as number));
  const bandKartalar = new Set(reyslar.filter((b) => (b.holat === 'bron' || b.holat === 'yolda') && b.haydovchi_karta_id != null).map((b) => b.haydovchi_karta_id as number));
  return oz.haydovchilar.filter((h) => h.faol).map((h) => {
    const q = qayd?.haydovchilar.find((x) => x.karta === h.karta) ?? null;
    return { h, q, holat: haydovchiHolati(h, { bandIds, bandKartalar, yuklar: oz.yuklar, dam: !!q?.dam, bugun }) };
  });
}

const HOLAT: Record<KunHolati, { nom: string; tone: 'done' | 'progress' | 'draft' }> = { bosh: { nom: 'Bo‘sh', tone: 'done' }, reysda: { nom: 'Reysda', tone: 'progress' }, dam: { nom: 'Dam', tone: 'draft' } };
const SIGNAL: Record<MuddatSignal, string> = { otgan: 'Muddati o‘tgan', yaqin: 'Muddati yaqin', ok: '' };
function MuddatBelgi({ muddat, bugun }: { muddat: string | null; bugun: string }) {
  const s = muddatSignali(muddat, bugun);
  return s && s !== 'ok' ? <span className={`dz-belgi ${s === 'otgan' ? '!text-danger' : 'dz-belgi--warn'}`}>{t(SIGNAL[s])}: {sanaMatn(muddat)}</span> : null;
}

/** `onOzgardi` — park o‘zgardi: tepadagi sonlar va tayinlash ro‘yxati ham qayta o‘qiladi (ikki joyda ikki xil son bo‘lmasin). */
export function MeningTransportim({ tr, reyslar, onOzgardi }: { tr: Transport; reyslar: MenikiBron[]; onOzgardi?: QaytaOqish }) {
  const { oz, qayd, ozXato, qaydXato, yukla } = tr;
  const bugun = bugunToshkent();
  const [band, setBand] = useState(false);
  const [profil, setProfil] = useState<{ p: TashuvchiProfil; m: MashinaQator[] } | null>(null);
  /** Firma profilini boshqa xodim ochgan: mashina qo‘shish o‘sha odamda (server mashinani profil egasidan qabul qiladi). */
  const [profilBoshqada, setProfilBoshqada] = useState(false);
  const profilOl = useCallback(async () => { const r = await ytProfil(); if (r.ok) setProfilBoshqada(!r.natija.tashuvchi); if (r.ok && r.natija.tashuvchi) setProfil({ p: r.natija.tashuvchi, m: r.natija.mashinalar ?? [] }); }, []);
  useEffect(() => { void profilOl(); }, [profilOl]);
  const yangila = useCallback(async () => { await Promise.all([yukla(), profilOl(), onOzgardi?.()]); }, [yukla, profilOl, onOzgardi]);
  /** Bitta yozuv: xato toast bilan, muvaffaqiyatda qayta o'qiladi (taxmin qilinmaydi). */
  const yoz = async (f: () => PromiseLike<{ ok: boolean; code?: string }>, ok: string) => {
    setBand(true); const r = await f(); setBand(false);
    if (!r.ok) { toast(parkXabari(r.code ?? ''), 'danger'); return false; }
    toast(t(ok), 'ok'); await Promise.all([yukla(), onOzgardi?.()]); return true;
  };

  if (!oz) {
    return (
      <section id="park-s" className="dz-karta mt-4 flex flex-col gap-3" aria-label={t('Mening transportim')}>
        <h2 className="dz-sarlavha">{t('Mening transportim')}</h2>
        <p className="dz-izoh mt-1" role={ozXato ? 'alert' : 'status'}>{ozXato === 'SERVER_YANGILANMAGAN' ? t('Haydovchi kartochkalari server yangilangach ochiladi.') : ozXato ? parkXabari(ozXato) : t('Yuklanmoqda…')}</p>
        {ozXato && ozXato !== 'SERVER_YANGILANMAGAN' && <button type="button" className="dz-btn dz-btn--kichik mt-3" onClick={() => void yukla()}>{t('Qayta urinish')}</button>}
        {/* Mashina qo‘shish haydovchi kartochkalari serveriga bog‘liq emas. */}
        {profil && <div id="mashinalar-s"><Mashinalarim profil={profil.p} mashinalar={profil.m} onYangila={yangila} /></div>}
      </section>
    );
  }
  const holatlar = kunHolatlari(oz, qayd, reyslar, bugun);
  /* O‘z buyurtmasiga biriktirishdan oldin: takror reys, muddat va sig‘im tekshiruvi. */
  const biriktirishTosiqi = (y: OzYuk, karta: number | null, mashinaId: number | null) => {
    if (takrorReys(oz.yuklar, y, { karta, mashinaId })) return 'Shu sanada boshqa reysga biriktirilgan';
    return tayinlashTosiqi({ tonna: y.tonna, mashina: oz.mashinalar.find((m) => m.id === mashinaId), hujjatlar: qayd?.hujjatlar ?? [], guvohnomaMuddat: qayd?.haydovchilar.find((x) => x.karta === karta)?.guvohnomaMuddat, bugun });
  };
  const mashinalar = oz.mashinalar.filter((m) => m.faol);
  const raqam = (id: number | null | undefined) => oz.mashinalar.find((m) => m.id === id)?.raqam ?? null;
  const signallar = [...(qayd?.hujjatlar ?? []).map((d) => muddatSignali(d.muddat, bugun)), ...holatlar.map((x) => muddatSignali(x.q?.guvohnomaMuddat ?? null, bugun))].filter((s) => s === 'otgan' || s === 'yaqin').length;
  const qaydYoq = qaydXato === 'SERVER_YANGILANMAGAN';

  return (
    <section id="park-s" className="mt-4 flex flex-col gap-4" aria-label={t('Mening transportim')} data-testid="mening-transportim">
      <h2 className="dz-katta">{t('Mening transportim')}</h2>
      {qaydXato && <p className="dz-izoh m-0" role="status">{qaydYoq ? t('Guvohnoma, hujjat muddati va dam belgisi server yangilangach ochiladi.') : parkXabari(qaydXato)}</p>}
      {signallar > 0 && <p className="dz-karta dz-matn m-0 !text-warn" role="status">{t('{n} ta hujjat muddati o‘tgan yoki 30 kun ichida tugaydi.', { n: signallar })}</p>}

      <div className="grid gap-2 sm:grid-cols-3" data-testid="park-bugun">
        {(['bosh', 'reysda', 'dam'] as const).map((k) => {
          const l = holatlar.filter((x) => x.holat === k);
          return (
            <div key={k} className="rounded-2xl bg-surface-2 p-3">
              <div className="flex items-center justify-between"><StatusBadge tone={HOLAT[k].tone}>{t(HOLAT[k].nom)}</StatusBadge><b className="dz-narx dz-narx--kichik">{l.length}</b></div>
              <ul className="m-0 mt-2 list-none p-0 text-[14px]">{l.map(({ h, q }) => <li key={h.karta} className="break-words">{h.ism}{raqam(q?.mashinaId) ? ` · ${raqam(q?.mashinaId)}` : ''}</li>)}</ul>
            </div>
          );
        })}
      </div>

      <section id="haydovchilar-s" className="dz-karta flex flex-col gap-2" aria-label={t('Haydovchilar')}>
        <h3 className="dz-sarlavha">{t('Haydovchilar')} ({holatlar.length})</h3>
        {holatlar.length === 0 && <p className="dz-izoh m-0">{t('Hali haydovchi yo‘q: ism va telefonini yozib qo‘shing.')}</p>}
        {holatlar.map(({ h, q, holat }) => <Haydovchi key={h.karta} h={h} q={q} holat={holat} mashinalar={mashinalar} mashinaRaqami={raqam(q?.mashinaId)} qaydBor={!!qayd} band={band} bugun={bugun} yoz={yoz} />)}
        <YangiHaydovchi band={band} yoz={yoz} />
      </section>

      {profil && <div id="mashinalar-s"><Mashinalarim profil={profil.p} mashinalar={profil.m} onYangila={yangila} /></div>}
      {!profil && profilBoshqada && <p id="mashinalar-s" className="dz-karta dz-izoh m-0">{t('Yangi mashinani firma profilini ochgan xodim qo‘shadi.')}</p>}
      {qayd && mashinalar.length > 0 && (
        <section className="dz-karta flex flex-col gap-3" aria-label={t('Mashina hujjatlari')}>
          <h3 className="dz-sarlavha">{t('Mashina hujjatlari')}</h3>
          {mashinalar.map((m) => (
            <div key={m.id} className="flex flex-col gap-2 border-t border-border pt-3">
              <b className="text-[15px]">{m.raqam}</b>
              <div className="grid gap-2 sm:grid-cols-3">
                {HUJJAT_TURLARI.map((h) => {
                  const muddat = qayd.hujjatlar.find((d) => d.mashinaId === m.id && d.turi === h.kod)?.muddat ?? null;
                  return (
                    <SanaKiritish key={h.kod} nom={t(h.nom)} yorliq={`${m.raqam}: ${t(h.nom)}`} qiymat={muddat} onSaqla={(v) => yoz(() => ytParkHujjat(m.id, h.kod, v), 'Saqlandi.')}
                      izoh={muddat ? <MuddatBelgi muddat={muddat} bugun={bugun} /> : <span className="dz-izoh">{t('muddat kiritilmagan')}</span>} />
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {oz.yuklar.length > 0 && (
        <section className="dz-karta flex flex-col gap-3" aria-label={t('O‘z buyurtmalarimiz')}>
          <h3 className="dz-sarlavha">{t('O‘z buyurtmalarimiz')} ({oz.yuklar.length})</h3>
          {oz.yuklar.map((y) => (
            <article key={y.id} className="rounded-2xl bg-surface-2 p-3 text-[14px]">
              <b className="block break-words">{y.nom}</b>
              <div>{y.aNom ?? '—'} → {y.bNom ?? '—'}{y.sanaDan ? ` · ${sanaMatn(y.sanaDan)}` : ''}</div>
              {(y.mijozIsm || y.mijozTelefon) && <div className="text-text-mute">{y.mijozIsm ?? '—'}{y.mijozTelefon && <> · <a href={`tel:${y.mijozTelefon.replace(/[^+\d]/g, '')}`}>{y.mijozTelefon}</a></>}</div>}
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <select className="dz-maydon" disabled={band} aria-label={`${y.nom}: ${t('Haydovchi')}`} value={y.karta ?? ''} onChange={(e) => {
                  const karta = e.target.value ? Number(e.target.value) : null;
                  const m = y.mashinaId ?? qayd?.haydovchilar.find((x) => x.karta === karta)?.mashinaId ?? null;
                  const tosiq = karta == null ? null : biriktirishTosiqi(y, karta, y.mashinaId ?? m);
                  if (tosiq) { toast(t(tosiq), 'danger'); return; }
                  void yoz(() => ytOzReys(y.id, { haydovchi_karta_id: karta, ...(y.mashinaId == null && m != null ? { mashina_id: m } : {}) }), 'Saqlandi.');
                }}>
                  <option value="">{t('Haydovchini tanlang')}</option>
                  {holatlar.map(({ h, holat }) => <option key={h.karta} value={h.karta}>{h.ism} — {t(HOLAT[holat].nom)}</option>)}
                </select>
                <select className="dz-maydon" disabled={band} aria-label={`${y.nom}: ${t('Mashina')}`} value={y.mashinaId ?? ''} onChange={(e) => {
                  const mid = e.target.value ? Number(e.target.value) : null;
                  const tosiq = mid == null ? null : biriktirishTosiqi(y, y.karta, mid);
                  if (tosiq) { toast(t(tosiq), 'danger'); return; }
                  void yoz(() => ytOzReys(y.id, { mashina_id: mid }), 'Saqlandi.');
                }}>
                  <option value="">{t('Mashina')}</option>
                  {mashinalar.map((m) => <option key={m.id} value={m.id}>{m.raqam}</option>)}
                </select>
              </div>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}


function Haydovchi({ h, q, holat, mashinalar, mashinaRaqami, qaydBor, band, bugun, yoz }: {
  h: OzHaydovchi; q: HaydovchiQayd | null; holat: KunHolati; mashinalar: OzPark['mashinalar']; mashinaRaqami: string | null; qaydBor: boolean; band: boolean; bugun: string; yoz: (f: () => PromiseLike<{ ok: boolean; code?: string }>, ok: string) => Promise<boolean>;
}) {
  const [raqam, setRaqam] = useState('');
  const [login, setLogin] = useState('');
  return (
    <article className="border-t border-border py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="min-w-0 break-words text-[15px]">{h.ism}</b>
        <StatusBadge tone={HOLAT[holat].tone}>{t(HOLAT[holat].nom)}</StatusBadge>
        {q && <span className="dz-izoh">{q.reyting != null && q.reytingSoni > 0 ? `★ ${String(q.reyting).replace('.', ',')} (${t('{n} ta baho', { n: q.reytingSoni })})` : t('Hali baho yo‘q')}</span>}
        {h.telefon && <a className="dz-btn dz-btn--kichik dz-btn--yumshoq ml-auto" href={`tel:${h.telefon.replace(/[^+\d]/g, '')}`}><Phone aria-hidden="true" />{h.telefon}</a>}
      </div>
      <div className="dz-izoh">{mashinaRaqami ?? t('mashina biriktirilmagan')}{q ? ` · ${t('Guvohnoma')}: ${q.guvohnomaRaqam ?? t('kiritilmagan')}` : ''}</div>
      {q && <MuddatBelgi muddat={q.guvohnomaMuddat} bugun={bugun} />}
      <details className="dz-ochiladi"><summary>{t('O‘zgartirish')}</summary>
        <div className="flex flex-col gap-2 pb-2">
          {qaydBor && q && <>
            <label className="dz-yorliq"><span>{t('Biriktirilgan mashina')}</span>
              <select className="dz-maydon" disabled={band} value={q.mashinaId ?? ''} onChange={(e) => void yoz(() => ytParkHaydovchi({ haydovchi_karta_id: h.karta, mashina_id: e.target.value ? Number(e.target.value) : null }), 'Saqlandi.')}>
                <option value="">{t('mashina biriktirilmagan')}</option>{mashinalar.map((m) => <option key={m.id} value={m.id}>{m.raqam}</option>)}
              </select></label>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void yoz(() => ytParkHaydovchi({ haydovchi_karta_id: h.karta, guvohnoma_raqam: raqam.trim() }), 'Saqlandi.').then((ok) => { if (ok) setRaqam(''); }); }}>
              <input className="dz-maydon flex-1" aria-label={t('Guvohnoma raqami')} placeholder={q.guvohnomaRaqam ?? t('Guvohnoma raqami')} value={raqam} onChange={(e) => setRaqam(e.target.value)} />
              <button type="submit" className="dz-btn shrink-0 !px-4" disabled={band || raqam.trim().length < 4}>{t('Saqlash')}</button>
            </form>
            <SanaKiritish nom={t('Guvohnoma muddati')} yorliq={`${h.ism}: ${t('Guvohnoma muddati')}`} qiymat={q.guvohnomaMuddat} onSaqla={(v) => yoz(() => ytParkHaydovchi({ haydovchi_karta_id: h.karta, guvohnoma_muddat: v }), 'Saqlandi.')} />
            <label className="flex min-h-[44px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={q.dam} disabled={band} onChange={(e) => void yoz(() => ytParkHaydovchi({ haydovchi_karta_id: h.karta, dam: e.target.checked }), 'Saqlandi.')} />{t('Dam olmoqda')}</label>
          </>}
          {h.foydalanuvchiId == null
            ? <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void yoz(() => ytHaydovchiBogla(h.karta, login.trim()), 'Akkauntga bog‘landi.'); }}>
              <p className="dz-izoh m-0">{t('Akkaunt shart emas: reysni o‘zingiz uning nomidan yuritasiz. Telefonidan o‘zi yuritsin desangiz, loginini bog‘lang (u firmaga a’zo bo‘lishi kerak).')}</p>
              <div className="flex gap-2"><input className="dz-maydon flex-1" autoCapitalize="none" autoComplete="off" aria-label={`${h.ism}: ${t('Login')}`} placeholder={t('Login')} value={login} onChange={(e) => setLogin(e.target.value)} />
                <button type="submit" className="dz-btn shrink-0 !px-4" disabled={band || !login.trim()}>{t('Bog‘lash')}</button></div>
            </form>
            : <p className="dz-izoh m-0">{t('Akkaunt bog‘langan: reysni telefonidan yuritadi.')}</p>}
        </div>
      </details>
    </article>
  );
}

function YangiHaydovchi({ band, yoz }: { band: boolean; yoz: (f: () => PromiseLike<{ ok: boolean; code?: string }>, ok: string) => Promise<boolean> }) {
  const [ism, setIsm] = useState('');
  const [telefon, setTelefon] = useState('');
  const tel = telefonE164(telefon);
  /* Xato harf-harf emas: raqam to‘liq yozilgach aytiladi. */
  const telXato = !tel && telefon.replace(/\D/g, '').length >= 12;
  return (
    <form className="flex flex-col gap-2 border-t border-border pt-3" aria-label={t('Haydovchi qo‘shish')} onSubmit={(e) => { e.preventDefault(); if (!tel) return; void yoz(() => ytHaydovchiKarta(ism.trim(), tel), 'Haydovchi qo‘shildi.').then((ok) => { if (ok) { setIsm(''); setTelefon(''); } }); }}>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="dz-yorliq"><span>{t('Haydovchi ismi')}</span><input className="dz-maydon" maxLength={80} value={ism} onChange={(e) => setIsm(e.target.value)} /></label>
        <label className="dz-yorliq"><span>{t('Telefon')}</span><input className="dz-maydon" inputMode="tel" placeholder="+998 90 123 45 67" value={telefon} onChange={(e) => setTelefon(telefonNiqob(e.target.value))} aria-invalid={telXato} aria-describedby={telXato ? 'haydovchi-tel-xato' : undefined} /></label>
      </div>
      {telXato && <p id="haydovchi-tel-xato" role="alert" className="m-0 text-[13px] text-danger">{t('Bunday raqam yo‘q. +998 dan keyin 9 ta raqam yozing (masalan 90 123 45 67).')}</p>}
      <button type="submit" className="dz-btn dz-btn--keng dz-btn--asosiy" disabled={band || ism.trim().length < 2 || !tel}>{t('Haydovchi qo‘shish')}</button>
    </form>
  );
}
