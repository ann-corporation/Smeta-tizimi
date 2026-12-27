/**
 * OlchovMaydonlari.tsx — sinov turi katalogidagi maydonlar (ikki forma uchun bitta): uchtagacha kub va o‘rtacha,
 * yosh sanalardan hisoblanadi («O‘zgartirish» bilan), xato maydon ostida.
 */
import type { SinovMaydon } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';
import { inp } from '../zakazchik/tomon-yordam';
import { MaydonXato } from './holat';
import { KUB_KALIT, KUB_MAYDON, ortacha, yoshKun } from './protokol-tekshiruv';

export function OlchovMaydonlari({ maydonlar, qiymat, setQiymat, kublar, setKublar, sana, yoshQolda, setYoshQolda, xato, yoshli }: {
  maydonlar: readonly SinovMaydon[]; qiymat: Record<string, string>; setQiymat: (k: string, v: string) => void;
  kublar: string[]; setKublar: (v: string[]) => void; sana: string; yoshQolda: boolean; setYoshQolda: (v: boolean) => void;
  xato: Record<string, string>;
  /** Erta yoshdagi sinov: talab faqat shu yosh uchun kiritilgan qiymatdan (qo'lda yozilmaydi). */
  yoshli?: { erta: boolean; yosh: number | null; mpa: string };
}) {
  const hisob = yoshKun(qiymat.quyma_sana, sana);
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {maydonlar.filter((m) => !KUB_MAYDON.test(m.kalit)).map((m) => {
        const nom = `${t(m.nom)}${m.birlik ? ` (${m.birlik})` : ''}${m.majburiy ? ' *' : ''}`;
        if (m.kalit === KUB_KALIT) {
          const o = ortacha(kublar);
          return (
            <fieldset key={m.kalit} className="min-w-0 text-xs text-text-dim md:col-span-2">
              <legend>{nom}</legend>
              <div className="mt-1 grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => (
                <input key={i} inputMode="decimal" className={`${inp} block w-full min-w-0`} aria-label={`${i + 1}-${t('kub')}`} placeholder={`${i + 1}-${t('kub')}`}
                  value={kublar[i] ?? ''} onChange={(e) => setKublar([0, 1, 2].map((j) => (j === i ? e.target.value : kublar[j] ?? '')))} />))}</div>
              <p className="mt-1" data-testid="kub-ortacha">{t('O‘rtacha')}: <b className="tabular-nums">{o == null ? '—' : o}</b>{o == null ? '' : ` ${m.birlik ?? ''}`}</p>
              <MaydonXato kalit={m.kalit} matn={xato[m.kalit]} />
            </fieldset>);
        }
        if (m.kalit === 'talab_mpa' && yoshli?.erta) {
          return (
            <div key={m.kalit} className="text-xs text-text-dim" data-testid="yosh-talab">{t('{n} kunlik talab (MPa)', { n: yoshli.yosh ?? 0 })}
              <p className="mt-1 text-[13px] text-text"><b className="tabular-nums">{yoshli.mpa || t('kiritilmagan')}</b></p></div>);
        }
        if (m.kalit === 'yosh_kun' && hisob != null && !yoshQolda) {
          return (
            <div key={m.kalit} className="text-xs text-text-dim">{nom}
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-text"><b className="tabular-nums" data-testid="yosh-hisob">{hisob}</b>
                <span className="text-[11px] text-text-dim">{t('sinov sanasi − quyma sanasi')}</span>
                <button type="button" className="text-[11px] text-accent underline" onClick={() => { setQiymat(m.kalit, String(hisob)); setYoshQolda(true); }}>{t('O‘zgartirish')}</button></p>
              <MaydonXato kalit={m.kalit} matn={xato[m.kalit]} />
            </div>);
        }
        return (
          <label key={m.kalit} className="min-w-0 text-xs text-text-dim">{nom}
            <input type={m.tur === 'sana' ? 'date' : 'text'} inputMode={m.tur === 'son' ? 'decimal' : undefined} className={`${inp} mt-1 block w-full`} aria-invalid={!!xato[m.kalit]}
              value={qiymat[m.kalit] ?? ''} onChange={(e) => setQiymat(m.kalit, e.target.value)} />
            <MaydonXato kalit={m.kalit} matn={xato[m.kalit]} /></label>);
      })}
    </div>
  );
}
