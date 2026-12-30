/**
 * BirinchiQadamlar - yangi ish joyidagi direktorga «faollashtirish cheklisti» (2026-12-15).
 *
 * Nega: prod (30 kun) - 21 kompaniyadan 3 tasi obyekt yaratgan, 0 tasi F-2, 0 tasi hamkasb taklif qilgan. Cheklist HAQIQIY ma'lumotdan
 * (`faollik_holat_v1`, bitta yengil `stable` RPC): obyekt yaratildi, smeta yuklandi (faol qatorlar), telefon tasdiqlandi (bonus),
 * birinchi F-2, hamkasb taklif qilindi. NAMUNA obyekt haqiqiy hisoblanmaydi. Har qadamda BITTA tugma; asosiy to'rt qadam tugagach yo'qoladi.
 * «Namuna obyekt yaratish» - bir bosishda smeta + fakt + F-2 qoralama (token yechilmaydi; server: t2_namuna_obyekt_yarat_v1).
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useFaqatLab } from '../../qobiq/tomon/useFaqatLab';
import { NamunaEslatma } from '../../admin/laboratoriya/NamunaEslatma';
import { usePartiya } from '../../qobiq/tomon/tomonPartiya';
import { PartiyaQadamlar } from './PartiyaQadamlar';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Route, X } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { tokenHolatOl } from '../../api/t2-token';
import { useFaollikHolat, useFaollikYangila, namunaOchir, namunaYarat, type FaollikHolat } from '../../api/t2-faollik';
import { MODUL_TANLOV_KALIT, korildiYoz, tanlovSaqla, useModulTanlov } from '../../api/modullarim';
import { asosiyOqimMi, asosiyOqimTanlov } from '../../lib/modullarim/asosiy-oqim';
import { HUJJAT_NARXLARI, TOKEN_SOM } from '../public-entry/narxlar';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

const yopiqKalit = (kid: number) => `fz-birinchi-qadamlar-yopiq:${kid}`;
function yopiqOl(kid: number): boolean {
  try { return localStorage.getItem(yopiqKalit(kid)) === '1'; } catch { return false; }
}

/** O'rtacha F-2 necha token (ochiq saytdagi bilan bir manba). */
const F2_TOKEN = HUJJAT_NARXLARI[0].som / TOKEN_SOM;

type QadamKod = 'obyekt' | 'smeta' | 'telefon' | 'f2' | 'taklif';
export type Qadam = { kod: QadamKod; nom: string; izoh: string; yol: string; tugma: string; bonus?: boolean };

/** Tartib: obyekt, smeta, telefon (bonus), F-2, hamkasb. Matnlar t() kalitlari (o'zbek lotin). */
export const FAOLLIK_QADAMLAR: readonly Qadam[] = [
  { kod: 'obyekt', nom: 'Obyekt yaratildi', izoh: 'Birinchi obyektingizni oching', yol: '/admin/obyektlar', tugma: 'Obyekt yaratish' },
  { kod: 'smeta', nom: 'Smeta yuklandi', izoh: 'Excel smetani yuklang (import bepul)', yol: '/admin/obyektlar', tugma: 'Smetani yuklash' },
  { kod: 'telefon', nom: 'Telefon tasdiqlandi', izoh: 'Bonus: hisobingiz xavfsizroq bo‘ladi', yol: '/admin/akkaunt', tugma: 'Telefonni tasdiqlash', bonus: true },
  { kod: 'f2', nom: 'Birinchi F-2', izoh: 'Faktdan F-2 qoralamasini tayyorlang (qoralama bepul)', yol: '/admin/f2-tayyorlash', tugma: 'F-2 tayyorlash' },
  { kod: 'taklif', nom: 'Hamkasb taklif qilindi', izoh: 'PTO, prorab yoki buxgalterni taklif qiling', yol: '/admin/kompaniya', tugma: 'Hamkasb taklif qilish' },
];

/** Cheklist ko'rinishi kerakmi: hamma ASOSIY qadam tayyor bo'lsa - yo'q (telefon bonus, kutilmaydi). */
export const faollikKorinsinmi = (h: FaollikHolat | undefined): h is FaollikHolat => !!h && !h.tayyor;

/** Laboratoriyaga smeta/F-2 cheklisti berilmaydi — o'rniga sinov eslatmasi (bugungi va o'tib ketgan sinovlar). */
export function BirinchiQadamlar({ className = '' }: { className?: string } = {}) {
  const k = useKompaniya();
  const navigate = useNavigate();
  const labKid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const lab = useFaqatLab(labKid);
  const partiya = usePartiya(labKid);
  if (!lab && partiya && partiya !== 'laboratoriya') return <PartiyaQadamlar partiya={partiya} className={className} />;
  if (lab && labKid != null) {
    return <div className={className}><NamunaEslatma kompaniyaId={labKid} onOchish={() => { try { sessionStorage.setItem('qurai-lab-rejim', 'namuna'); } catch { /* ixtiyoriy */ } navigate('/admin/laboratoriya'); }} /></div>;
  }
  return <Cheklist className={className} />;
}

