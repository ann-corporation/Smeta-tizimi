/**
 * Yuqori panel: Claude uslubidagi limit halqasi (egasi 18.12.2026). Ichi 5 soatlik oyna foizi bilan to'lib boradi;
 * 80%+ ogohlantirish, 100% xavf rangi. Bosilganda popover: 5 soatlik va haftalik limit (foiz + tiklanish), reja, ortiqcha kaliti.
 * Faol obuna yo'q yoki RPC yo'q/xato (prod migratsiyasi hali qo'llanmagan) — halqa JIMGINA yashirinadi (xato ko'rsatilmaydi).
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { balansTingla } from '../lib/token/balans-signal';
import { obunaHolatOl, obunaOrtiqcha, obunaOzgardi, obunaTingla, obunaXato, sanaQisqa, tiklanishMatni, type LimitOyna, type ObunaHolat } from '../api/t2-obuna';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';

const KALIT = 'qobiq-obuna';
const STALE_MS = 60_000;
const YANGI_MS = 3_000;

export type LimitHolat = 'normal' | 'ogoh' | 'xavf';
export const limitHolati = (foiz: number): LimitHolat => (foiz >= 100 ? 'xavf' : foiz >= 80 ? 'ogoh' : 'normal');

function useObunaHolat(kompaniyaId: number | null) {
  const qc = useQueryClient();
  const q = useQuery<ObunaHolat | null>({
    queryKey: [KALIT, kompaniyaId],
    enabled: kompaniyaId != null,
    staleTime: STALE_MS,
    retry: false,
    queryFn: async () => {
      const r = await obunaHolatOl(kompaniyaId as number);
      return r.ok ? r.natija : null;   // RPC yo'q/xato — null: halqa yashirin, xato ko'rsatilmaydi
    },
  });
  /* Token sarfi/o'qish (balans signali) va obuna o'zgarishi: qayta o'qish. Davriy so'rov yo'q; yangi o'qilgan bo'lsa — takror emas. */
  useEffect(() => {
    const yangila = () => {
      const h = qc.getQueryState([KALIT, kompaniyaId]);
      if (h?.dataUpdatedAt && Date.now() - h.dataUpdatedAt < YANGI_MS) return;
      void qc.invalidateQueries({ queryKey: [KALIT] });
    };
    const a = balansTingla(yangila);
    const b = obunaTingla(() => { void qc.invalidateQueries({ queryKey: [KALIT] }); });
    return () => { a(); b(); };
  }, [qc, kompaniyaId]);
  return q.data ?? null;
}

const R = 8; const C = 2 * Math.PI * R;

function Halqa({ foiz, holat }: { foiz: number; holat: LimitHolat }) {
  const rang = holat === 'xavf' ? 'text-danger' : holat === 'ogoh' ? 'text-warn' : 'text-accent';
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className={rang}>
      <circle cx="11" cy="11" r={R} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <circle cx="11" cy="11" r={R} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" transform="rotate(-90 11 11)"
        strokeDasharray={`${(C * foiz) / 100} ${C}`} />
    </svg>
  );
}

function LimitQator({ nom, o }: { nom: 'soat5' | 'hafta'; o: LimitOyna | null }) {
  if (!o) return null;
  const f = Math.round(o.foiz);
  const v = nom === 'soat5' ? tiklanishMatni(o.tiklanadi) : (sanaQisqa(o.tiklanadi) || tiklanishMatni(o.tiklanadi));
  const matn = nom === 'soat5'
    ? (v ? t('5 soatlik limit — {f}% · {v} da tiklanadi', { f, v }) : t('5 soatlik limit — {f}%', { f }))
    : (v ? t('Haftalik limit — {f}% · {v} da tiklanadi', { f, v }) : t('Haftalik limit — {f}%', { f }));
  return <p className="text-[13px] text-text" data-testid={`limit-${nom}`}>{matn}</p>;
}

export function LimitHalqa({ kompaniyaId }: { kompaniyaId: number | null }) {
  const h = useObunaHolat(kompaniyaId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ochiq, setOchiq] = useState(false);
  const [band, setBand] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ochiq) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOchiq(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOchiq(false); };
    document.addEventListener('mousedown', f); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', esc); };
  }, [ochiq]);
  if (!h || !h.obuna || !h.oyna_5soat || kompaniyaId == null) return null;

  const foiz = Math.round(h.oyna_5soat.foiz);
  const holat = limitHolati(foiz);
  const tugaydi = sanaQisqa(h.obuna.tugaydi);
  const ortiqchaAlmashtir = async () => {
    if (!h.obuna || band) return;
    const yangi = !h.obuna.ortiqcha_ruxsat;
    setBand(true);
    const yangiHolat: ObunaHolat = { ...h, obuna: { ...h.obuna, ortiqcha_ruxsat: yangi } };
    qc.setQueryData([KALIT, kompaniyaId], yangiHolat);
    const r = await obunaOrtiqcha({ kompaniyaId, ruxsat: yangi });
    setBand(false);
    if (!r.ok) { qc.setQueryData([KALIT, kompaniyaId], h); toast(obunaXato(r), 'danger'); return; }
    obunaOzgardi();
  };
  const git = (yol: string) => { setOchiq(false); navigate(yol); };
  const sarlavha = t('5 soatlik limit — {f}%', { f: foiz });

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button type="button" data-testid="limit-halqa" data-holat={holat} aria-haspopup="dialog" aria-expanded={ochiq} title={sarlavha} aria-label={sarlavha}
        onClick={() => setOchiq((o) => !o)}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-3 ${holat === 'xavf' ? 'text-danger' : holat === 'ogoh' ? 'text-warn' : 'text-accent'}`}>
        <Halqa foiz={foiz} holat={holat} />
      </button>
      {ochiq && (
        <div role="dialog" aria-label={t('Obuna limiti')} data-testid="limit-popover"
          className="absolute right-0 z-30 mt-1 flex w-72 flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-[var(--shadow-pop)]">
          <LimitQator nom="soat5" o={h.oyna_5soat} />
          <LimitQator nom="hafta" o={h.hafta} />
          <p className="border-t border-border pt-2 text-[12px] text-text-dim" data-testid="limit-reja">
            {tugaydi ? t('{nom} · {v} gacha', { nom: h.obuna.nom, v: tugaydi }) : h.obuna.nom}
          </p>
          {h.obuna.boshqara_oladi && (
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] text-text">
              <span>{t('Ortiqcha uchun balansdan yechish')}</span>
              <input type="checkbox" role="switch" data-testid="limit-ortiqcha" checked={h.obuna.ortiqcha_ruxsat} disabled={band} onChange={() => void ortiqchaAlmashtir()} />
            </label>
          )}
          <div className="flex flex-wrap gap-2 border-t border-border pt-2 text-[13px]">
            <button type="button" data-testid="limit-token-sotib" className="text-accent-text underline" onClick={() => git('/q/a/tokenlar')}>{t('Token sotib olish')}</button>
            <button type="button" data-testid="limit-reja-ozgartir" className="text-accent-text underline" onClick={() => git('/q/a/tokenlar#obuna')}>{t('Rejani o‘zgartirish')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
