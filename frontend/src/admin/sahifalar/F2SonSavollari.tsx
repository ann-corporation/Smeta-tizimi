/**
 * F-2 faylidagi noaniq son kataklari («120 / 150», «120⏎150»): tizim tanlamaydi, foydalanuvchi har katakka bitta son aytadi.
 * Hammasiga javob berilmaguncha akt yozilmaydi; asl fayl o'zgarmaydi.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import type { F2NoaniqKatak, F2SonJavoblari } from '../../lib/smeta-anatomiya/f2';
import { son } from '../../lib/smeta-anatomiya/matn';

const BOSH = 'bosh';
const matnSon = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 6 });

export function F2SonSavollari({ kataklar, band, onJavob }: { kataklar: readonly F2NoaniqKatak[]; band: boolean; onJavob: (j: F2SonJavoblari) => void }) {
  const [javob, setJavob] = useState<Record<string, string>>({});
  const qiymat = (k: string) => (javob[k] === BOSH ? null : son(javob[k] ?? ''));
  const qoldi = kataklar.filter((x) => javob[x.kalit] !== BOSH && qiymat(x.kalit) == null).length;
  return (
    <section aria-label={t('Noaniq sonlar')} className="rounded border border-warn/40 bg-warn/10 p-2 text-[12px]">
      <p role="alert" className="font-semibold text-warn">{t('{n} ta katakda bitta aniq son yo‘q. Qaysi son to‘g‘ri ekanini hujjatdan qarab ayting.', { n: kataklar.length })}</p>
      <ul className="mt-1 flex max-h-72 flex-col gap-2 overflow-auto">
        {kataklar.map((x) => (
          <li key={x.kalit} className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
            <span className="min-w-0 flex-1 text-text">{x.nom}<span className="block text-text-dim">{x.kalit}: <b className="whitespace-pre-wrap text-text">«{x.matn}»</b></span></span>
            {x.sonlar.map((n) => (
              <button key={n} type="button" aria-pressed={qiymat(x.kalit) === n} disabled={band} className={qiymat(x.kalit) === n ? 'fz-btn fz-btn--sm fz-btn--primary' : 'fz-btn fz-btn--sm'}
                aria-label={t('{nom}: {son}', { nom: x.nom, son: matnSon(n) })} onClick={() => setJavob((h) => ({ ...h, [x.kalit]: String(n) }))}>{matnSon(n)}</button>
            ))}
            <input className="input w-28" inputMode="decimal" disabled={band} placeholder={t('boshqa son')} aria-label={t('Boshqa son: {nom}', { nom: x.nom })}
              value={javob[x.kalit] === BOSH ? '' : javob[x.kalit] ?? ''} onChange={(e) => setJavob((h) => ({ ...h, [x.kalit]: e.target.value }))} />
            <button type="button" aria-pressed={javob[x.kalit] === BOSH} disabled={band} className={javob[x.kalit] === BOSH ? 'fz-btn fz-btn--sm fz-btn--primary' : 'fz-btn fz-btn--sm'}
              aria-label={t('Son yo‘q: {nom}', { nom: x.nom })} onClick={() => setJavob((h) => ({ ...h, [x.kalit]: BOSH }))}>{t('Son yo‘q')}</button>
          </li>
        ))}
      </ul>
      <button type="button" className="fz-btn fz-btn--primary mt-2" disabled={band || qoldi > 0} onClick={() => onJavob(Object.fromEntries(kataklar.map((x) => [x.kalit, qiymat(x.kalit)])))}>
        {qoldi ? t('Yana {n} ta javob kerak', { n: qoldi }) : t('Sonlarni qabul qilish')}</button>
    </section>
  );
}