function Cheklist({ className }: { className: string }) {
  const k = useKompaniya();
  const kid = !k.globalRejim && k.joriy?.is_director ? k.joriy.id : null;
  const holat = useFaollikHolat(kid);
  const yangila = useFaollikYangila();
  const token = useQuery({
    queryKey: ['akkaunt-token', kid],
    queryFn: async () => { const r = await tokenHolatOl(kid as number); if (!r.ok) throw new Error(r.error); return r.natija; },
    enabled: kid != null && faollikKorinsinmi(holat.data), staleTime: 60_000,
  });
  const tanlov = useModulTanlov(kid);
  const qc = useQueryClient();
  const [yopiq, setYopiq] = useState(() => (kid != null ? yopiqOl(kid) : false));
  const [band, setBand] = useState(false);
  const [namunaBand, setNamunaBand] = useState(false);
  useEffect(() => { setYopiq(kid != null ? yopiqOl(kid) : false); }, [kid]);

  const h = holat.data;
  if (kid == null || yopiq || !faollikKorinsinmi(h)) return null;
  const balans = token.data ? Math.max(0, Math.floor(token.data.balans)) : null;
  const soddami = asosiyOqimMi(tanlov.data?.tanlangan);
  const tayyor = (q: Qadam) => h[q.kod];
  const joriyKod = h.keyingi;

  function yop() {
    try { localStorage.setItem(yopiqKalit(kid as number), '1'); } catch { /* xotira yopiq */ }
    setYopiq(true);
  }
  async function soddalashtir() {
    if (!tanlov.data) return;
    setBand(true);
    try {
      const r = await tanlovSaqla(kid as number, asosiyOqimTanlov(tanlov.data));
      korildiYoz(kid as number);
      qc.setQueryData([MODUL_TANLOV_KALIT, kid], r);
    } finally { setBand(false); }
  }
  async function namunaYaratTugma() {
    setNamunaBand(true);
    try {
      const r = await namunaYarat(kid as number);
      if (r.ok) { toast(t('Namuna obyekt tayyor: smeta, fakt va F-2 qoralama. Token yechilmadi.'), 'ok'); yangila(); }
      else toast(r.error || r.xabar || t('Namuna obyektni yaratib bo‘lmadi.'), 'danger');
    } finally { setNamunaBand(false); }
  }
  async function namunaOchirTugma() {
    if (h?.namuna_obyekt_id == null) return;
    setNamunaBand(true);
    try {
      const r = await namunaOchir(kid as number, h.namuna_obyekt_id);
      if (r.ok) { toast(t('Namuna obyekt o‘chirildi.'), 'ok'); yangila(); }
      else toast(r.error || r.xabar || t('Namunani o‘chirib bo‘lmadi.'), 'danger');
    } finally { setNamunaBand(false); }
  }

  return (
    <section className={`fz-card ${className}`} aria-labelledby="birinchi-qadamlar-sarlavha" data-testid="birinchi-qadamlar">
      <div className="fz-card__head">
        <div>
          <h2 id="birinchi-qadamlar-sarlavha" className="fz-card__title flex items-center gap-2"><Route size={16} aria-hidden="true" />{t('Birinchi qadamlar')}</h2>
          {balans != null && balans > 0 && <p className="fz-card__sub">{t('Hisobingizda {n} token — taxminan {m} ta F-2 ga yetadi.', { n: balans, m: Math.floor(balans / F2_TOKEN) })}</p>}
        </div>
        <button type="button" onClick={yop} aria-label={t('Birinchi qadamlarni yopish')} className="inline-flex h-7 w-7 items-center justify-center rounded text-text-dim hover:text-text">
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <ol className="m-0 list-none p-0">
        {FAOLLIK_QADAMLAR.map((q, i) => {
          const bajarildi = tayyor(q);
          const joriy = q.kod === joriyKod;
          return (
            <li key={q.kod} data-testid={`faollik-${q.kod}`} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${joriy ? 'bg-accent/10' : ''}`} aria-current={joriy ? 'step' : undefined}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] tabular-nums ${bajarildi ? 'text-emerald-400' : joriy ? 'bg-accent text-white' : 'border border-border text-text-dim'}`} aria-hidden="true">
                {bajarildi ? <CheckCircle2 size={16} /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`text-[13px] ${joriy ? 'font-semibold text-text' : 'text-text'}`}>{t(q.nom)}{q.bonus ? <span className="ml-2 text-[11px] text-text-dim">{t('bonus')}</span> : null}</span>
                <span className="text-[12px] text-text-dim">{bajarildi ? t('Bajarildi') : t(q.izoh)}</span>
              </span>
              {!bajarildi && (
                <Link to={q.yol} className={`fz-btn fz-btn--sm ${joriy ? 'fz-btn--primary' : 'fz-btn--ghost'}`} data-testid={joriy ? 'birinchi-qadamlar-keyingi' : `faollik-tugma-${q.kod}`}>{t(q.tugma)}</Link>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3">
        {!h.obyekt && h.namuna_obyekt_id == null && (
          <button type="button" className="fz-btn fz-btn--ghost" disabled={namunaBand} onClick={() => void namunaYaratTugma()} data-testid="namuna-yarat">
            {namunaBand ? <Loader2 className="animate-spin" size={14} aria-hidden="true" /> : null}{t('Namuna obyekt yaratish')} · {t('0 token')}
          </button>
        )}
        {h.namuna_obyekt_id != null && (
          <>
            <Link to="/admin/obyektlar" className="fz-btn fz-btn--ghost" data-testid="namuna-korish">{t('Namunani ko‘rish')}</Link>
            <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={namunaBand} onClick={() => void namunaOchirTugma()} data-testid="namuna-ochir">
              {namunaBand ? <Loader2 className="animate-spin" size={14} aria-hidden="true" /> : null}{t('Namuna — o‘chirish')}
            </button>
          </>
        )}
        {!soddami && tanlov.data && (
          <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void soddalashtir()}>
            {band ? <Loader2 className="animate-spin" size={14} aria-hidden="true" /> : null}{t('Menyuni soddalashtirish (asosiy oqim)')}
          </button>
        )}
      </div>
    </section>
  );
}
