/**
 * OmborSanoq — telefonda sanoq: hisobdagi qoldiq ro'yxati, yoniga sanalgan miqdor; farq darhol; inventarizatsiya varag'i. Kiritilgan sonlar shu
 * telefonda qoralama bo'lib turadi (serverga yozilmaydi va qoldiqni o'zgartirmaydi).
 */
import { useEffect, useMemo, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { omborQoldiq, type OmborGuruh } from '../../api/t2-ombor';
import { bugunToshkent } from '../../lib/aosr-sana';
import { sanoqQatorlari } from '../../lib/maydon-bugun/model';
import { sanoqVaragi } from '../../lib/maydon-bugun/hujjatlar';
import { omborXatoMatni } from './ombor-xato';

const SAHIFA = 200;
const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });

export function OmborSanoq({ kompaniyaId, skladId, skladNomi }: { kompaniyaId: number; skladId: number; skladNomi: string }) {
  const kalit = `qurai:sanoq:${kompaniyaId}:${skladId}`;
  const [guruh, setGuruh] = useState<OmborGuruh[] | null>(null);
  const [jami, setJami] = useState(0);
  const [xato, setXato] = useState<string | null>(null);
  const [qidir, setQidir] = useState('');
  const [son, setSon] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(kalit) ?? '{}') as Record<string, string>; } catch { return {}; } });
  const [korish, setKorish] = useState<Uint8Array | null>(null);

  useEffect(() => {
    let faol = true;
    void omborQoldiq(kompaniyaId, skladId, { musbat: '1', tartib: 'nom' }, SAHIFA, 0).then((r) => {
      if (!faol) return;
      if (r.ok && Array.isArray(r.qatorlar)) { setGuruh(r.qatorlar); setJami(Number(r.jami) || r.qatorlar.length); } else setXato(omborXatoMatni(r.ok ? undefined : r.code));
    });
    return () => { faol = false; };
  }, [kompaniyaId, skladId]);
  useEffect(() => { try { localStorage.setItem(kalit, JSON.stringify(son)); } catch { /* xotirada qoladi */ } }, [kalit, son]);

  const qatorlar = useMemo(() => sanoqQatorlari(guruh ?? [], son), [guruh, son]);
  const sanaldi = qatorlar.filter((q) => q.sanaldi != null);
  const farqli = sanaldi.filter((q) => q.farq !== 0);
  const q = qidir.trim().toLowerCase();

  if (xato) return <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>;
  if (!guruh) return <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>;
  return (
    <section className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Sanoq')}>
      <p className="m-0 text-[14px]" role="status">{t('Sanaldi: {s} / {j}; farqli: {f}', { s: sanaldi.length, j: qatorlar.length, f: farqli.length })}</p>
      {jami > guruh.length && <p className="m-0 text-[12px] text-warn">{t('Ro‘yxat to‘liq emas: {j} tadan {s} tasi ko‘rsatilmoqda.', { j: jami, s: guruh.length })}</p>}
      <input className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px]" value={qidir} onChange={(e) => setQidir(e.target.value)} aria-label={t('Material qidirish')} placeholder={t('Material qidirish')} />
      <ul className="flex flex-col gap-1">
        {qatorlar.filter((x) => !q || x.nom.toLowerCase().includes(q)).map((x) => (
          <li key={x.kalit} className="flex items-center gap-2 rounded-md border border-border p-2" data-testid="sanoq-qator">
            <div className="min-w-0 flex-1 text-[13px]"><div className="font-medium">{x.nom}</div>
              <div className="text-text-mute">{t('hisobda')}: {n(x.hisobda)} {x.birlik ?? ''}{x.farq != null && x.farq !== 0 && <span className="text-danger"> · {t('farq')}: {x.farq > 0 ? '+' : ''}{n(x.farq)}</span>}{x.farq === 0 && <span className="text-ok"> · {t('teng')}</span>}</div></div>
            <input className="h-12 w-[96px] rounded-md border border-[var(--border-strong)] bg-bg px-2 text-right text-[16px]" inputMode="decimal" value={son[x.kalit] ?? ''} aria-label={t('{nom}: sanalgan miqdor', { nom: x.nom })} onChange={(e) => setSon((s) => ({ ...s, [x.kalit]: e.target.value }))} />
          </li>
        ))}
      </ul>
      {!guruh.length && <p className="m-0 text-[13px] text-text-mute">{t('Skladda qoldiq yo‘q.')}</p>}
      <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" disabled={!sanaldi.length} onClick={() => setKorish(sanoqVaragi({ sklad: skladNomi, sana: bugunToshkent(), qatorlar }))}>{t('Inventarizatsiya varag‘ini ko‘rish')}</button>
      {sanaldi.length > 0 && <button type="button" className="fz-btn min-h-[44px] justify-center" onClick={() => setSon({})}>{t('Sanoqni tozalash')}</button>}
      <p className="m-0 text-[11px] text-text-mute">{t('Sanoq shu telefonda saqlanadi va ombor qoldig‘ini o‘zgartirmaydi.')}</p>
      {korish && <BepulKorish bytes={korish} sarlavha={t('Inventarizatsiya varag‘i')} onClose={() => setKorish(null)} />}
    </section>
  );
}
