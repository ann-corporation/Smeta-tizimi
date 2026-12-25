import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { buxKompaniyaPnlOl, buxXato } from '../../api/t2-bux-hisob';
import { davrTogri } from '../../lib/buxgalteriya/mat-sverka';
import { pnlFoydaSinf, pnlSababNom } from '../../lib/buxgalteriya/obyekt-pnl';
import {
  pnlHisoblanmoqdami, tenglikHolat, tenglikHolatNom, type KompaniyaPnlKesh, type TenglikFarqli,
} from '../../lib/buxgalteriya/kompaniya-pnl';
import { Link } from 'react-router-dom';
import { tenglikF2, tenglikF3 } from '../../lib/buxgalteriya/tekshiruv';
import { TekshirHolat } from './TekshirHolat';
import { Izoh, Son, XatoQator } from './umumiy';
import { ddmmyyyy, td, th, type Davr } from './yordamchi';
import { GuruhliTbody } from '../../umumiy/ui/GuruhliTbody';
import { yigindi2Qatiy } from '../../lib/hisob-yadro';

function Nomalum({ n }: { n: number }) {
  return n > 0 ? <span className="ml-1 text-[11px] text-warn">{t('{n} ta obyektda noma‘lum', { n })}</span> : null;
}

function FarqQatorlar({ q, f2 }: { q: TenglikFarqli[]; f2: boolean }) {
  if (!q.length) return null;
  return (
    <div className="max-h-[30vh] overflow-auto">
      <table className="w-full min-w-[520px] text-[12.5px]" aria-label={f2 ? t('F-2 farqli F-3 lar') : t('F-3 farqli hujjatlar')}>
        <thead><tr className="text-left text-[11px] uppercase text-text-mute">
          <th className={th}>{t('F-3 №')}</th><th className={th}>{t('Obyekt')}</th>
          <th className={`${th} text-right`}>{f2 ? t('F-3 da saqlangan') : t('F-3 manbasi')}</th>
          <th className={`${th} text-right`}>{f2 ? t('Jonli (aktlardan)') : t('Daftarda')}</th>
          <th className={`${th} text-right`}>{t('Farq')}</th>
        </tr></thead>
        <tbody>
          {q.map((x) => (
            <tr key={x.forma3_id} className="border-t border-border/50">
              <td className={td}>#{x.forma3_id}</td><td className={td}>{x.obyekt_id ?? '—'}</td>
              <td className={`${td} text-right`}><Son v={f2 ? x.saqlangan : x.manba} /></td>
              <td className={`${td} text-right`}><Son v={f2 ? x.jonli : x.daftar} /></td>
              <td className={`${td} text-right`}><b><Son v={x.farq} /></b>{x.holat === 'sinxronlanmagan' && <span className="ml-1 text-[11px] text-warn">{t('daftarga tushmagan')}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Kompaniya foyda/zarari (S4b): obyektlar bo‘yicha va jami, daftardan. Har obyekt = «Obyekt foydasi» (S4) bilan AYNAN bir xil raqam; jami — yig‘indi.
 * Pastda F-3/F-2 tenglik (akt-sverka): hujjat manbasi ↔ daftar, tiyinigacha. Og‘ir hisob serverda bir marta hisoblanadi (kesh); eskirgan natija belgilanadi.
 * Noma‘lum — tire (0 emas). Bu yerda pul formulasi YO‘Q: faqat serverdan kelgan raqamlar.
 */
export function KompaniyaFoyda({ kid, davr, versiya, onObyektOch }: { kid: number; davr: Davr; versiya: number; onObyektOch: () => void }) {
  const [d, setD] = useState<KompaniyaPnlKesh | null>(null);
  const [kutish, setKutish] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const davrOk = davrTogri(davr.dan, davr.gacha);
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const yukla = useCallback(async () => {
    if (taymer.current) { clearTimeout(taymer.current); taymer.current = null; }
    if (!davrOk) { setXato(t('Davr noto‘g‘ri: «dan» «gacha» dan keyin.')); return; }
    const r = await buxKompaniyaPnlOl(kid, { dan: davr.dan, gacha: davr.gacha });
    if (!r.ok) { setD(null); setKutish(false); setXato(buxXato({ error: r.error })); return; }
    setXato(null);
    if (pnlHisoblanmoqdami(r.natija)) {
      setKutish(true);
      taymer.current = setTimeout(() => { void yukla(); }, (r.natija.qayta_urinish_soniya ?? 30) * 1000);
      return;
    }
    setKutish(false);
    setD(r.natija);
    // eskirgan: fon yangilaydi — birozdan keyin qayta so'raymiz
    if (r.natija.eskirgan) taymer.current = setTimeout(() => { void yukla(); }, 30000);
  }, [kid, davr.dan, davr.gacha, davrOk]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); return () => { if (taymer.current) clearTimeout(taymer.current); }; }, [yukla, versiya]);

  const p = d?.pnl; const j = p?.jami; const te = d?.tenglik;
  const f3h = te ? tenglikF3(te.f3) : null;
  const f2h = te ? tenglikF2(te.f2, te.f3.soni) : null;
  const f3Nom = te && f3h?.holat !== 'nomalum' ? tenglikHolatNom(tenglikHolat(te.f3.farq, te.f3.sinxronlanmagan_soni)) : undefined;
  const f2Nom = te && f2h?.holat !== 'nomalum' ? tenglikHolatNom(tenglikHolat(te.f2.farq)) : undefined;

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      <div className="fz-panel space-y-1 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <b>{t('Kompaniya foyda/zarari (daftardan)')}</b>
          <Izoh matn={t('Har obyekt — «Obyekt foydasi» bilan aynan bir xil raqam; jami — obyektlar yig‘indisi. Noma‘lum obyekt jamiga kirmaydi (soni ko‘rsatiladi), 0 deb olinmaydi. Natija serverda bir marta hisoblanadi va hujjat o‘zgarmaguncha saqlangandan o‘qiladi.')} />
          {d?.eskirgan && <span className="rounded border border-warn/40 px-1.5 py-0.5 text-[11px] text-warn">{t('Eskirgan — yangilanmoqda')}</span>}
          {d?.hisoblangan_vaqt && <span className="ml-auto text-[11px] text-text-mute">{t('Hisoblangan')}: {ddmmyyyy(d.hisoblangan_vaqt)} {d.hisoblangan_vaqt.slice(11, 16)}</span>}
        </div>
        {kutish && !d && <p role="status" className="text-text-mute">{t('Hisoblanmoqda… natija tayyor bo‘lgach o‘zi ko‘rinadi (taxminan 30 soniya).')}</p>}
      </div>

      {p && j && (
        <>
          <div className="fz-panel grid grid-cols-1 gap-3 text-[12.5px] md:grid-cols-4" aria-label={t('Kompaniya jami')}>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Daromad (QQS siz)')}</span><Son v={j.daromad} qalin /><Nomalum n={j.daromad_nomalum} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Foyda A (buxgalteriya MAT)')}</span>
              <b className={`tabular-nums ${pnlFoydaSinf(j.foyda_A)}`}><Son v={j.foyda_A} qalin /></b><Nomalum n={j.foyda_A_nomalum} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Foyda B (ombor prixodi MAT)')}</span>
              <b className={`tabular-nums ${pnlFoydaSinf(j.foyda_B)}`}><Son v={j.foyda_B} qalin /></b><Nomalum n={j.foyda_B_nomalum} /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Ustamali foyda A / B')}</span>
              <Son v={j.ustamali_A} qalin /> / <Son v={j.ustamali_B} qalin /></div>
          </div>

          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full min-w-[820px] text-[12.5px]" aria-label={t('Obyektlar bo‘yicha foyda')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Obyekt')}</th><th className={`${th} text-right`}>{t('Daromad')}</th><th className={`${th} text-right`}>{t('Boshqa xarajat')}</th>
                <th className={`${th} text-right`}>{t('MAT A')}</th><th className={`${th} text-right`}>{t('MAT B')}</th>
                <th className={`${th} text-right`}>{t('Foyda A')}</th><th className={`${th} text-right`}>{t('Foyda B')}</th>
              </tr></thead>
              <tbody>
                {p.obyektlar.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-text-mute">{t('Obyekt yo‘q.')}</td></tr>}
                <GuruhliTbody joy="kompaniya-foyda" kompaniyaId={kid} ustun={7} qatorlar={p.obyektlar} obyektId={(o) => o.obyekt_id}
                  yakun={(qs) => <tr className="border-t border-border font-semibold"><td className={td}>{t('Guruh jami')}</td>{(['daromad', 'boshqa_xarajat', 'mat_a', 'mat_b', 'foyda_A', 'foyda_B'] as const).map((k) => <td key={k} className={`${td} text-right`}><Son v={yigindi2Qatiy(qs.map((o) => o[k]))} /></td>)}</tr>}
                  qator={(o) => (
                  <tr key={o.obyekt_id} className="border-t border-border/50">
                    <td className={td}><button type="button" className="underline" onClick={onObyektOch} title={t('Obyekt foydasini ochish')}>{o.nom ?? `#${o.obyekt_id}`}</button></td>
                    <td className={`${td} text-right`}><Son v={o.daromad} /></td>
                    <td className={`${td} text-right`}><Son v={o.boshqa_xarajat} /></td>
                    <td className={`${td} text-right`}><Son v={o.mat_a} /></td>
                    <td className={`${td} text-right`}><Son v={o.mat_b} /></td>
                    <td className={`${td} text-right`}><b className={pnlFoydaSinf(o.foyda_A)}><Son v={o.foyda_A} /></b>
                      {o.foyda_A == null && o.sabab_A?.length > 0 && <div className="text-[11px] text-text-mute">{o.sabab_A.map(pnlSababNom).join('; ')}</div>}</td>
                    <td className={`${td} text-right`}><b className={pnlFoydaSinf(o.foyda_B)}><Son v={o.foyda_B} /></b>
                      {o.foyda_B == null && o.sabab_B?.length > 0 && <div className="text-[11px] text-text-mute">{o.sabab_B.map(pnlSababNom).join('; ')}</div>}</td>
                  </tr>
                )} />
              </tbody>
              {p.obyektlar.length > 0 && (
                <tfoot><tr className="border-t border-border font-semibold">
                  <td className={td}>{t('Jami')}</td><td className={`${td} text-right`}><Son v={j.daromad} /></td><td className={`${td} text-right`}><Son v={j.boshqa_xarajat} /></td>
                  <td className={`${td} text-right`}><Son v={j.mat_a} /></td><td className={`${td} text-right`}><Son v={j.mat_b} /></td>
                  <td className={`${td} text-right`}><Son v={j.foyda_A} /></td><td className={`${td} text-right`}><Son v={j.foyda_B} /></td>
                </tr></tfoot>
              )}
            </table>
          </div>
          {p.obyektsiz && (
            <p className="text-[12px] text-text-mute">{t('Obyektsiz provodkalar (foydaga kirmaydi): daromad {d}, 2010 xarajat {x}.', { d: p.obyektsiz.daromad ?? '—', x: p.obyektsiz.xarajat_2010 ?? '—' })}</p>
          )}
          {p.qamrov.cheklangan && <p className="text-[12px] text-warn">{t('Faqat birinchi 200 obyekt hisoblandi.')}</p>}
        </>
      )}

      {te && f3h && f2h && (
        <div className="fz-panel space-y-2 text-[12.5px]" aria-label={t('F-3 / F-2 tenglik')}>
          <div className="flex flex-wrap items-center gap-2">
            <b>{t('Tenglik: hujjatlar ↔ daftar (akt-sverka)')}</b>
            <Izoh matn={t('F-3 manbasi (sotuv summasi) daftar bilan (daromad + QQS) tiyinigacha solishtiriladi. F-2: F-3 da saqlangan bajarilgan summa tasdiqlangan aktlardan jonli yig‘indi bilan solishtiriladi. Faqat solishtirish — hech narsa o‘zgartirilmaydi.')} />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <span className="mb-1 block text-[11px] uppercase text-text-mute">{t('F-3 sotuv ↔ daftar (9010 + QQS)')}</span>
              <div>{t('Manba')}: <Son v={te.f3.manba} qalin /> · {t('Daftar')}: <Son v={te.f3.daftar} qalin /> · {t('Farq')}: <Son v={te.f3.farq} qalin /></div>
              <TekshirHolat holat={f3h.holat} nom={f3Nom} sabab={f3h.sabab} amal={te.f3.soni === 0 ? <Link className="fz-btn fz-btn--sm" to="/admin/nakopitelniy">{t('F-3 chiqarish')}</Link> : null} />
              <span className="text-[11px] text-text-mute">{t('F-3 soni')}: {te.f3.soni}</span>
              <FarqQatorlar q={te.f3.farqli} f2={false} />
            </div>
            <div>
              <span className="mb-1 block text-[11px] uppercase text-text-mute">{t('F-2: F-3 da saqlangan ↔ jonli aktlar')}</span>
              <div>{t('Saqlangan')}: <Son v={te.f2.saqlangan} qalin /> · {t('Jonli')}: <Son v={te.f2.jonli} qalin /> · {t('Farq')}: <Son v={te.f2.farq} qalin /></div>
              <TekshirHolat holat={f2h.holat} nom={f2Nom} sabab={f2h.sabab} />
              {te.f2.nomalum_soni > 0 && <span className="ml-2 text-[11px] text-warn">{t('{n} ta F-3 da F-2 summasi noma‘lum', { n: te.f2.nomalum_soni })}</span>}
              <FarqQatorlar q={te.f2.farqli} f2 />
            </div>
          </div>
          {te.yetim_daftar.summa != null && te.yetim_daftar.summa !== 0 && (
            <p className="text-[12px] text-warn">{t('Daftarda bekor/o‘chirilgan F-3 qoldig‘i bor: {s} (qayta sinxronlang).', { s: te.yetim_daftar.summa })}</p>
          )}
        </div>
      )}
    </div>
  );
}
