import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { sverkaXulosa } from '../../lib/buxgalteriya/tekshiruv';
import { TekshirHolat } from './TekshirHolat';
import { StirKiritish } from './StirKiritish';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { sverkaTomonManbasi } from '../../lib/imzo/nashr';
import { buxSverkaOl, buxSverkaTomonlarOl, buxXato, type BuxSverka } from '../../api/t2-bux-hisob';
import { sverkaTomonHujjat } from '../../lib/buxgalteriya/eksport';
import { Izoh, Son, XatoQator } from './umumiy';
import { ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';

const HOLAT_NOM: Record<string, () => string> = {
  mos: () => t('Mos'), sana_farq: () => t('Sana farqi'), summa_farq: () => t('Summa farqi'), faqat_men: () => t('Faqat bizda'), faqat_ular: () => t('Faqat ikkinchi tomonda'),
};
const HOLAT_RANG: Record<string, string> = { mos: 'text-ok', sana_farq: 'text-warn', summa_farq: 'text-danger', faqat_men: 'text-danger', faqat_ular: 'text-danger' };

/** Akt sverki (акт сверки) ikki kompaniya o'rtasida: ikkala daftardan, qator-ma'qator farq. Ikkinchi tomon uchun faqat sana + summa ko'rinadi. */
export function SverkaTomon({ kid, davr, versiya }: { kid: number; davr: Davr; versiya: number }) {
  const [tomonlar, setTomonlar] = useState<Array<{ kompaniya_id: number; nom: string }>>([]);
  const [qarshi, setQarshi] = useState<number | null>(null);
  const [d, setD] = useState<BuxSverka | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const { joriy } = useKompaniya();
  useEffect(() => { void buxSverkaTomonlarOl(kid).then((r) => { if (r.ok) setTomonlar(r.natija.tomonlar); }); }, [kid, versiya]);
  const yukla = useCallback(async () => {
    if (qarshi == null) { setD(null); return; }
    const r = await buxSverkaOl(kid, { qarshi_kompaniya_id: qarshi, dan: davr.dan, gacha: davr.gacha });
    if (r.ok) { setD(r.natija); setXato(null); } else { setD(null); setXato(r.error); }
  }, [kid, qarshi, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const x3 = d ? sverkaXulosa(d) : null;
  /* Tekshirib bo'lmagan sverkada 0 ko'rsatilmaydi: saldo noma'lum. */
  /* Yangi server noma'lumni o'zi null qiladi (bizning tomon ma'lum bo'lsa ko'rsatiladi); eski serverda noma'lum holatdagi 0 yashiriladi. */
  const korinadi = (v: number) => (d?.holat || x3?.holat !== 'nomalum' ? v : null);
  const eksport = async () => {
    if (!d) return;
    const { bytes, faylNomi } = sverkaTomonHujjat({ kompaniya: (joriy as { nom?: string } | null | undefined)?.nom ?? null, s: d });
    const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: 'SVERKA_TOMON', disk: diskJoy({ tur: 'sverka_tomon', kompaniyaId: kid, qism: d.qarshi_nom ?? 'tomon', qismNom: d.qarshi_nom ?? null, faylNomi }), sabab: `Акт сверки сторон · ${d.qarshi_nom ?? ''}`.slice(0, 120) }, () => downloadBlob(bytes, faylNomi, undefined, { turi: 'akt_sverki', manba: sverkaTomonManbasi(kid, d.qarshi_kompaniya_id, d.gacha) }));
    toast(r.ok ? (r.xabar || t('Akt sverki yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
  };
  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('Akt sverki tomonlar o‘rtasida (акт сверки)')}</span>
        <select aria-label={t('Qarshi tomon')} className={`${kirit} w-72`} value={qarshi ?? ''} onChange={(e) => setQarshi(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">{t('Kompaniyani tanlang…')}</option>
          {tomonlar.map((x) => <option key={x.kompaniya_id} value={x.kompaniya_id}>{x.nom}</option>)}
        </select>
        <button type="button" className="fz-btn" disabled={!d} onClick={() => void eksport()}><Download size={13} /> {t('Excel')}</button>
        <Izoh matn={t('Ikkala kompaniya daftaridan hisoblanadi. Siz faqat o‘z daftaringizni ko‘rasiz; ikkinchi tomon uchun faqat sana va summa ko‘rsatiladi. Imzolash: Excel ni arxivga saqlab, «Tomonlar» orqali yuboring — ikkinchi tomon qabul qiladi yoki qaytaradi. Juftlash taxminiy.')} />
      </div>
      {tomonlar.length === 0 && <p className="text-[12.5px] text-text-mute">{t('Faol aloqador kompaniya yo‘q: avval «Tomonlar» orqali bog‘laning.')}</p>}
      {d && x3 && (
        <>
          <TekshirHolat holat={x3.holat} sabab={x3.sabab}
            nom={x3.holat === 'mos' ? t('Farq yo‘q') : x3.holat === 'farq' ? t('Farqli qator: {n}', { n: d.farqli_soni }) : undefined}
            amal={d.ogohlantirish.length > 0 && d.qarshi_nom ? <StirKiritish kid={kid} nom={d.qarshi_nom} onSaqlandi={() => void yukla()} /> : null} />
          <div className="fz-panel grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-3">
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Bizning saldo')}</span><Son v={korinadi(d.yopilish_men)} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Ikkinchi tomon saldosi')}</span><Son v={korinadi(d.yopilish_ular)} qalin /></div>
            <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Farq')}</span><Son v={korinadi(d.farq)} qalin /></div>
          </div>
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[820px] text-[12.5px]" aria-label={t('Akt sverki')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Holat')}</th><th className={th}>{t('Sana (biz)')}</th><th className={th}>{t('Hujjat')}</th><th className={`${th} text-right`}>{t('Summa (biz)')}</th><th className={th}>{t('Sana (ular)')}</th><th className={`${th} text-right`}>{t('Summa (ular)')}</th><th className={`${th} text-right`}>{t('Farq')}</th></tr></thead>
              <tbody>
                {d.qatorlar.length === 0 && <tr><td colSpan={7} className="px-2 py-6 text-center text-text-mute">{t('Bu davrda hujjat yo‘q.')}</td></tr>}
                {d.qatorlar.map((q, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className={`${td} ${HOLAT_RANG[q.holat] ?? ''}`}>{HOLAT_NOM[q.holat]?.() ?? q.holat}</td>
                    <td className={td}>{q.a_sana ? ddmmyyyy(q.a_sana) : '—'}</td><td className={td}>{q.hujjat ?? '—'}</td><td className={`${td} text-right`}><Son v={q.a_summa} /></td>
                    <td className={td}>{q.b_sana ? ddmmyyyy(q.b_sana) : '—'}</td><td className={`${td} text-right`}><Son v={q.b_summa} /></td><td className={`${td} text-right`}><Son v={q.farq} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}