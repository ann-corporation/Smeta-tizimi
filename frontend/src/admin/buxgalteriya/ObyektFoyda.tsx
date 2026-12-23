import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import {
  buxObyektPnlOl, buxXato, type ObyektPnl, type ObyektPnlHujjat, type ObyektPnlHujjatlar,
} from '../../api/t2-bux-hisob';
import { davrTogri, matHolatNom, matHolatSinf } from '../../lib/buxgalteriya/mat-sverka';
import { pnlFoydaSinf, pnlKatNom, pnlMatKat, pnlSababNom } from '../../lib/buxgalteriya/obyekt-pnl';
import { Izoh, Son, XatoQator } from './umumiy';
import { ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

type Obyekt = { id: number; nom: string };

function Sabablar({ s }: { s: string[] }) {
  if (!s?.length) return null;
  return <div className="mt-1 text-[11.5px] text-text-mute">{s.map(pnlSababNom).join('; ')}</div>;
}

/**
 * Obyekt foyda/zarar DAFTARDAN (S4). Daromad (9010, QQS alohida) − xarajat (daftar 2010, МАТ dan tashqari) − MAT.
 * MAT IKKI manbadan: A (buxgalteriya) va B (narxli ombor prixodi): foyda_A va foyda_B yonma-yon, jim tanlanmaydi.
 * Noma'lum tarkib — tire (—) + sabab (0 emas).
 */
export function ObyektFoyda({ kid, davr, versiya, onMatOch }: { kid: number; davr: Davr; versiya: number; onMatOch: () => void }) {
  const [obyektlar, setObyektlar] = useState<Obyekt[]>([]);
  const [obyekt, setObyekt] = useState<number | null>(null);
  const [d, setD] = useState<ObyektPnl | null>(null);
  const [qism, setQism] = useState<string | null>(null);
  const [hujjat, setHujjat] = useState<ObyektPnlHujjatlar | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const davrOk = davrTogri(davr.dan, davr.gacha);

  useEffect(() => {
    let tirik = true;
    void sbT2ObyektlarOlKomp(kid).then((r) => {
      if (!tirik) return;
      const q = (r.ok ? r.qatorlar ?? [] : []).map((o) => ({ id: o.id, nom: o.nom }));
      setObyektlar(q);
      setObyekt((h) => (h != null && q.some((o) => o.id === h) ? h : q[0]?.id ?? null));
    });
    return () => { tirik = false; };
  }, [kid]);

  const yukla = useCallback(async () => {
    if (obyekt == null) { setD(null); setHujjat(null); return; }
    if (!davrOk) { setXato(t('Davr noto‘g‘ri: «dan» «gacha» dan keyin.')); return; }
    const r = await buxObyektPnlOl(kid, { obyekt_id: obyekt, dan: davr.dan, gacha: davr.gacha, qism });
    if (!r.ok) { setD(null); setHujjat(null); setXato(buxXato({ error: r.error })); return; }
    setXato(null);
    if (r.natija.rejim === 'pnl') { setD(r.natija); setHujjat(null); } else setHujjat(r.natija);
  }, [kid, obyekt, davr.dan, davr.gacha, davrOk, qism]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const tanla = (id: number | null) => { setQism(null); setHujjat(null); setObyekt(id); };

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} />
      <div className="fz-panel space-y-1 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <b>{t('Obyekt foyda/zarari (daftardan)')}</b>
          <Izoh matn={t('Foyda = daromad (9010, QQS siz) − daftar 2010 xarajati (МАТ dan tashqari) − MAT. MAT ikki manbadan: A — buxgalteriya, B — narxli ombor prixodi; foyda ikkala asosda ham ko‘rsatiladi, biri jim tanlanmaydi. Noma‘lum tarkib bo‘lsa foyda hisoblanmaydi va sabab ko‘rsatiladi.')} />
          <label className="ml-auto flex items-center gap-1 text-[12px]">{t('Obyekt')}
            <select aria-label={t('Obyekt')} className={`${kirit} w-64`} value={obyekt ?? ''} onChange={(e) => tanla(e.target.value ? Number(e.target.value) : null)}>
              {obyektlar.length === 0 && <option value="">—</option>}
              <ObyektOptionlari yordamchi obyektlar={obyektlar} />
            </select>
          </label>
        </div>
        {qism && (
          <nav aria-label={t('Daraja')} className="flex items-center gap-1 text-[12px]">
            <button type="button" className="underline" onClick={() => { setQism(null); setHujjat(null); }}>{d?.obyekt_nom ?? t('Obyekt')}</button>
            <span>/ {qism === 'daromad' ? t('Daromad (9010)') : pnlKatNom(qism)}</span>
          </nav>
        )}
      </div>

      {obyekt == null && <p className="text-[12.5px] text-text-mute">{t('Obyekt tanlang.')}</p>}

      {d && !qism && (
        <>
          <div className="fz-panel grid grid-cols-1 gap-3 text-[12.5px] md:grid-cols-4" aria-label={t('Foyda: A va B')}>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Daromad (QQS siz)')}</span>
              <button type="button" className="underline" onClick={() => setQism('daromad')}><Son v={d.daromad.summa} qalin /></button>
              {d.daromad.qqs != null && <span className="ml-1 text-[11px] text-text-mute">{t('QQS')}: <Son v={d.daromad.qqs} /></span>}
              <Sabablar s={d.daromad.sabablar} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Foyda A (buxgalteriya MAT)')}</span>
              <b className={`tabular-nums ${pnlFoydaSinf(d.foyda_A)}`}><Son v={d.foyda_A} qalin /></b><Sabablar s={d.sabab_A} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Foyda B (ombor prixodi MAT)')}</span>
              <b className={`tabular-nums ${pnlFoydaSinf(d.foyda_B)}`}><Son v={d.foyda_B} qalin /></b><Sabablar s={d.sabab_B} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Foyda farqi (A − B)')}</span><Son v={d.foyda_farq} qalin /></div>
          </div>

          <div className="fz-panel grid grid-cols-1 gap-3 text-[12.5px] md:grid-cols-4" aria-label={t('MAT: A, B va farq')}>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('A: buxgalteriya')}</span><Son v={d.mat.a_summa} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('B: ombor prixodi')}</span><Son v={d.mat.b_summa} qalin />
              {d.mat.narxsiz_qator > 0 && <span className="ml-1 text-[10.5px] text-warn">+{d.mat.narxsiz_qator} {t('narxsiz')}</span>}</div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Farq (A − B)')}</span><Son v={d.mat.farq} qalin />
              {d.mat.holat && <span className={`ml-1 inline-block rounded border px-1.5 py-0.5 text-[11px] ${matHolatSinf(d.mat.holat)}`}>{matHolatNom(d.mat.holat)}</span>}</div>
            <div><button type="button" className="underline" onClick={onMatOch}>{t('MAT sverkani ochish')}</button></div>
          </div>

          <div className="fz-panel grid grid-cols-1 gap-3 text-[12.5px] md:grid-cols-3" aria-label={t('Ustamali ko‘rinish')}>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Ustama (taqsimlangan)')}</span><Son v={d.ustama.summa} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Ustamali foyda A')}</span><Son v={d.ustamali.foyda_A} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Ustamali foyda B')}</span><Son v={d.ustamali.foyda_B} qalin /><Sabablar s={d.ustamali.sabablar} /></div>
          </div>

          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full min-w-[560px] text-[12.5px]" aria-label={t('Daftar 2010: element kesimi')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Element')}</th><th className={`${th} text-right`}>{t('Summa')}</th><th className={`${th} text-right`}>{t('Provodka soni')}</th>
              </tr></thead>
              <tbody>
                {d.elementlar.length === 0 && <tr><td colSpan={3} className="px-2 py-4 text-center text-text-mute">{t('Bu davrda 2010 yozuvi yo‘q.')}</td></tr>}
                {d.elementlar.map((e) => (
                  <tr key={e.kat} className="border-t border-border/50">
                    <td className={td}>{pnlMatKat(e.kat)
                      ? <button type="button" className="underline" onClick={onMatOch}>{pnlKatNom(e.kat)}</button>
                      : <button type="button" className="underline" onClick={() => setQism(e.kat)}>{pnlKatNom(e.kat)}</button>}</td>
                    <td className={`${td} text-right`}><Son v={e.summa} /></td><td className={`${td} text-right`}>{e.soni}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.qamrov.nomalum_element_soni > 0 && <p className="text-[12px] text-warn">{t('Kategoriyasiz xarajat provodkasi: {n} ta — ular МАТ dan tashqari xarajatga kiradi.', { n: d.qamrov.nomalum_element_soni })}</p>}
        </>
      )}

      {qism && hujjat && (
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Foyda: provodkalar')}>
            <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
              <th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Dt / Kt')}</th><th className={`${th} text-right`}>{t('Summa')}</th>
            </tr></thead>
            <tbody>
              {hujjat.qatorlar.length === 0 && <tr><td colSpan={4} className="px-2 py-4 text-center text-text-mute">{t('Hujjat yo‘q.')}</td></tr>}
              {hujjat.qatorlar.map((q: ObyektPnlHujjat) => (
                <tr key={q.id} className="border-t border-border/50">
                  <td className={td}>{ddmmyyyy(q.sana)}</td><td className={td}>{q.hujjat ?? `#${q.id}`}</td><td className={td}>{q.dt} / {q.kt}</td>
                  <td className={`${td} text-right`}><Son v={q.summa} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {hujjat.jami > hujjat.limit && <p className="mt-1 text-[12px] text-text-mute">{t('Birinchi {n} ta provodka ko‘rsatildi.', { n: hujjat.limit })}</p>}
        </div>
      )}
    </div>
  );
}
