import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { balansXulosa } from '../../lib/buxgalteriya/tekshiruv';
import { TekshirHolat, Tasdiqlanmagan } from './TekshirHolat';
import { t, tilLocale } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { buxHisobotOl, type BuxHisobot } from '../../api/t2-bux-hisob';
import { hisobotHujjat } from '../../lib/buxgalteriya/eksport';
import { formaRaqami, rasmiyKod } from '../../lib/buxgalteriya/forma12';
import { FormaTahrir } from './FormaTahrir';
import { Izoh, Son, XatoQator } from './umumiy';
import { kirit, td, th, type Davr } from './yordamchi';

/** Forma № 1 (buxgalteriya balansi) va Forma № 2 (moliyaviy natijalar to'g'risidagi hisobot) — FAQAT jurnaldan; qatorlar xaritasi ma'lumot, rasmiy qator kodlari T. Qurilish F-2/F-3 EMAS. */
export function Hisobot({ kid, davr, versiya, onTekshiruv }: { kid: number; davr: Davr; versiya: number; onTekshiruv?: () => void }) {
  const [forma, setForma] = useState<'balans' | 'foyda_zarar'>('balans');
  const [d, setD] = useState<BuxHisobot | null>(null);
  const [tahrir, setTahrir] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const { joriy } = useKompaniya();
  const ru = tilLocale().startsWith('ru');
  const yukla = useCallback(async () => {
    const r = await buxHisobotOl(kid, { forma, dan: davr.dan, gacha: davr.gacha });
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid, forma, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const eksport = async () => {
    if (!d) return;
    const { bytes, faylNomi } = hisobotHujjat({ kompaniya: (joriy as { nom?: string } | null | undefined)?.nom ?? null, h: d });
    const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: 'BUX_HISOBOT', disk: diskJoy({ tur: 'bux_hisobot', kompaniyaId: kid, oy: d.gacha, qism: forma, qismNom: forma === 'balans' ? 'Forma 1 Balans' : 'Forma 2 Moliyaviy natijalar', faylNomi }), sabab: `${forma === 'balans' ? 'Форма № 1 Баланс' : 'Форма № 2 Фин. результаты'} · ${d.gacha}` }, () => downloadBlob(bytes, faylNomi));
    toast(r.ok ? (r.xabar || t('Hisobot yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
  };
  const balans = d?.forma === 'balans' ? balansXulosa(d) : null;
  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('Forma № 1 va Forma № 2 (moliyaviy hisobot)')}</span>
        <select aria-label={t('Hisobot turi')} className={`${kirit} w-56`} value={forma} onChange={(e) => setForma(e.target.value as 'balans' | 'foyda_zarar')}>
          <option value="balans">{t('Forma № 1 — Balans (davr oxiriga)')}</option>
          <option value="foyda_zarar">{t('Forma № 2 — Moliyaviy natijalar (davr uchun)')}</option>
        </select>
        <button type="button" className="fz-btn" disabled={!d || d.qatorlar.length === 0} onClick={() => void eksport()}><Download size={13} /> {t('Excel')}</button>
        <button type="button" className="fz-btn" aria-pressed={tahrir} onClick={() => setTahrir((v) => !v)}>{t('Shakl tahriri')}</button>
        <Izoh matn={t('Hisobot faqat provodkalar jurnalidan hisoblanadi. Qatorlar va ularga tegishli hisoblar ro‘yxatini buxgalter hali rasmiy shakl bilan tasdiqlamagan.')} />
      </div>
      {tahrir && <FormaTahrir kid={kid} forma={forma} d={d} onSaqlandi={() => { setTahrir(false); void yukla(); }} onYopish={() => setTahrir(false)} />}
      <p className="text-[11.5px] text-text-mute">{t('Forma № {n}: provodkalar jurnali.', { n: formaRaqami(forma) })} {d?.oz_xarita ? t('Kompaniyaning o‘z shakli ishlatilmoqda.') : <>{t('Standart shakl.')}<Tasdiqlanmagan /></>}</p>
      {d && balans && (
        <TekshirHolat holat={balans.holat} sabab={balans.sabab}
          nom={balans.holat === 'mos' ? t('Aktiv = Passiv: balans muvozanatda.') : balans.holat === 'farq' ? t('Balans muvozanatda emas: aktiv va passiv farqi') : undefined}
          amal={balans.holat === 'farq' ? <Son v={d.tekshiruv} />
            : balans.amal === 'xarita' ? <button type="button" className="fz-btn fz-btn--sm" onClick={() => setTahrir(true)}>{t('Shakl tahriri')}</button>
              : balans.amal === 'tekshiruv' && onTekshiruv ? <button type="button" className="fz-btn fz-btn--sm" onClick={onTekshiruv}>{t('Teskari qoldiqlarni ko‘rish')}</button> : null} />
      )}
      {d && d.xaritalanmagan.length > 0 && (
        <p role="alert" className="flex items-center gap-1 text-[12.5px] text-warn"><AlertTriangle size={14} /> {t('Shaklga kirmagan hisoblar (qoldig‘i bor): {royxat}', { royxat: d.xaritalanmagan.join(', ') })}</p>
      )}
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Hisobot')}>
          <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Qator kodi')}</th><th className={th}>{t('Ko‘rsatkich')}</th><th className={th}>{t('Hisoblar')}</th><th className={`${th} text-right`}>{t('Summa')}</th></tr></thead>
          <tbody>
            {!d && <tr><td colSpan={4} className="px-2 py-6 text-center text-text-mute">{t('Yuklanmoqda…')}</td></tr>}
            {(d?.qatorlar ?? []).map((q) => (
              <tr key={q.kod} className={`border-t border-border/50 ${q.tur === 'jami' ? 'font-semibold' : ''}`}>
                <td className={td}>{rasmiyKod(forma, q.kod) ?? q.kod}{rasmiyKod(forma, q.kod) && <span className="ml-1 text-[10px] text-text-mute" title={t('Ichki kod')}>({q.kod})</span>}{(q.tekshirilsin || rasmiyKod(forma, q.kod) != null) && <Tasdiqlanmagan />}</td>
                <td className={td}>{ru ? q.nom_ru : q.nom_uz}</td><td className={`${td} text-text-mute`}>{q.hisoblar.join(', ')}</td>
                <td className={`${td} text-right`}><Son v={q.summa} qalin={q.tur === 'jami'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
