/** Jarvis javobi — savol xabarining tagida: avval rasm yoki bitta xulosa, qolgani «Batafsil» ichida, keyin manbaga o'tish tugmalari. Faqat so'ragan odam ko'radi. */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Components } from 'react-markdown';
import { ArrowRight, Lock, RotateCw, Sparkles } from 'lucide-react';
import { t } from '../../i18n/til';
import { aiXatoMatni, ichkiYolmi, Markdown } from '../../umumiy/ui/AiMatn';
import { KartaTanasi } from '../../components/vizual/RahbarKartalari';
import { HujjatKarta } from '../HujjatKarta';
import { dalilKorinishi, javobBolagi } from './chaqiruv';
import type { JarvisJavob } from './javoblar';

const havola = 'inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-[13px] font-semibold text-[var(--accent-text)] hover:bg-surface-2';
const BOGLA: Components = {
  a: ({ href, children }) => {
    if (!ichkiYolmi(href)) return <>{children}</>;
    return <Link to={href} className="underline">{children}</Link>;
  },
};
const Matn = ({ m }: { m: string }) => <div className="flex flex-col gap-2 break-words [&_li]:ml-4 [&_ol]:list-decimal [&_p]:m-0 [&_ul]:list-disc"><Markdown matn={m} bogla={BOGLA} /></div>;

function Tayyor({ j }: { j: Extract<JarvisJavob, { holat: 'tayyor' }> }) {
  const d = useMemo(() => dalilKorinishi(j.yakun.dalil), [j.yakun.dalil]);
  const b = useMemo(() => (d.rasm ? { bosh: null, qolgan: j.matn } : javobBolagi(j.matn)), [d.rasm, j.matn]);
  const sahifalar = (Array.isArray(j.yakun.sahifalar) ? j.yakun.sahifalar : []).filter((s) => ichkiYolmi(s?.yol) && s.yol !== d.toliq).slice(0, 3);
  return (<>
    {d.rasm && <KartaTanasi id={d.rasm} kid={j.kompaniyaId} />}
    {b.bosh && <Matn m={b.bosh} />}
    {b.qolgan && <details className="text-[14px]"><summary className="min-h-[36px] cursor-pointer py-1.5 text-[13px] font-semibold text-[var(--accent-text)]">{t('Batafsil')}</summary><Matn m={b.qolgan} /></details>}
    {d.kartalar.map((k) => <HujjatKarta key={k.id} havola={k} />)}
    {(d.toliq || sahifalar.length > 0) && (
      <div className="flex flex-wrap gap-2" data-testid="jarvis-manbalar">
        {d.toliq && <Link className={havola} to={d.toliq}>{t('To‘liq ko‘rish')}<ArrowRight size={14} aria-hidden="true" /></Link>}
        {sahifalar.map((s) => <Link key={s.yol} className={havola} to={s.yol}>{s.nom}<ArrowRight size={14} aria-hidden="true" /></Link>)}
      </div>
    )}
    <p className="m-0 text-[11.5px] text-text-dim">{[d.kompaniya ? t('Butun kompaniya bo‘yicha') : j.obyekt, j.yakun.model === 'local' ? t('Tizim hisobidan, token sarflanmadi') : t('AI javobi, token limitingizdan olindi')].filter(Boolean).join(' · ')}</p>
  </>);
}

export default function JarvisJavobi({ j, onQayta }: { j: JarvisJavob; onQayta(): void }) {
  return (
    <div className="mt-1 flex px-2 md:px-4" data-testid="jarvis-javobi">
      <div className="flex w-full max-w-[36rem] flex-col gap-2 rounded-2xl border border-border bg-surface px-3 py-2.5 text-[15px] leading-snug text-text" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-[13px]"><span className="flex items-center gap-1.5 font-semibold text-[var(--accent-text)]"><Sparkles size={15} aria-hidden="true" />{t('Jarvis')}</span>
          <span className="flex items-center gap-1 text-[11.5px] text-text-dim"><Lock size={12} aria-hidden="true" />{t('Faqat sizga ko‘rinadi')}</span></div>
        {j.holat === 'kutilmoqda' && (j.matn ? <Matn m={j.matn} /> : <p className="m-0 animate-pulse text-[14px] text-text-dim">{j.qadam ? t(j.qadam) : t('Qarayapman…')}</p>)}
        {j.holat === 'tayyor' && <Tayyor j={j} />}
        {j.holat === 'xato' && <div role="alert"><p className="m-0">{t('Javob bera olmadim: {sabab}', { sabab: aiXatoMatni(j.yakun) })}</p>
          <button type="button" onClick={onQayta} className={`${havola} mt-2`}><RotateCw size={14} aria-hidden="true" />{t('Qayta urinish')}</button></div>}
      </div>
    </div>
  );
}
