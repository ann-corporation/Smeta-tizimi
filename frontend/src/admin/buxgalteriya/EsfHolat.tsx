import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { buxQqsEsfYoz, buxQqsHolatOl, buxXato, type BuxQqsHolat, type EsfHolat as EsfHolatT, type EsfXavf, type QqsHolat, type QqsHolatQator } from '../../api/t2-bux-hisob';
import { deklaratsiyaTekshir, eTiborTalab, QQS_HOLATLAR, QQS_HOLAT_NOM } from '../../lib/buxgalteriya/qqs';
import { sonOl } from '../../lib/qarzdorlik/parse';
import { Izoh, Son, XatoQator } from './umumiy';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { EsfKiruvchiImport } from './EsfKiruvchiImport';
import { ddmmyyyy, kirit, td, th, yorliq, type Davr } from './yordamchi';

const ORTA_NOM: Record<string, string> = { past: 'Past', orta: 'O‘rta', yuqori: 'Yuqori' };
const XARID_MANBA = new Set(['ombor_kirim', 'qarz_yetkazish', 'qarz_ish']);

/** QQS va ESF holati (S7): kiruvchi QQS — ESF xavfi/to'lovi bo'yicha, sotuv — ESF holati, deklaratsiya bilan solishtirish. Didox/Soliq ulanishi yo'q: qo'lda kiritiladi. */
export function EsfHolat({ kid, davr, versiya, yozadi, onOzgardi }: { kid: number; davr: Davr; versiya: number; yozadi: boolean; onOzgardi?: () => void }) {
  const [d, setD] = useState<BuxQqsHolat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [tanlangan, setTanlangan] = useState<QqsHolatQator | null>(null);
  const [raqam, setRaqam] = useState(''); const [sana, setSana] = useState(''); const [xavf, setXavf] = useState<EsfXavf | ''>('');
  const [holat, setHolat] = useState<EsfHolatT | ''>(''); const [tolangan, setTolangan] = useState('');
  const [dekChiq, setDekChiq] = useState(''); const [dekKir, setDekKir] = useState('');
  const op = useRef(yangiOperationId());
  const { bog, menyu } = useKontekstMenyu();
  const yukla = useCallback(async () => {
    const r = await buxQqsHolatOl(kid, { dan: davr.dan, gacha: davr.gacha });
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const tek = useMemo(() => (d ? deklaratsiyaTekshir(d, { chiqarilgan: sonOl(dekChiq), kirish: sonOl(dekKir) }) : null), [d, dekChiq, dekKir]);
  const diqqat = useMemo(() => (d ? eTiborTalab(d) : null), [d]);
  const xaridQatorlar = (d?.qatorlar ?? []).filter((x) => x.yon === 'xarid');
  const sotuvQatorlar = (d?.qatorlar ?? []).filter((x) => x.yon === 'sotuv');

  const tahrir = (x: QqsHolatQator) => {
    setTanlangan(x); setRaqam(x.esf_raqam ?? ''); setSana(x.esf_sana ?? ''); setXavf(x.esf_xavf ?? '');
    setHolat((x.esf_holat as EsfHolatT | null) ?? ''); setTolangan(x.tolangan_sana ?? ''); op.current = yangiOperationId();
  };
  const saqla = async () => {
    if (!tanlangan) return;
    const r = await buxQqsEsfYoz({ kompaniyaId: kid, qarzAsosId: tanlangan.manba_id, esfRaqam: raqam.trim() || null, esfSana: sana || null, esfXavf: xavf || null,
      esfHolat: holat || null, tolanganSana: tolangan || null, operationId: op.current });
    if (!r.ok) { setXato(buxXato(r)); return; }
    toast(t('ESF holati saqlandi'), 'ok'); setTanlangan(null); op.current = yangiOperationId(); void yukla(); onOzgardi?.();
  };

  return (
    <section className="space-y-3" aria-label={t('QQS va ESF holati')}>
      <h3 className="text-[13px] font-semibold">{t('QQS va ESF holati')}
        <Izoh matn={t('2026-yildan har ESF xavf darajasi oladi: yuqori xavfli ESF bo‘yicha kiruvchi QQS faqat to‘langandan keyin hisobga olinadi. Xavf darajasi va to‘lov sanasi hozircha qo‘lda kiritiladi (Didox/Soliq bilan ulanish yo‘q). Qoidani buxgalter tasdiqlasin (T).')} /></h3>
      <XatoQator xato={xato} />
      {menyu}
      <div className="fz-panel grid grid-cols-2 gap-2 text-[12.5px] md:grid-cols-4" aria-label={t('Kiruvchi QQS holatlari')}>
        {QQS_HOLATLAR.filter((k) => d?.xarid_jami[k]).map((k: QqsHolat) => (
          <div key={k}><span className="mb-1 block text-[11px] uppercase text-text-mute">{t(QQS_HOLAT_NOM[k].nom)}<Izoh matn={t(QQS_HOLAT_NOM[k].izoh)} /> · {d?.xarid_jami[k]?.soni}</span>
            <Son v={d?.xarid_jami[k]?.nds ?? null} qalin /></div>
        ))}
        {d && Object.keys(d.xarid_jami).length === 0 && <span className="text-text-mute">{t('Bu davrda kiruvchi QQS yo‘q.')}</span>}
      </div>
      {diqqat && diqqat.soni > 0 && (
        <p className="rounded-md border border-border px-2 py-1.5 text-[12.5px]" role="status">
          {t('Hisobga olinmaydigan kiruvchi QQS: {n} ta hujjat, jami', { n: diqqat.soni })} <Son v={diqqat.nds} qalin />
          {d && d.summasiz_asos > 0 ? ` · ${t('Summasiz hujjat: {n}', { n: d.summasiz_asos })}` : ''}
        </p>
      )}

      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full min-w-[900px] text-[12.5px]" aria-label={t('Kiruvchi ESF holati')}>
          <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Kontragent')}</th><th className={th}>{t('ESF')}</th>
            <th className={th}>{t('Xavf')}</th><th className={th}>{t('To‘langan')}</th><th className={`${th} text-right`}>{t('QQS')}</th><th className={th}>{t('Holat')}</th><th className={th} />
          </tr></thead>
          <tbody>
            {xaridQatorlar.length === 0 && <tr><td colSpan={9} className="px-2 py-4 text-center text-text-mute">{t('Bu davrda hujjat yo‘q.')}</td></tr>}
            {xaridQatorlar.map((x) => {
              const h = QQS_HOLAT_NOM[x.qqs_holat as QqsHolat];
              return (
                <tr key={`${x.manba_tur}:${x.manba_id}`} {...bog(() => [
                  ...(yozadi && XARID_MANBA.has(x.manba_tur) ? [{ nom: t('ESF kiritish'), bos: () => tahrir(x) }] : []),
                  ...(x.hujjat ? [nusxaBandi(t('Raqamni nusxalash'), x.hujjat)] : []),
                  ...(x.kontragent ? [nusxaBandi(t('Nomni nusxalash'), x.kontragent)] : []),
                ], { nom: x.hujjat ?? x.kontragent ?? undefined })} className="border-t border-border/50">
                  <td className={td}>{ddmmyyyy(x.sana)}</td><td className={td}>{x.hujjat ?? '—'}</td><td className={td}>{x.kontragent ?? '—'}</td>
                  <td className={td}>{x.esf_raqam ?? '—'}</td>
                  <td className={td}>{x.esf_xavf ? t(ORTA_NOM[x.esf_xavf]) : <span className="text-text-mute" title={t('Noma‘lum (kiritilmagan)')}>—</span>}</td>
                  <td className={td}>{x.tolangan_sana ? ddmmyyyy(x.tolangan_sana) : '—'}</td>
                  <td className={`${td} text-right`}><Son v={x.nds} /></td>
                  <td className={td}><span className={h?.ogohlantirish ? 'text-danger' : ''}>{h ? t(h.nom) : x.qqs_holat}</span></td>
                  <td className={td}>{yozadi && XARID_MANBA.has(x.manba_tur) && <button type="button" className="text-accent underline" onClick={() => tahrir(x)}>{t('ESF kiritish')}</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {tanlangan && (
        <div className="fz-panel space-y-2" role="group" aria-label={t('ESF kiritish')}>
          <div className="text-[12.5px] font-semibold">{t('ESF kiritish')}: {tanlangan.hujjat ?? `#${tanlangan.manba_id}`}</div>
          <EsfKiruvchiImport kompaniyaId={kid} key={`${tanlangan.manba_tur}:${tanlangan.manba_id}`} xarid={{ inn: tanlangan.inn, asos: tanlangan.asos, nds: tanlangan.nds }}
            onTaklif={(p) => { if (p.raqam) setRaqam(p.raqam); if (p.sana) setSana(p.sana); setHolat((h) => h || 'kutilmoqda'); }} />
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <label><span className={yorliq}>{t('ESF holati')}</span>
              <select className={kirit} value={holat} onChange={(e) => setHolat(e.target.value as EsfHolatT | '')}>
                <option value="">{t('ESF yo‘q')}</option><option value="kutilmoqda">{t('Kutilmoqda')}</option><option value="qabul">{t('Qabul qilingan')}</option><option value="rad">{t('Rad etilgan')}</option>
              </select></label>
            <label><span className={yorliq}>{t('ESF raqami')}</span><input className={kirit} value={raqam} maxLength={64} onChange={(e) => setRaqam(e.target.value)} /></label>
            <label><span className={yorliq}>{t('ESF sanasi')}</span><input type="date" className={kirit} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
            <label><span className={yorliq}>{t('Xavf darajasi')}</span>
              <select className={kirit} value={xavf} onChange={(e) => setXavf(e.target.value as EsfXavf | '')}>
                <option value="">{t('Noma‘lum')}</option><option value="past">{t('Past')}</option><option value="orta">{t('O‘rta')}</option><option value="yuqori">{t('Yuqori')}</option>
              </select></label>
            <label><span className={yorliq}>{t('Yetkazuvchiga to‘langan sana')}</span><input type="date" className={kirit} value={tolangan} onChange={(e) => setTolangan(e.target.value)} /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" className="rounded-md bg-accent px-3 py-1 text-[12.5px] text-white" onClick={() => void saqla()}>{t('Saqlash')}</button>
            <button type="button" className="rounded-md border border-border px-3 py-1 text-[12.5px]" onClick={() => setTanlangan(null)}>{t('Bekor')}</button>
          </div>
        </div>
      )}

      <div className="max-h-[40vh] overflow-auto">
        <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Sotuv ESF holati')}>
          <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Kontragent')}</th><th className={`${th} text-right`}>{t('QQS')}</th><th className={th}>{t('ESF holati (Forma-3)')}</th>
          </tr></thead>
          <tbody>
            {sotuvQatorlar.length === 0 && <tr><td colSpan={5} className="px-2 py-4 text-center text-text-mute">{t('Bu davrda hujjat yo‘q.')}</td></tr>}
            {sotuvQatorlar.map((x) => (
              <tr key={`${x.manba_tur}:${x.manba_id}`} {...bog(() => [
                ...(x.hujjat ? [nusxaBandi(t('Raqamni nusxalash'), x.hujjat)] : []),
                ...(x.kontragent ? [nusxaBandi(t('Nomni nusxalash'), x.kontragent)] : []),
              ], { nom: x.hujjat ?? x.kontragent ?? undefined })} className="border-t border-border/50">
                <td className={td}>{ddmmyyyy(x.sana)}</td><td className={td}>{x.hujjat ?? '—'}</td><td className={td}>{x.kontragent ?? '—'}</td>
                <td className={`${td} text-right`}><Son v={x.nds} /></td>
                <td className={td}>{x.qqs_holat === 'esf_yoq' ? <span className="text-danger">{t('ESF tayyorlanmagan')}</span> : t(SOTUV_ESF_NOM[x.qqs_holat] ?? x.qqs_holat)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="fz-panel space-y-2" role="group" aria-label={t('Deklaratsiya bilan solishtirish')}>
        <div className="text-[12.5px] font-semibold">{t('QQS reyestri ↔ deklaratsiya')}<Izoh matn={t('Deklaratsiyadagi summani qo‘lda kiriting. Kiritilmasa — tekshirilmagan (nol emas). Kiruvchi QQS faqat «hisobga olinadi» qismi bilan solishtiriladi.')} /></div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          <label><span className={yorliq}>{t('Deklaratsiya: chiqarilgan QQS')}</span><input className={kirit} inputMode="decimal" value={dekChiq} onChange={(e) => setDekChiq(e.target.value)} /></label>
          <div><span className={yorliq}>{t('Reyestr − deklaratsiya (sotuv)')}</span><Son v={tek?.chiqarilganFarq ?? null} qalin /></div>
          <label><span className={yorliq}>{t('Deklaratsiya: hisobga olinadigan QQS')}</span><input className={kirit} inputMode="decimal" value={dekKir} onChange={(e) => setDekKir(e.target.value)} /></label>
          <div><span className={yorliq}>{t('Reyestr − deklaratsiya (kiruvchi)')}</span><Son v={tek?.kirishFarq ?? null} qalin /></div>
        </div>
        {tek?.mos != null && <p role="status" className={tek.mos ? 'text-[12.5px]' : 'text-[12.5px] text-danger'}>{tek.mos ? t('Reyestr deklaratsiyaga mos.') : t('Farq bor: hujjatlar holatini tekshiring.')}</p>}
      </div>
    </section>
  );
}

const SOTUV_ESF_NOM: Record<string, string> = { tayyor: 'ESF tayyor', yuborildi: 'ESF yuborildi', qabul: 'ESF qabul qilingan', rad: 'ESF rad etilgan' };
