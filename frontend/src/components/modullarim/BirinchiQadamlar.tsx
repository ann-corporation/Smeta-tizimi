/**
 * BirinchiQadamlar — yangi ish joyidagi direktorga «birinchi F-2 gacha 4 qadam» kartasi (sotuvga tayyorlash, 2026-12-14).
 *
 * Nega kerak: 2026-12-08 dan har foydalanuvchiga kirishda SHAXSIY ish joyi ochiladi (bonus token bilan). Shu sababli
 * `onboarding_kerak` doim false va eski «Sinov» oqimi (`t2_sinov_holat_v1`) hech kimga chiqmaydi — yangi mijoz «Bugun»
 * sahifasida qayerdan boshlashni ko'rmaydi. Bu karta haqiqiy holatdan (rahbar pulti: obyekt, smeta, F-2, F-3 sanoqlari)
 * keyingi BITTA amalni ko'rsatadi. Yangi server so'rovi YO'Q: mavjud `useRahbarPult` va token holati (akkaunt bilan bir kesh).
 * Birinchi F-2 tasdiqlangach yoki «yopish» bosilgach (shu brauzerda) ko'rinmaydi.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Route, X } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useRahbarPult } from '../../api/t2-rahbar-pult';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { tokenHolatOl } from '../../api/t2-token';
import { MODUL_TANLOV_KALIT, korildiYoz, tanlovSaqla, useModulTanlov } from '../../api/modullarim';
import { ASOSIY_QADAMLAR, QADAM_TUGMA, asosiyOqimMi, asosiyOqimTanlov, bajarilganQadamlar, keyingiQadam } from '../../lib/modullarim/asosiy-oqim';
import { HUJJAT_NARXLARI, TOKEN_SOM } from '../public-entry/narxlar';
import { t } from '../../i18n/til';

const yopiqKalit = (kid: number) => `fz-birinchi-qadamlar-yopiq:${kid}`;
function yopiqOl(kid: number): boolean {
  try { return localStorage.getItem(yopiqKalit(kid)) === '1'; } catch { return false; }
}

/** Og'irlik qoidasi (AGENTS §7): rahbar pulti og'ir so'rov — faqat obyektlari kam (yangi) ish joyida so'raladi.
 *  Obyektlar ro'yxati umumiy keshdan (ilova bo'ylab allaqachon o'qiladi), qo'shimcha so'rov emas. */
export const YANGI_ISH_JOYI_OBYEKT = 3;

/** O'rtacha F-2 necha token (ochiq saytdagi bilan bir manba). */
const F2_TOKEN = HUJJAT_NARXLARI[0].som / TOKEN_SOM;

export function BirinchiQadamlar({ className = '' }: { className?: string } = {}) {
  const k = useKompaniya();
  const kid = !k.globalRejim && k.joriy?.is_director ? k.joriy.id : null;
  const ob = useT2ObyektlarRoyxati(kid);
  const yangiMi = kid != null && !ob.yuklanmoqda && !ob.xato && ob.obyektlar.length <= YANGI_ISH_JOYI_OBYEKT;
  const pult = useRahbarPult(yangiMi ? kid : null);
  const token = useQuery({
    queryKey: ['akkaunt-token', kid],
    queryFn: async () => { const r = await tokenHolatOl(kid as number); if (!r.ok) throw new Error(r.error); return r.natija; },
    enabled: yangiMi, staleTime: 60_000,
  });
  const tanlov = useModulTanlov(kid);
  const qc = useQueryClient();
  const [yopiq, setYopiq] = useState(() => (kid != null ? yopiqOl(kid) : false));
  const [band, setBand] = useState(false);
  useEffect(() => { setYopiq(kid != null ? yopiqOl(kid) : false); }, [kid]);

  const d = pult.data;
  if (kid == null || !yangiMi || yopiq || !d || d.hujjat.f2_tasdiqlangan > 0) return null;
  const f2Soni = d.hujjat.f2_tasdiqlangan + d.hujjat.f2_qoralama + d.hujjat.f2_tekshiruvda;
  const bajarildi = bajarilganQadamlar({ obyektSoni: d.portfel.obyekt_soni, smetaBor: d.portfel.smeta != null, f2Soni, f3Soni: d.hujjat.f3_soni });
  const keyingi = keyingiQadam(bajarildi);
  if (keyingi < 0) return null;
  const qadam = ASOSIY_QADAMLAR[keyingi];
  const balans = token.data ? Math.max(0, Math.floor(token.data.balans)) : null;
  const soddami = asosiyOqimMi(tanlov.data?.tanlangan);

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

  return (
    <section className={`fz-card ${className}`} aria-labelledby="birinchi-qadamlar-sarlavha" data-testid="birinchi-qadamlar">
      <div className="fz-card__head">
        <div>
          <h2 id="birinchi-qadamlar-sarlavha" className="fz-card__title flex items-center gap-2"><Route size={16} aria-hidden="true" />{t('Birinchi F-2 gacha 4 qadam')}</h2>
          {balans != null && balans > 0 && <p className="fz-card__sub">{t('Hisobingizda {n} token — taxminan {m} ta F-2 ga yetadi.', { n: balans, m: Math.floor(balans / F2_TOKEN) })}</p>}
        </div>
        <button type="button" onClick={yop} aria-label={t('Birinchi qadamlarni yopish')} className="inline-flex h-7 w-7 items-center justify-center rounded text-text-dim hover:text-text">
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <ol className="m-0 list-none p-0">
        {ASOSIY_QADAMLAR.map((q, i) => {
          const tayyor = bajarildi[q.kod];
          const joriy = i === keyingi;
          return (
            <li key={q.kod} className={`flex items-center gap-3 px-4 py-2.5 ${joriy ? 'bg-accent/10' : ''}`} aria-current={joriy ? 'step' : undefined}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] tabular-nums ${tayyor ? 'text-emerald-400' : joriy ? 'bg-accent text-white' : 'border border-border text-text-dim'}`} aria-hidden="true">
                {tayyor ? <CheckCircle2 size={16} /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`text-[13px] ${joriy ? 'font-semibold text-text' : 'text-text'}`}>{t(q.nom)}</span>
                <span className="text-[12px] text-text-dim">{tayyor ? t('Bajarildi') : t(q.izoh)}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3">
        <Link to={qadam.yol} className="fz-btn fz-btn--primary" data-testid="birinchi-qadamlar-keyingi">{t(QADAM_TUGMA[qadam.kod])}</Link>
        {!soddami && tanlov.data && (
          <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void soddalashtir()}>
            {band ? <Loader2 className="animate-spin" size={14} aria-hidden="true" /> : null}{t('Menyuda faqat shu 4 qadam qolsin')}
          </button>
        )}
      </div>
    </section>
  );
}
