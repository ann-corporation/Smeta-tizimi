/**
 * Tarmoq (egasi 08.12, tartib 1-3): shaxsiy stol (kompaniyasiz kirish), odam/tashkilot topish (#943: global faqat @username yoki telefon;
 * tashkilot nom/STIR bo'yicha ochiq profil), hamkor so'rovi -> qabul, hamkorlarim va «Obyektlar» umumiy maydoni (munosabat bo'yicha).
 * Hammasi mavjud /api/tomon, /api/bitim, /api/shaxsiy-ish-joyi ustida; ruxsat va maxfiylik serverda. /q/tarmoq (qobiq sinov darvozasi ichida).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { hamkorlarOl, type Hamkor } from '../api/t2-katalog';
import { taklifgaJavob } from '../api/t2-tomon';
import { hamkorSurash, shaxsiyModulQoy, shaxsiyStolOl, SURASH_XATO, tomonQidir, umumiyObyektlarOl, type QidiruvOdam, type ShaxsiyStol, type TomonQidiruv, type UmumiyObyekt } from '../api/t2-ekotizim';
import { HAMKOR_XATO } from '../api/t2-katalog';
import { t } from '../i18n/til';
import { useT2ObyektlarRoyxati } from '../api/t2-obyektlar-kesh';
import { useUlashilgan } from './tomon/ulashilgan';
import { UlashilganRoyxat } from './tomon/UlashilganRoyxat';

const ROL_NOMI: Record<string, string> = { egasi: 'Egasi', buyurtmachi: 'Buyurtmachi', ijrochi: 'Ijrochi', nazoratchi: 'Nazoratchi', vakil: 'Vakil' };
const BOSQICH_NOMI: Record<string, string> = { qurilish: 'Qurilish', qabul: 'Topshirilgan' };
const h2 = 'mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim';
const tugma = 'rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50';

function holatMatni(h: QidiruvOdam['aloqa_holat']): string | null {
  if (h === 'faol') return t('Hamkor');
  if (h === 'men_taklif') return t('So‘rov yuborilgan');
  if (h === 'qarshi_taklif') return t('Sizga so‘rov yuborgan');
  return null;
}

export function TarmoqBolim() {
  const k = useKompaniya();
  const navigate = useNavigate();
  const kid = k.joriy?.id ?? null;
  const { obyektlar: oz } = useT2ObyektlarRoyxati(kid);
  const ulashilgan = useUlashilgan(kid, useMemo(() => new Set(oz.map((o) => o.id)), [oz]));
  const [stol, setStol] = useState<ShaxsiyStol | null>(null);
  const [hamkorlar, setHamkorlar] = useState<Hamkor[]>([]);
  const [obyektlar, setObyektlar] = useState<UmumiyObyekt[] | null>(null);
  const [soz, setSoz] = useState('');
  const [natija, setNatija] = useState<TomonQidiruv | null>(null);
  const [xabar, setXabar] = useState<string | null>(null);
  const [band, setBand] = useState(false);

  const yukla = useCallback(async () => {
    const s = await shaxsiyStolOl(); if (s.ok) setStol(s.natija);
    if (kid == null) return;
    const [h, o] = await Promise.all([hamkorlarOl(kid), umumiyObyektlarOl(kid)]);
    if (h.ok) setHamkorlar(h.natija.aloqalar ?? []);
    if (o.ok) setObyektlar(o.natija.obyektlar ?? []);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);

  const qidir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kid == null) return;
    if (soz.trim().length < 3) { setXabar(t(SURASH_XATO.SOZ_QISQA)); return; }
    setBand(true); setXabar(null);
    const r = await tomonQidir(kid, soz);
    setBand(false);
    if (r.ok) setNatija(r.natija); else setXabar(r.error);
  };
  const surash = async (qabulKid: number | null, belgi?: string) => {
    if (kid == null || qabulKid == null) return;
    const r = await hamkorSurash(kid, qabulKid, belgi);
    if (r.ok) { setXabar(t('So‘rov yuborildi')); await yukla(); const q = await tomonQidir(kid, soz); if (q.ok) setNatija(q.natija); return; }
    const kod = r.code ?? '';
    const m = HAMKOR_XATO[kod] ?? SURASH_XATO[kod];
    setXabar(m ? t(m) : r.error);
  };
  const javob = async (aloqaId: number, qaror: 'qabul' | 'rad') => {
    if (kid == null) return;
    const r = await taklifgaJavob(kid, aloqaId, qaror);
    setXabar(r.ok ? (qaror === 'qabul' ? t('Hamkorlik qabul qilindi') : t('So‘rov rad etildi')) : r.error);
    await yukla();
  };
  const modul = async (kod: string, joriy: string | undefined) => {
    const r = await shaxsiyModulQoy(kod, joriy === 'on' ? 'off' : 'on');
    setXabar(r.ok ? null : r.error);
    await yukla();
  };

  const kelgan = hamkorlar.filter((a) => a.holat === 'taklif' && !a.men_taklif_qildim);
  const faol = hamkorlar.filter((a) => a.holat === 'faol');

  return (
    <div className="h-full overflow-y-auto p-4" data-testid="tarmoq-bolim">
      <h1 className="mb-3 text-lg font-semibold">{t('Tarmoq')}</h1>
      {xabar && <p role="status" className="mb-3 rounded-md bg-surface-2 px-3 py-2 text-[15px]" data-testid="tarmoq-xabar">{xabar}</p>}

      {stol && (
        <section className="mb-6" data-testid="tarmoq-stol">
          <h2 className={h2}>{t('Mening ish joyim')}</h2>
          {stol.shaxsiy && <p className="text-[15px]">{t('Shaxsiy ish joyi')}: <b>{stol.shaxsiy.nom}</b></p>}
          {stol.kompaniyasiz && <p className="text-[15px] text-text-dim" data-testid="tarmoq-kompaniyasiz">{t('Kompaniya shart emas: shaxsiy ish joyingizda o‘zingiz uchun ishlashingiz mumkin. Kompaniyaga taklif orqali qo‘shilasiz.')}</p>}
          {stol.tashkilotlar.length > 0 && <p className="text-[15px] text-text-dim">{t('Tashkilotlar')}: {stol.tashkilotlar.map((x) => x.nom).join(', ')}</p>}
          {stol.kelgan_takliflar.length > 0 && <p className="text-[15px]" data-testid="tarmoq-kompaniya-takliflari">{t('Kompaniyaga takliflar')}: {stol.kelgan_takliflar.length}</p>}
          {stol.shaxsiy && stol.modullar.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" data-testid="tarmoq-modullar">
              {stol.modullar.map((m) => (
                <button key={m.kod} type="button" onClick={() => void modul(m.kod, m.holat)} aria-pressed={m.holat === 'on'}
                  className={`rounded-lg border px-3 py-1.5 text-sm ${m.holat === 'on' ? 'border-accent bg-accent-soft font-semibold' : 'border-border text-text-dim'}`}>{m.nom ?? m.kod}</button>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="mb-6" data-testid="tarmoq-qidiruv">
        <h2 className={h2}>{t('Odam yoki tashkilot topish')}</h2>
        <form onSubmit={qidir} className="flex gap-2">
          <input value={soz} onChange={(e) => setSoz(e.target.value)} aria-label={t('@username, telefon yoki tashkilot')} placeholder={t('@username, telefon yoki tashkilot')}
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" />
          <button type="submit" disabled={band} className={tugma}>{t('Topish')}</button>
        </form>
        <p className="mt-1 text-sm text-text-dim">{t('Odamni faqat @username yoki telefon bilan topasiz; ism bilan — faqat kontaktlaringiz ichida.')}</p>
        {natija && natija.odamlar.length === 0 && natija.tashkilotlar.length === 0 && <p className="mt-2 text-[15px] text-text-dim">{t('Hech narsa topilmadi.')}</p>}
        <ul className="mt-2 flex flex-col gap-2">
          {natija?.odamlar.map((o) => (
            <li key={`o${o.id}`} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" data-testid="tarmoq-odam">
              <span className="min-w-0 flex-1 truncate font-medium">{o.ism ?? o.username}{o.username ? <span className="text-text-dim"> @{o.username}</span> : null}</span>
              {holatMatni(o.aloqa_holat) ? <span className="text-sm text-text-dim">{holatMatni(o.aloqa_holat)}</span>
                : <button type="button" className={tugma} onClick={() => void surash(o.kompaniya_id, o.qidiruv_belgi)}>{t('Hamkor bo‘lish')}</button>}
            </li>
          ))}
          {natija?.tashkilotlar.map((o) => (
            <li key={`t${o.kompaniya_id}`} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" data-testid="tarmoq-tashkilot">
              <span className="min-w-0 flex-1 truncate font-medium">{o.nom}{o.hudud ? <span className="text-text-dim"> · {o.hudud}</span> : null}</span>
              {holatMatni(o.aloqa_holat) ? <span className="text-sm text-text-dim">{holatMatni(o.aloqa_holat)}</span>
                : <button type="button" className={tugma} onClick={() => void surash(o.kompaniya_id)}>{t('Hamkor bo‘lish')}</button>}
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6" data-testid="tarmoq-hamkorlar">
        <h2 className={h2}>{t('Hamkorlarim')}{faol.length ? ` · ${faol.length}` : ''}</h2>
        {kelgan.map((a) => (
          <div key={a.id} className="mb-2 flex items-center gap-2 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2.5 text-[15px]" data-testid="tarmoq-kelgan">
            <span className="min-w-0 flex-1 truncate font-medium">{a.qarshi_nom}</span>
            <button type="button" className={tugma} onClick={() => void javob(a.id, 'qabul')}>{t('Qabul qilish')}</button>
            <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-2" onClick={() => void javob(a.id, 'rad')}>{t('Rad etish')}</button>
          </div>
        ))}
        {faol.length === 0 && kelgan.length === 0 && <p className="text-[15px] text-text-dim">{t('Hali hamkor yo‘q.')}</p>}
        <ul className="flex flex-col gap-2">{faol.map((a) => <li key={a.id} className="rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]">{a.qarshi_nom}</li>)}</ul>
      </section>

      <section data-testid="tarmoq-obyektlar">
        <h2 className={h2}>{t('Obyektlar umumiy maydoni')}{obyektlar ? ` · ${obyektlar.length}` : ''}</h2>
        {obyektlar && obyektlar.length === 0 && ulashilgan.royxat.length === 0 && !ulashilgan.yuklanmoqda && <p className="text-[15px] text-text-dim">{t('Siz bog‘langan obyekt yo‘q.')}</p>}
        {/* Aloqa grantlari bilan ochilgan obyektlar bu ro'yxatga kirmaydi (u bitim bo'yicha): hamkor «yo'q» deb o'ylamasin. */}
        {obyektlar && obyektlar.length === 0 && <UlashilganRoyxat u={ulashilgan} />}
        <ul className="flex flex-col gap-2">
          {obyektlar?.map((o) => {
            /* Har element qaysi ish joyimniki ekani yozilgan; joriy ish joyida bo'lmasa bir bosishda o'tib ochiladi. */
            const shu = o.munosabatlar.some((m) => m.kompaniya_id === kid);
            const joylar = [...new Map(o.munosabatlar.map((m) => [m.kompaniya_id, m.kompaniya_nom])).entries()];
            const [boshqaId, boshqaNom] = joylar[0] ?? [null, null];
            return (
            <li key={o.obyekt_id} className="rounded-lg border border-border bg-surface px-3 py-2.5 text-[15px]" data-testid="tarmoq-obyekt">
              <Link to={`/q/bosh?o=${o.obyekt_id}`} className="font-medium hover:underline">{o.nom}</Link>
              <span className="ml-2 text-sm text-text-dim">{t(BOSQICH_NOMI[o.bosqich] ?? o.bosqich)}{o.boshqaruvchi ? ` · ${o.boshqaruvchi}` : ''}</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {o.munosabatlar.map((m, i) => (
                  <span key={i} className="rounded-full bg-surface-2 px-2 py-0.5 text-sm" title={m.bitim_nom ?? undefined}>{t(ROL_NOMI[m.rol] ?? m.rol)}{m.sabab === 'bitim' ? ` · ${m.kompaniya_nom}` : ''}</span>
                ))}
              </div>
              {joylar.length > 0 && <p className="mt-1 text-sm text-text-dim" data-testid="tarmoq-ish-joyi">{t('Ish joyi')}: {joylar.map((x) => x[1]).join(', ')}</p>}
              {!shu && boshqaId != null && (
                <button type="button" className={`${tugma} mt-2`} data-testid={`tarmoq-otib-${o.obyekt_id}`} onClick={() => { k.tanla(boshqaId); navigate(`/q/bosh?o=${o.obyekt_id}`); }}>
                  {t('{kompaniya} ish joyiga o‘tib ochish', { kompaniya: boshqaNom ?? '' })}
                </button>
              )}
            </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
