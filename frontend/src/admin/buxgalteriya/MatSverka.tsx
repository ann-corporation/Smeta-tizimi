import { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import {
  buxMatManba, buxMatSverkaOl, buxXato, MATERIALSIZ,
  type MatHujjat, type MatMaterialQator, type MatObyektQator, type MatQator, type MatSverka,
} from '../../api/t2-bux-hisob';
import { davrTogri, matHolatNom, matHolatSinf, matSababNom } from '../../lib/buxgalteriya/mat-sverka';
import { Izoh, Son, XatoQator } from './umumiy';
import { ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';

function Holat({ q }: { q: Pick<MatQator, 'holat' | 'sabablar'> }) {
  return (
    <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] ${matHolatSinf(q.holat)}`} title={(q.sabablar ?? []).map(matSababNom).join('; ')}>
      {matHolatNom(q.holat)}
    </span>
  );
}

function Sabablar({ q }: { q: Pick<MatQator, 'sabablar'> }) {
  if (!q.sabablar?.length) return <span className="text-text-mute">—</span>;
  return <span className="text-[11.5px] text-text-mute">{q.sabablar.map(matSababNom).join('; ')}</span>;
}

const BOSH = (nom: string) => <th className={`${th} text-right`}>{nom}</th>;

/**
 * MAT sverka: material tannarxi IKKI manbadan — A (buxgalteriya) va B (ombor prixodi, narxli) — va farq (A − B).
 * Hech bir manba jimgina tanlanmaydi; noma'lum tomon tire (—) + sabab (0 emas). Obyekt → material → hujjat.
 */
export function MatSverka({ kid, davr, versiya, tasdiqlaydi }: { kid: number; davr: Davr; versiya: number; tasdiqlaydi: boolean }) {
  const [obyekt, setObyekt] = useState<{ id: number; nom: string | null } | null>(null);
  const [material, setMaterial] = useState<{ kalit: string; nom: string } | null>(null);
  const [d, setD] = useState<MatSverka | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const davrOk = davrTogri(davr.dan, davr.gacha);

  const yukla = useCallback(async () => {
    if (!davrOk) { setXato(t('Davr noto‘g‘ri: «dan» «gacha» dan keyin.')); return; }
    const r = await buxMatSverkaOl(kid, { dan: davr.dan, gacha: davr.gacha, obyekt_id: obyekt?.id ?? null, material: material ? material.kalit : null });
    if (r.ok) { setD(r.natija); setXato(null); } else { setD(null); setXato(buxXato({ error: r.error })); }
  }, [kid, davr.dan, davr.gacha, obyekt?.id, material, davrOk]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const manbaAlmashtir = async (manba: 'xarajat' | 'daftar') => {
    setBand(true);
    const r = await buxMatManba(kid, manba, yangiOperationId());
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); return; }
    toast(t('A manbasi o‘zgartirildi'), 'ok'); void yukla();
  };

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} />
      <div className="fz-panel space-y-1 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <b>{t('MAT sverka: buxgalteriya va ombor prixodi')}</b>
          <Izoh matn={t('Material tannarxi ikki manbadan olinadi. A — buxgalteriya (bosh buxgalter xarajati yoki daftar 2010); B — narxli ombor prixodi (QQS siz). Farq = A − B faqat ikkala tomon ma‘lum va narxsiz prixod bo‘lmaganda hisoblanadi; aks holda sabab ko‘rsatiladi. Hech bir manba o‘zi tanlanmaydi.')} />
          {d && (
            <label className="ml-auto flex items-center gap-1 text-[12px]">{t('A manbasi')}
              <select aria-label={t('A manbasi')} className={`${kirit} w-48`} disabled={band || !tasdiqlaydi} value={d.a_manba} onChange={(e) => void manbaAlmashtir(e.target.value as 'xarajat' | 'daftar')}>
                <option value="xarajat">{t('Bosh buxgalter xarajati (1C)')}</option>
                <option value="daftar">{t('QURAI daftari (2010)')}</option>
              </select>
            </label>
          )}
        </div>
        <nav aria-label={t('Daraja')} className="flex flex-wrap items-center gap-1 text-[12px]">
          <button type="button" className="underline" onClick={() => { setObyekt(null); setMaterial(null); }}>{t('Obyektlar')}</button>
          {obyekt && (<><ChevronRight size={12} /><button type="button" className="underline" onClick={() => setMaterial(null)}>{obyekt.nom ?? `#${obyekt.id}`}</button></>)}
          {material && (<><ChevronRight size={12} /><span>{material.nom}</span></>)}
        </nav>
      </div>

      {d?.rejim === 'obyektlar' && (
        <>
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[860px] text-[12.5px]" aria-label={t('MAT sverka: obyektlar')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Obyekt')}</th>{BOSH(t('A: buxgalteriya'))}{BOSH(t('B: ombor prixodi'))}{BOSH(t('Farq (A − B)'))}<th className={th}>{t('Holat')}</th><th className={th}>{t('Sabab')}</th>
              </tr></thead>
              <tbody>
                {d.qatorlar.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-text-mute">{t('Bu davrda MAT ma‘lumoti yo‘q.')}</td></tr>}
                {d.qatorlar.map((q: MatObyektQator) => (
                  <tr key={q.obyekt_id ?? 'yoq'} className="border-t border-border/50">
                    <td className={td}>{q.obyekt_id == null
                      ? <span title={t('MAT xarajati obyektga bog‘lanmagan')}>{t('Obyektsiz')}</span>
                      : <button type="button" className="underline" onClick={() => { setObyekt({ id: q.obyekt_id as number, nom: q.nom }); setMaterial(null); }}>{q.nom ?? `#${q.obyekt_id}`}</button>}</td>
                    <td className={`${td} text-right`}><Son v={q.a_summa} /></td><td className={`${td} text-right`}><Son v={q.b_summa} />{q.narxsiz_qator > 0 && <span className="ml-1 text-[10.5px] text-warn">+{q.narxsiz_qator} {t('narxsiz')}</span>}</td>
                    <td className={`${td} text-right`}><Son v={q.farq} qalin /></td><td className={td}><Holat q={q} /></td><td className={td}><Sabablar q={q} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.obyektsiz_prixod_soni > 0 && <p className="text-[12px] text-text-mute">{t('Obyektga bog‘lanmagan prixod (markaziy ombor): {n} ta — bu jadvalga kirmaydi.', { n: d.obyektsiz_prixod_soni })}</p>}
        </>
      )}

      {d?.rejim === 'materiallar' && (
        <>
          <div className="fz-panel grid grid-cols-4 gap-2 text-[12.5px]" aria-label={t('Obyekt jami')}>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('A: buxgalteriya')}</span><Son v={d.obyekt_jami.a_summa} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('B: ombor prixodi')}</span><Son v={d.obyekt_jami.b_summa} qalin />{d.obyekt_jami.narxsiz_qator > 0 && <span className="ml-1 text-[10.5px] text-warn">+{d.obyekt_jami.narxsiz_qator} {t('narxsiz')}</span>}</div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Farq (A − B)')}</span><Son v={d.obyekt_jami.farq} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Holat')}</span><Holat q={d.obyekt_jami} /><div className="mt-1"><Sabablar q={d.obyekt_jami} /></div></div>
          </div>
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[860px] text-[12.5px]" aria-label={t('MAT sverka: materiallar')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Material')}</th>{BOSH(t('A: buxgalteriya'))}{BOSH(t('B: ombor prixodi'))}{BOSH(t('Farq (A − B)'))}<th className={th}>{t('Holat')}</th><th className={th}>{t('Sabab')}</th>
              </tr></thead>
              <tbody>
                {d.qatorlar.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-text-mute">{t('Bu obyektda MAT ma‘lumoti yo‘q.')}</td></tr>}
                {d.qatorlar.map((q: MatMaterialQator) => (
                  <tr key={q.material ?? 'materialsiz'} className="border-t border-border/50">
                    <td className={td}><button type="button" className="underline" onClick={() => setMaterial({ kalit: q.material ?? MATERIALSIZ, nom: q.material == null ? t('Materialsiz xarajat') : (q.nom ?? q.material) })}>{q.material == null ? t('Materialsiz xarajat') : (q.nom ?? q.material)}</button>
                      {(q.nomlar?.length ?? 0) > 1 && <Izoh matn={t('Bir xil material, nomi turlicha yozilgan: {n}', { n: (q.nomlar ?? []).join(' / ') })} />}</td>
                    <td className={`${td} text-right`}><Son v={q.a_summa} /></td><td className={`${td} text-right`}><Son v={q.b_summa} />{q.narxsiz_qator > 0 && <span className="ml-1 text-[10.5px] text-warn">+{q.narxsiz_qator} {t('narxsiz')}</span>}</td>
                    <td className={`${td} text-right`}><Son v={q.farq} qalin /></td><td className={td}><Holat q={q} /></td><td className={td}><Sabablar q={q} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {d?.rejim === 'hujjatlar' && (
        <div className="max-h-[70vh] overflow-auto">
          {d.izoh && <p className="mb-1 text-[12px] text-text-mute">{t('A (xarajat) material kesimiga ega emas: u «materialsiz» chelakda ko‘rinadi.')}</p>}
          <table className="w-full min-w-[860px] text-[12.5px]" aria-label={t('MAT sverka: hujjatlar')}>
            <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
              <th className={th}>{t('Tomon')}</th><th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Nomi / izoh')}</th>{BOSH(t('Miqdor'))}{BOSH(t('Narx'))}{BOSH(t('Summa'))}
            </tr></thead>
            <tbody>
              {d.qatorlar.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-text-mute">{t('Hujjat yo‘q.')}</td></tr>}
              {d.qatorlar.map((q: MatHujjat) => (
                <tr key={`${q.tomon}:${q.id}`} className="border-t border-border/50">
                  <td className={td}>{q.tomon === 'A' ? t('A: buxgalteriya') : t('B: ombor prixodi')}</td><td className={td}>{ddmmyyyy(q.sana)}</td>
                  <td className={td}>{q.hujjat ?? (q.tomon === 'B' ? `#${q.id}` : '—')}</td>
                  <td className={td}>{q.nomi ?? q.izoh ?? (q.dt && q.kt ? `${q.dt} / ${q.kt}` : '—')}{q.postavshik ? <span className="ml-1 text-[11px] text-text-mute">({q.postavshik})</span> : null}</td>
                  <td className={`${td} text-right`}>{q.obyomi != null ? `${q.obyomi} ${q.birligi ?? ''}` : '—'}</td>
                  <td className={`${td} text-right`}><Son v={q.narx ?? null} /></td>
                  <td className={`${td} text-right`}>{q.narxsiz ? <span className="text-warn">{t('narxsiz')}</span> : <Son v={q.summa} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
