/** «Asboblar» tepasi: tomon turi bo'yicha tez havolalar; kompaniya turi belgilanmagan bo'lsa bir bosishli tanlov (bir marta). */
import { useCallback, useContext, useEffect, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { faoliyatOl, faoliyatSaqla } from '../../api/t2-katalog';
import { t } from '../../i18n/til';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { sahifaKalitKorinadi } from '../reestr';
import { profillar, TOMON_PROFILLARI_KORINISH, type TomonProfili } from './asbobProfil';

const keyinKaliti = (kid: number) => `fz-tomon-turi-keyin:${kid}`;
type Tur = { kid: number; yonalishlar: string[]; tashkilot: boolean };
const keyinOl = (kid: number) => { try { return localStorage.getItem(keyinKaliti(kid)) === '1'; } catch { return false; } };

/** Kompaniya turi (mavjud faoliyat o'qishi). `soraladi` — tur yo'q va shu foydalanuvchi saqlay oladi. Server javob bermasa jim: tartib o'zgarmaydi. */
export function useTomonTuri() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const saqlayOladi = !!k.joriy?.is_director || !!k.superadmin;
  /* Oxirgi javob so'rov keshida: asboblar qayta ochilganda kartalar birinchi chizishdayoq o'z joyida turadi. */
  const kesh = useContext(QueryClientContext);
  const keshdan = kid != null ? kesh?.getQueryData<Tur>(['tomon-faoliyat', kid]) ?? null : null;
  const [h, setH] = useState<Tur | null>(keshdan);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [keyin, setKeyin] = useState(false);
  const [javobKid, setJavobKid] = useState<number | null>(null);

  useEffect(() => {
    let faol = true;
    setH(kid != null ? kesh?.getQueryData<Tur>(['tomon-faoliyat', kid]) ?? null : null); setXato(''); setKeyin(kid != null && keyinOl(kid));
    if (kid == null) return;
    void faoliyatOl(kid).then((r) => {
      if (faol) setJavobKid(kid);
      if (faol && r.ok && Array.isArray(r.natija?.faoliyat)) {
        const yangi: Tur = { kid, yonalishlar: r.natija.faoliyat.map((x) => x.yonalish), tashkilot: r.natija.turi !== 'shaxsiy' };
        kesh?.setQueryData(['tomon-faoliyat', kid], yangi);
        setH(yangi);
      }
    });
    return () => { faol = false; };
  }, [kid, kesh]);

  const mos = h && h.kid === kid ? h : null;
  const tanla = useCallback(async (p: TomonProfili) => {
    if (kid == null || band) return;
    setBand(true); setXato('');
    const r = await faoliyatSaqla(kid, [{ yonalish: p.yonalish, hudud: null, izoh: null }]);
    setBand(false);
    if (r.ok) { const yangi: Tur = { kid, yonalishlar: [p.yonalish], tashkilot: true }; kesh?.setQueryData(['tomon-faoliyat', kid], yangi); setH(yangi); } else setXato(r.error);
  }, [kid, band, kesh]);
  const keyinroq = () => { if (kid == null) return; try { localStorage.setItem(keyinKaliti(kid), '1'); } catch { /* ixtiyoriy */ } setKeyin(true); };

  return { kutilmoqda: kid != null && javobKid !== kid && !mos, profil: profillar(mos?.yonalishlar ?? []),soraladi: !!mos && mos.tashkilot && mos.yonalishlar.length === 0 && saqlayOladi && !keyin, tanla, keyinroq, band, xato };
}

export function TomonIshingiz({ tur, nk }: { tur: ReturnType<typeof useTomonTuri>; nk: NavKontekst }) {
  const havolalar = [...new Map(tur.profil.flatMap((p) => p.havolalar).map((h) => [h.sahifa, h])).values()]
    .flatMap((h) => { const s = sahifaKalitKorinadi(h.sahifa, nk); return s ? [{ ...h, yol: s.qobiqYol }] : []; });
  const chip = 'inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-[14px] font-medium hover:bg-surface-3 disabled:opacity-50';
  if (tur.soraladi) {
    return (
      <section className="mb-5 rounded-xl border border-accent/40 bg-accent-soft p-3" data-testid="tomon-turi-sorov">
        <p className="text-[15px] font-semibold">{t('Kompaniyangiz qurilishda kim?')}</p>
        <p className="mb-2 text-[13px] text-text-dim">{t('Bir marta tanlang: sizga kerakli asboblar birinchi turadi.')}</p>
        <div className="flex flex-wrap gap-2">
          {TOMON_PROFILLARI_KORINISH.map((p) => <button key={p.kod} type="button" disabled={tur.band} data-testid={`tomon-turi-${p.kod}`} className={chip} onClick={() => void tur.tanla(p)}>{t(p.nom)}</button>)}
          <button type="button" className="min-h-11 px-3 text-[14px] text-text-dim underline" onClick={tur.keyinroq}>{t('Keyinroq')}</button>
        </div>
        {tur.xato && <p role="alert" className="mt-2 text-[13px] text-danger">{tur.xato}</p>}
      </section>
    );
  }
  if (tur.profil.length === 0) return null;
  return (
    <section className="mb-4" data-testid="tomon-ishingiz">
      <p className="mb-2 text-[13px] text-text-dim">{t('Sizning turingiz')}: <b className="text-text">{tur.profil.map((p) => t(p.nom)).join(', ')}</b></p>
      {havolalar.length > 0 && <div className="flex flex-wrap gap-2">{havolalar.map((h) => <Link key={h.sahifa} to={h.yol} data-testid={`tomon-havola-${h.sahifa}`} className={chip}>{t(h.nom)}</Link>)}</div>}
    </section>
  );
}
