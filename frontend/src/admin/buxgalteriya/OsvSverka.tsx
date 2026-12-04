import { useMemo, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { buxOsvOl, buxSaldoImport, buxTolovOl, buxXato, type BuxOsv, type SaldoNatija } from '../../api/t2-bux-hisob';
import { readWorkbookGrids } from '../../lib/qarzdorlik/parse';
import { csvGrid } from '../../lib/buxgalteriya/bank';
import { osvKoruv, osvOqi, osvSaldoQatorlar, type OsvParse } from '../../lib/buxgalteriya/osv-parser';
import { osvSverka, type SverkaHolat } from '../../lib/buxgalteriya/osv-sverka';
import type { SaldoMoslik } from '../../lib/buxgalteriya/saldo';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { Izoh, Son, XatoQator } from './umumiy';
import { bugun, kirit, td, th, yorliq } from './yordamchi';

const HOLAT_NOM: Record<SverkaHolat, () => string> = {
  mos: () => t('Mos'), farq: () => t('Farq bor'), faqat_1c: () => t('Faqat 1C da'), faqat_qurai: () => t('Faqat QURAI da'),
};
const HOLAT_SINF: Record<SverkaHolat, string> = { mos: 'text-ok', farq: 'text-danger', faqat_1c: 'text-danger', faqat_qurai: 'text-warn' };
const so = (n: number) => n / 100;

/** «1C bilan sverka»: 1C ОСВ (Excel/CSV) → ko'rik (Dt = Kt, qator saldosi) → QURAI ОСВ bilan hisob-hisob solishtirish (parallel davr) va (ixtiyoriy) boshlang'ich qoldiq. */
export function OsvSverka({ kid, onOzgardi, tasdiqlaydi }: { kid: number; onOzgardi: () => void; tasdiqlaydi: boolean }) {
  const [nom, setNom] = useState<string | null>(null);
  const [osv, setOsv] = useState<OsvParse | null>(null);
  const [dan, setDan] = useState(''); const [gacha, setGacha] = useState('');
  const [qurai, setQurai] = useState<BuxOsv | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [moslik, setMoslik] = useState<SaldoMoslik>({ kontragentlar: [], shartnomalar: [] });
  const [koruv, setKoruv] = useState<SaldoNatija | null>(null);
  const [sana, setSana] = useState(bugun());
  const op = useRef(yangiOperationId());

  const ogohlar = useMemo(() => (osv ? osvKoruv(osv) : []), [osv]);
  const sverka = useMemo(() => (osv?.ok && qurai ? osvSverka(osv, qurai) : null), [osv, qurai]);
  const saldo = useMemo(() => (osv ? osvSaldoQatorlar(osv, moslik) : null), [osv, moslik]);
  const xatoSoni = ogohlar.filter((o) => o.daraja === 'xato').length;

  const faylTanla = async (f: File | undefined) => {
    if (!f) return;
    void aslFaylSaqla(f, { kompaniyaId: kid, turi: 'asl_boshqa' });
    try {
      const grid = /\.csv$|\.txt$/i.test(f.name) ? csvGrid(await f.text()) : ((await readWorkbookGrids(await f.arrayBuffer()))[0]?.grid ?? []);
      const p = osvOqi(grid);
      setNom(f.name); setOsv(p); setQurai(null); setKoruv(null); setXato(null); op.current = yangiOperationId();
      if (p.davr) { setDan(p.davr.dan); setGacha(p.davr.gacha); }
      const r = await buxTolovOl(kid, {});
      if (r.ok) {
        const k = new Map<number, { id: number; nom: string; inn: string | null }>();
        for (const s of r.natija.shartnomalar) if (s.kontragent_id != null && s.kontragent) k.set(s.kontragent_id, { id: s.kontragent_id, nom: s.kontragent, inn: s.inn });
        setMoslik({ kontragentlar: [...k.values()], shartnomalar: r.natija.shartnomalar.map((s) => ({ id: s.id, raqam: s.raqam, kontragent_id: s.kontragent_id })) });
      }
    } catch { setXato(t('Faylni o‘qib bo‘lmadi. CSV yoki Excel (.xlsx) yuklang.')); }
  };
  const solishtir = async () => {
    if (!dan || !gacha) return;
    setBand(true); const r = await buxOsvOl(kid, { dan, gacha }); setBand(false);
    if (r.ok) { setQurai(r.natija); setXato(null); } else setXato(r.error);
  };
  const saldoYubor = async (dry: boolean) => {
    if (!saldo?.mumkin) return;
    setBand(true);
    const r = await buxSaldoImport({ kompaniyaId: kid, sana, qarshi: '8810', qatorlar: saldo.qatorlar, dry, operationId: dry ? yangiOperationId() : op.current });
    setBand(false); setKoruv(r);
    if (dry) { setXato(r.ok ? null : (r.xatolar?.length ? null : buxXato(r))); return; }
    if (!r.ok) { setXato(buxXato(r)); op.current = yangiOperationId(); return; }
    toast(t('Boshlang‘ich qoldiq yozildi: {n} ta provodka', { n: r.yozildi ?? 0 }), 'ok'); onOzgardi();
  };

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <XatoQator xato={xato} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('1C bilan sverka (оборотно-сальдовая ведомость)')}</span>
        <Izoh matn={t('1C dan «оборотно-сальдовая ведомость» (Excel/CSV) yuklang: avval fayl ichidagi muvozanat tekshiriladi, keyin har hisob QURAI ОСВ bilan solishtiriladi. Parallel davrda 1C asosiy qoladi; farq — tekshiruv signali.')} />
        <label className="fz-btn cursor-pointer"><FileUp size={14} /> {t('1C ОСВ faylini tanlash')}<input type="file" className="hidden" accept=".csv,.txt,.xlsx,.xls" aria-label={t('1C ОСВ fayli')} onChange={(e) => void faylTanla(e.target.files?.[0])} /></label>
        {nom && <span className="text-[12px] text-text-mute">{nom}</span>}
      </div>
      {osv && (
        <div className="fz-panel space-y-2" role="status" aria-label={t('1C ОСВ ko‘rigi')}>
          {!osv.ok
            ? <p className="text-[12.5px] text-danger">{t('Fayl 1C ОСВ ga o‘xshamaydi (Debet/Kredit ustunlari yoki hisob qatorlari topilmadi).')}</p>
            : <p className="text-[12.5px]">{t('O‘qildi: {n} ta hisob; o‘tkazildi: {s}; xato: {x}; ogohlantirish: {o}.', { n: osv.qatorlar.length, s: osv.otkazildi, x: xatoSoni, o: ogohlar.length - xatoSoni })}</p>}
          {ogohlar.length > 0 && (
            <table className="w-full max-w-xl text-[12px]" aria-label={t('Ko‘rik xabarlari')}>
              <thead><tr className="text-left text-text-mute"><th className={th}>{t('Xabar')}</th><th className={th}>{t('Hisob')}</th><th className={th}>{t('Qator')}</th><th className={`${th} text-right`}>{t('Farq')}</th></tr></thead>
              <tbody>{ogohlar.slice(0, 50).map((o, i) => (
                <tr key={i} className="border-t border-border/50"><td className={`${td} ${o.daraja === 'xato' ? 'text-danger' : 'text-warn'}`}>{o.kod}{o.tafsilot ? ` · ${o.tafsilot}` : ''}</td><td className={td}>{o.hisob ?? ''}</td><td className={td}>{o.qator ?? ''}</td><td className={`${td} text-right`}><Son v={o.farqTiyin == null ? null : so(o.farqTiyin)} /></td></tr>
              ))}</tbody>
            </table>
          )}
          {osv.ok && (
            <div className="flex flex-wrap items-end gap-2">
              <div><span className={yorliq}>{t('Davr boshi')}</span><input type="date" className={`${kirit} w-36`} aria-label={t('Davr boshi')} value={dan} onChange={(e) => { setDan(e.target.value); setQurai(null); }} /></div>
              <div><span className={yorliq}>{t('Davr oxiri')}</span><input type="date" className={`${kirit} w-36`} aria-label={t('Davr oxiri')} value={gacha} onChange={(e) => { setGacha(e.target.value); setQurai(null); }} /></div>
              <button type="button" className="fz-btn" disabled={band || !dan || !gacha} onClick={() => void solishtir()}>{t('QURAI ОСВ bilan solishtirish')}</button>
            </div>
          )}
        </div>
      )}
      {sverka && (
        <div className="space-y-2" role="region" aria-label={t('QURAI ОСВ ↔ 1C ОСВ')}>
          {sverka.davrMos === false && <p role="alert" className="text-[12.5px] text-warn">{t('Diqqat: fayl davri QURAI davriga to‘g‘ri kelmaydi — farqlar davr tafovutidan bo‘lishi mumkin.')}</p>}
          <p className="text-[12.5px]">
            {(['mos', 'farq', 'faqat_1c', 'faqat_qurai'] as const).map((h) => <span key={h} className={`mr-3 ${HOLAT_SINF[h]}`}>{HOLAT_NOM[h]()}: <b>{sverka.soni[h]}</b></span>)}
            {t('Σ|yopilish farqi|')}: <Son v={so(sverka.jamiFarqTiyin)} qalin />
          </p>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[900px] text-[12.5px]" aria-label={t('Sverka jadvali')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Hisob')}</th><th className={th}>{t('Holat')}</th>
                <th className={`${th} text-right`}>{t('Yopilish 1C')}</th><th className={`${th} text-right`}>{t('Yopilish QURAI')}</th><th className={`${th} text-right`}>{t('Farq (yopilish)')}</th>
                <th className={`${th} text-right`}>{t('Farq (ochilish)')}</th><th className={`${th} text-right`}>{t('Farq Debet')}</th><th className={`${th} text-right`}>{t('Farq Kredit')}</th>
              </tr></thead>
              <tbody>{sverka.qatorlar.map((q) => (
                <tr key={q.hisob} className="border-t border-border/50">
                  <td className={td}><b>{q.hisob}</b> <span className="text-text-mute">{q.nom}</span></td>
                  <td className={`${td} ${HOLAT_SINF[q.holat]}`}>{HOLAT_NOM[q.holat]()}</td>
                  <td className={`${td} text-right`}><Son v={q.c1 ? so(q.c1.yopilish) : null} /></td>
                  <td className={`${td} text-right`}><Son v={q.qurai ? so(q.qurai.yopilish) : null} /></td>
                  <td className={`${td} text-right`}><Son v={so(q.farq.yopilish)} qalin={q.holat !== 'mos'} /></td>
                  <td className={`${td} text-right`}><Son v={so(q.farq.ochilish)} /></td><td className={`${td} text-right`}><Son v={so(q.farq.dt)} /></td><td className={`${td} text-right`}><Son v={so(q.farq.kt)} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
      {osv?.ok && saldo && tasdiqlaydi && (
        <div className="fz-panel space-y-2" role="group" aria-label={t('ОСВ dan boshlang‘ich qoldiq')}>
          <p className="text-[12.5px] text-text-mute">{saldo.mumkin
            ? t('Shu ОСВ ning davr boshi saldosini boshlang‘ich qoldiq sifatida yozish: {n} qator, kontragent moslanmadi: {m}.', { n: saldo.qatorlar.length, m: saldo.moslanmadi })
            : t('Bu ОСВ dan boshlang‘ich qoldiq yozib bo‘lmaydi (4 raqamli hisoblar kerak).')}</p>
          {saldo.mumkin && (
            <div className="flex flex-wrap items-end gap-2">
              <div><span className={yorliq}>{t('Qoldiq sanasi')}</span><input type="date" className={`${kirit} w-36`} aria-label={t('Qoldiq sanasi')} value={sana} onChange={(e) => { setSana(e.target.value); setKoruv(null); }} /></div>
              <button type="button" className="fz-btn" disabled={band || xatoSoni > 0} onClick={() => void saldoYubor(true)}>{t('Ko‘rik (tekshirish)')}</button>
              <button type="button" className="fz-btn" disabled={band || !koruv?.ok || !koruv.dry} onClick={() => void saldoYubor(false)}>{t('Yozish')}</button>
            </div>
          )}
          {koruv && <p className="text-[12.5px]">{t('Yoziladigan qator')}: <b>{koruv.yozilishi ?? 0}</b> · {t('Jami Debet')}: <Son v={koruv.jami_dt ?? 0} /> · {t('jami Kredit')}: <Son v={koruv.jami_kt ?? 0} /> · {t('Farq')}: <Son v={koruv.farq ?? 0} /></p>}
        </div>
      )}
    </div>
  );
}
