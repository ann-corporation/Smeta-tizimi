import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Undo2 } from 'lucide-react';
import { t, tilLocale } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { sbT2ObyektlarOlKomp, yangiOperationId } from '../../api/supabase';
import type { BuxHisob } from '../../api/t2-bux-hisob';
import { hisobdorOl, hisobdorYoz, type HisobdorAmal, type HisobdorChekYuk } from '../../api/t2-bux-hisobdor';
import { CHEK_TUR, hisobdorXato, kunOtdi, shubhaMatni, YANGI_KAT, type ChekTur, type Hisobdor, type HisobdorHisobot, type HisobdorXodim } from '../../lib/buxgalteriya/hisobdor';
import { pulSon } from '../../lib/buxgalteriya/pul';
import { ayirma2, yigindi2 } from '../../lib/hisob-yadro';
import { sonOl } from '../../lib/qarzdorlik/parse';
import { hisobdorOrderYoz } from './hisobdorOrderYoz';
import { Izoh, Son, XatoQator } from './umumiy';
import { bugun, ddmmyyyy, kirit, td, th, yorliq } from './yordamchi';

const orderNom = (o: { tur: string; raqam: number; yil: number }) => `${o.tur === 'kirim' ? 'ПКО' : 'РКО'} № ${o.raqam}/${o.yil}`;

/** Xodimga hisobot sharti bilan berilgan naqd pul: kimda qancha qolgani, berish va qaytarish, chek bilan avans hisoboti. */
export function Hisobdorlar({ kid, versiya, hisoblar, yozadi, onOzgardi }: { kid: number; versiya: number; hisoblar: BuxHisob[]; yozadi: boolean; onOzgardi: () => void }) {
  const [d, setD] = useState<Hisobdor | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yoq, setYoq] = useState(false);
  const [band, setBand] = useState(false);
  const yukla = useCallback(async () => {
    const r = await hisobdorOl(kid, tanlangan);
    if (r.ok) { setD(r.d); setXato(null); setYoq(false); } else if (r.code === 'FUNKSIYA_YOQ') setYoq(true); else setXato(hisobdorXato(r));
  }, [kid, tanlangan]);
  useEffect(() => { void yukla(); }, [yukla, versiya]);
  const bajar = async (data: HisobdorAmal, op: string, xabar: string): Promise<boolean> => {
    setXato(null); setBand(true);
    try {
      const r = await hisobdorYoz(kid, data, op);
      if (!r.ok) { setXato(hisobdorXato(r)); return false; }
      toast(xabar, 'ok'); void yukla(); onOzgardi(); return true;
    } catch (e) { setXato(e instanceof Error && e.message ? e.message : t('Saqlanmadi: aloqa xatosi.')); return false; } finally { setBand(false); }
  };
  if (yoq) return <p role="status" className="text-[13px] text-text-mute">{t('Xodimdagi naqd pul hisobi serverda hali yoqilmagan.')}</p>;
  if (!d) return xato ? <XatoQator xato={xato} qayta={() => void yukla()} /> : <p className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</p>;
  const kun = bugun();
  const pulli = d.xodimlar.filter((x) => x.qoldiq !== 0 || (x.berilgan ?? 0) !== 0);
  const x = d.xodimlar.find((k) => k.kadr_id === tanlangan) ?? null;
  const xodimsiz = d.xodimsiz ?? [];
  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('Xodimdagi naqd pul')} ({d.hisob})</span>
        <Izoh matn={t('Kassadan xodimga berilgan pul xarajat emas: u chek topshirilgandagina xarajat bo‘ladi. Oylik avansi bu yerga kirmaydi, u «Ish haqi» bo‘limida.')} />
        <span className="text-[12.5px] text-text-mute">{t('Xodimlarda jami')}: <Son v={d.jami} qalin /></span>
      </div>
      {d.hisob_bor === false && <p role="alert" className="text-[12.5px] text-warn">{t('{h} hisobi hisoblar rejasida yo‘q yoki faol emas: avval uni yoqing.', { h: d.hisob })}</p>}
      {(d.boshqa_yozuv ?? 0) !== 0 && <p role="alert" className="text-[12.5px] text-warn">{t('{h} hisobida xodimga bog‘lanmagan boshqa yozuvlar bor: {s}. Ular qo‘lda provodka yoki boshlang‘ich qoldiq bo‘lishi mumkin.', { h: d.hisob, s: pulSon(d.boshqa_yozuv) })}</p>}
      {xodimsiz.length > 0 && (
        <div className="fz-panel space-y-2" role="group" aria-label={t('Xodimi ko‘rsatilmagan orderlar')}>
          <p className="text-[12.5px] font-semibold">{t('Xodimi ko‘rsatilmagan {n} ta order: {s}', { n: xodimsiz.length, s: pulSon(d.xodimsiz_jami) })}</p>
          {xodimsiz.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="min-w-0 flex-1">{orderNom(o)} · {ddmmyyyy(o.sana)} · <Son v={o.summa} /> {o.asos ? `· ${o.asos}` : ''}</span>
              {yozadi && <select aria-label={t('{o}: xodim', { o: orderNom(o) })} className={`${kirit} w-56`} value="" disabled={band} onChange={(e) => { if (e.target.value) void bajar({ amal: 'bogla', order_id: o.id, kadr_id: Number(e.target.value) }, yangiOperationId(), t('Order xodimga bog‘landi')); }}>
                <option value="">{t('Xodimni tanlang')}</option>{d.xodimlar.map((k) => <option key={k.kadr_id} value={k.kadr_id}>{k.ism}</option>)}</select>}
            </div>
          ))}
        </div>
      )}
      <div className="overflow-auto">
        <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Kimda qancha qolgan')}>
          <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Xodim')}</th><th className={`${th} text-right`}>{t('Berilgan')}</th><th className={`${th} text-right`}>{t('Hisobot')}</th><th className={`${th} text-right`}>{t('Qaytgan')}</th><th className={`${th} text-right`}>{t('Qo‘lida qolgan')}</th><th className={th}>{t('Qachondan beri')}</th></tr></thead>
          <tbody>
            {pulli.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-text-mute">{t('Hozir hech kimda hisobotsiz pul yo‘q.')}</td></tr>}
            {pulli.map((k) => { const n = k.qoldiq > 0 ? kunOtdi(k.eng_eski, kun) : null; return (
              <tr key={k.kadr_id} className={`border-t border-border/50 ${k.kadr_id === tanlangan ? 'bg-accent/10' : ''}`}>
                <td className={td}><button type="button" className="text-accent underline" onClick={() => setTanlangan(k.kadr_id)}>{k.ism ?? `#${k.kadr_id}`}</button>{k.faol === false && <span className="ml-1 text-warn">{t('ishdan ketgan')}</span>}</td>
                <td className={`${td} text-right`}><Son v={k.berilgan} /></td><td className={`${td} text-right`}><Son v={k.hisobot} /></td><td className={`${td} text-right`}><Son v={k.qaytgan} /></td>
                <td className={`${td} text-right`}><Son v={k.qoldiq} qalin />{k.qoldiq < 0 && <div className="text-[11px] text-text-mute">{t('kompaniya unga qarz')}</div>}</td>
                <td className={td}>{n == null ? '' : t('{s} dan, {n} kun', { s: ddmmyyyy(k.eng_eski), n })}</td>
              </tr>); })}
          </tbody>
        </table>
      </div>
      <label className="block max-w-sm"><span className={yorliq}>{t('Xodim')}</span>
        <select aria-label={t('Xodim')} className={kirit} value={tanlangan ?? ''} onChange={(e) => setTanlangan(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('Xodimni tanlang')}</option>{d.xodimlar.map((k) => <option key={k.kadr_id} value={k.kadr_id}>{k.ism}{k.lavozim ? ` · ${k.lavozim}` : ''}</option>)}</select></label>
      {x && yozadi && <PulForma key={`p${x.kadr_id}`} kid={kid} x={x} onXato={setXato} onSaqlandi={() => { void yukla(); onOzgardi(); }} />}
      {x && yozadi && <HisobotForma key={`h${x.kadr_id}`} kid={kid} x={x} d={d} hisoblar={hisoblar} onXato={setXato} onSaqlandi={() => { void yukla(); onOzgardi(); }} />}
      {x && d.kadr_id === x.kadr_id && <Tarix d={d} yozadi={yozadi} band={band} onBekor={async (h) => {
        if (!(await tasdiqSora({ sarlavha: t('Hisobot №{n} ni bekor qilish', { n: `${h.raqam}/${h.yil}` }), matn: t('Teskari yozuv (storno) yoziladi va pul yana xodim zimmasida ko‘rinadi. Shu hisobot o‘zi ochgan xarajatlar ham bekor bo‘ladi.'), tasdiqMatni: t('Bekor qilish'), bekorMatni: t('Yopish'), xavfli: true }))) return;
        await bajar({ amal: 'hisobot_bekor', id: h.id }, yangiOperationId(), t('Hisobot bekor qilindi'));
      }} />}
    </div>
  );
}

/** Kassadan berish yoki qaytarib olish: oddiy kassa orderi, faqat xodimi ko'rsatilgan. */
function PulForma({ kid, x, onXato, onSaqlandi }: { kid: number; x: HisobdorXodim; onXato: (m: string | null) => void; onSaqlandi: () => void }) {
  const [tur, setTur] = useState<'kirim' | 'chiqim'>('chiqim');
  const [sana, setSana] = useState(bugun());
  const [summa, setSumma] = useState('');
  const [asos, setAsos] = useState('');
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const yangi = () => { op.current = yangiOperationId(); };
  const yoz = async () => {
    onXato(null); setBand(true);
    try {
      const r = await hisobdorOrderYoz(kid, { tur, sana, summa: sonOl(summa) ?? 0, kadrId: x.kadr_id, asos: asos || null }, op.current);
      if (!r) return;
      if (!r.ok) { onXato(hisobdorXato(r)); return; }
      toast(t('Order №{n} yozildi', { n: r.raqam ?? 0 }), 'ok'); yangi(); setSumma(''); setAsos(''); onSaqlandi();
    } catch (e) { onXato(e instanceof Error && e.message ? e.message : t('Saqlanmadi: aloqa xatosi.')); } finally { setBand(false); }
  };
  return (
    <div className="fz-panel grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label={t('Pul berish yoki qaytarish')}>
      <div><span className={yorliq}>{t('Amal')}</span><select aria-label={t('Amal')} className={kirit} value={tur} onChange={(e) => { setTur(e.target.value as 'kirim' | 'chiqim'); yangi(); }}><option value="chiqim">{t('Pul berish')}</option><option value="kirim">{t('Pulni qaytarib olish')}</option></select></div>
      <div><span className={yorliq}>{t('Sana')}</span><input type="date" aria-label={t('Order sanasi')} className={kirit} value={sana} onChange={(e) => { setSana(e.target.value); yangi(); }} /></div>
      <div><span className={yorliq}>{t('Summa')}</span><MoneyInput aria-label={t('Order summasi')} inputMode="decimal" className=" tabular-nums" value={summa} onValueChange={(v) => { setSumma(v); yangi(); }} /></div>
      <div><span className={yorliq}>{t('Nima uchun')}</span><input aria-label={t('Nima uchun')} className={kirit} maxLength={200} value={asos} onChange={(e) => { setAsos(e.target.value); yangi(); }} /></div>
      <div className="flex items-end"><button type="button" className="fz-btn" disabled={band || !sana || !sonOl(summa)} onClick={() => void yoz()}>{band ? t('Saqlanmoqda…') : t('Orderni yozish')}</button></div>
    </div>
  );
}

type Qator = { kalit: number; tur: ChekTur; chek_raqam: string; chek_sana: string; summa: string; izoh: string; kat: string; obyekt: string; havola: string; hisob: string };
const yangiQator = (kalit: number): Qator => ({ kalit, tur: 'xarajat', chek_raqam: '', chek_sana: bugun(), summa: '', izoh: '', kat: 'МАШ', obyekt: '', havola: '', hisob: '' });
const toliqmi = (q: Qator) => !!q.chek_raqam.trim() && !!q.chek_sana && !!sonOl(q.summa) && (q.tur === 'yangi' ? !!q.obyekt : q.tur === 'hisob' ? !!q.hisob && q.izoh.trim().length >= 3 : !!q.havola);
const yuk = (q: Qator): HisobdorChekYuk => ({
  tur: q.tur, chek_raqam: q.chek_raqam.trim(), chek_sana: q.chek_sana, summa: String(sonOl(q.summa) ?? 0), izoh: q.izoh.trim() || null,
  ...(q.tur === 'yangi' ? { kat: q.kat, obyekt_id: Number(q.obyekt) } : q.tur === 'xarajat' ? { xarajat_id: Number(q.havola) } : q.tur === 'ombor' ? { harakat_id: Number(q.havola) } : { dt_kod: q.hisob }),
});

/** Avans hisoboti: har chek yo oldin yozilgan hujjatni yopadi, yo yangi xarajat ochadi. Bitta xarajat ikki marta yozilmasligi serverda tekshiriladi. */
function HisobotForma({ kid, x, d, hisoblar, onXato, onSaqlandi }: { kid: number; x: HisobdorXodim; d: Hisobdor; hisoblar: BuxHisob[]; onXato: (m: string | null) => void; onSaqlandi: () => void }) {
  const [sana, setSana] = useState(bugun());
  const [izoh, setIzoh] = useState('');
  const keyingi = useRef(1);
  const [q, setQ] = useState<Qator[]>(() => [yangiQator(0)]);
  const [band, setBand] = useState(false);
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const op = useRef(yangiOperationId());
  const ru = tilLocale().startsWith('ru');
  useEffect(() => {
    let tirik = true;
    void sbT2ObyektlarOlKomp(kid).then((r) => { if (tirik && r.ok) setObyektlar((r.qatorlar ?? []).map((o) => ({ id: o.id, nom: o.nom }))); }).catch(() => undefined);
    return () => { tirik = false; };
  }, [kid]);
  const ozgar = (kalit: number, o: Partial<Qator>) => { op.current = yangiOperationId(); setQ((l) => l.map((z) => (z.kalit === kalit ? { ...z, ...o } : z))); };
  const jami = yigindi2(q.map((z) => sonOl(z.summa)));
  const qoladi = ayirma2(x.qoldiq, jami) ?? 0;
  const xarajatHisoblari = hisoblar.filter((h) => h.faol && /^(25|94)\d\d$/.test(h.kod));
  const yoz = async () => {
    onXato(null); setBand(true);
    try {
      const data = { amal: 'hisobot' as const, kadr_id: x.kadr_id, sana, izoh: izoh.trim() || null, cheklar: q.map(yuk) };
      let r = await hisobdorYoz(kid, data, op.current);
      if (!r.ok && r.code === 'SHUBHA' && r.shubha?.length) {
        if (!(await tasdiqSora({ sarlavha: t('Tekshirib ko‘ring'), matn: `${r.shubha.map(shubhaMatni).join('; ')}. ${t('Hammasi to‘g‘ri bo‘lsagina saqlang.')}`, tasdiqMatni: t('Baribir saqlash'), xavfli: true }))) return;
        r = await hisobdorYoz(kid, { ...data, tasdiq: [...new Set(r.shubha.map((s) => s.kod))] }, op.current);
      }
      if (!r.ok) { onXato(r.code === 'SHUBHA' && r.shubha?.length ? r.shubha.map(shubhaMatni).join('; ') : hisobdorXato(r)); return; }
      toast(t('Avans hisoboti №{n} yozildi. Xodimda qoldi: {q}', { n: `${r.raqam}/${r.yil}`, q: pulSon(r.xodimda) }), 'ok');
      op.current = yangiOperationId(); setQ([yangiQator(keyingi.current++)]); setIzoh(''); onSaqlandi();
    } catch (e) { onXato(e instanceof Error && e.message ? e.message : t('Saqlanmadi: aloqa xatosi.')); } finally { setBand(false); }
  };
  return (
    <div className="fz-panel space-y-2" role="group" aria-label={t('Avans hisoboti')}>
      <p className="text-[12.5px] font-semibold">{t('Avans hisoboti')}: {x.ism} · {t('qo‘lida')} <Son v={x.qoldiq} /></p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div><span className={yorliq}>{t('Hisobot sanasi')}</span><input type="date" aria-label={t('Hisobot sanasi')} className={kirit} value={sana} onChange={(e) => { setSana(e.target.value); op.current = yangiOperationId(); }} /></div>
        <div className="col-span-1 sm:col-span-3"><span className={yorliq}>{t('Izoh')}</span><input aria-label={t('Hisobot izohi')} className={kirit} maxLength={300} value={izoh} onChange={(e) => { setIzoh(e.target.value); op.current = yangiOperationId(); }} /></div>
      </div>
      {q.map((z, i) => (
        <div key={z.kalit} className="grid grid-cols-2 gap-2 border-t border-border/50 pt-2 sm:grid-cols-6" role="group" aria-label={t('{n}-chek', { n: i + 1 })}>
          <div><span className={yorliq}>{t('Chek raqami')}</span><input aria-label={t('{n}-chek raqami', { n: i + 1 })} className={kirit} maxLength={60} value={z.chek_raqam} onChange={(e) => ozgar(z.kalit, { chek_raqam: e.target.value })} /></div>
          <div><span className={yorliq}>{t('Chek sanasi')}</span><input type="date" aria-label={t('{n}-chek sanasi', { n: i + 1 })} className={kirit} max={sana} value={z.chek_sana} onChange={(e) => ozgar(z.kalit, { chek_sana: e.target.value })} /></div>
          <div><span className={yorliq}>{t('Summa')}</span><MoneyInput aria-label={t('{n}-chek summasi', { n: i + 1 })} inputMode="decimal" className=" tabular-nums" value={z.summa} onValueChange={(v) => ozgar(z.kalit, { summa: v })} /></div>
          <div><span className={yorliq}>{t('Nimaga sarflandi')}</span><select aria-label={t('{n}-chek turi', { n: i + 1 })} className={kirit} value={z.tur} onChange={(e) => ozgar(z.kalit, { tur: e.target.value as ChekTur, havola: '' })}>{(Object.keys(CHEK_TUR) as ChekTur[]).map((k) => <option key={k} value={k}>{CHEK_TUR[k]()}</option>)}</select></div>
          {(z.tur === 'xarajat' || z.tur === 'ombor') && <div className="col-span-2"><span className={yorliq}>{CHEK_TUR[z.tur]()}</span>
            <select aria-label={t('{n}-chek hujjati', { n: i + 1 })} className={kirit} value={z.havola} onChange={(e) => {
              const id = Number(e.target.value), s = z.tur === 'ombor' ? d.kirimlar?.find((k) => k.id === id)?.summa : d.xarajatlar?.find((k) => k.id === id)?.summa;
              ozgar(z.kalit, { havola: e.target.value, ...(!z.summa && s ? { summa: String(s) } : {}) });
            }}>
              <option value="">{t('Hujjatni tanlang (oxirgi 90 kun)')}</option>
              {z.tur === 'ombor'
                ? (d.kirimlar ?? []).map((k) => <option key={k.id} value={k.id}>{`${ddmmyyyy(k.sana)} · ${k.nomi ?? ''} ${k.hajm ?? ''} ${k.birlik ?? ''} · ${k.summa == null ? t('narxsiz') : pulSon(k.summa)}${k.qarzda ? ` · ${t('yetkazib beruvchi qarzida')}` : ''}${k.obyekt ? ` · ${k.obyekt}` : ''}`}</option>)
                : (d.xarajatlar ?? []).map((k) => <option key={k.id} value={k.id}>{`${ddmmyyyy(k.sana)} · ${pulSon(k.summa)} · ${k.izoh || k.hujjat || k.kat}${k.obyekt ? ` · ${k.obyekt}` : ''}`}</option>)}
            </select></div>}
          {z.tur === 'yangi' && <><div><span className={yorliq}>{t('Xarajat turi')}</span><select aria-label={t('{n}-chek xarajat turi', { n: i + 1 })} className={kirit} value={z.kat} onChange={(e) => ozgar(z.kalit, { kat: e.target.value })}>{YANGI_KAT.map(([k, nom]) => <option key={k} value={k}>{nom()}</option>)}</select></div>
            <div><span className={yorliq}>{t('Obyekt')}</span><select aria-label={t('{n}-chek obyekti', { n: i + 1 })} className={kirit} value={z.obyekt} onChange={(e) => ozgar(z.kalit, { obyekt: e.target.value })}><option value="">—</option><ObyektOptionlari yordamchi kompaniyaId={kid} obyektlar={obyektlar} /></select></div></>}
          {z.tur === 'hisob' && <div className="col-span-2"><span className={yorliq}>{t('Xarajat hisobi')}</span><select aria-label={t('{n}-chek xarajat hisobi', { n: i + 1 })} className={kirit} value={z.hisob} onChange={(e) => ozgar(z.kalit, { hisob: e.target.value })}><option value="">—</option>{xarajatHisoblari.map((h) => <option key={h.kod} value={h.kod}>{h.kod} · {ru ? h.nom_ru : h.nom_uz}</option>)}</select></div>}
          <div className="col-span-full flex items-center gap-2"><input aria-label={t('{n}-chek izohi', { n: i + 1 })} placeholder={t('Nima olindi')} className={`${kirit} flex-1`} maxLength={300} value={z.izoh} onChange={(e) => ozgar(z.kalit, { izoh: e.target.value })} />
            {q.length > 1 && <button type="button" className="fz-btn" aria-label={t('{n}-chekni olib tashlash', { n: i + 1 })} onClick={() => { op.current = yangiOperationId(); setQ((l) => l.filter((y) => y.kalit !== z.kalit)); }}><Trash2 size={12} /></button>}</div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn" disabled={q.length >= 100} onClick={() => { op.current = yangiOperationId(); setQ((l) => [...l, yangiQator(keyingi.current++)]); }}><Plus size={12} /> {t('Yana chek')}</button>
        <span className="text-[12.5px]">{t('Cheklar jami')}: <Son v={jami} qalin /> · {qoladi >= 0 ? t('xodimda qoladi') : t('kompaniya xodimga qarz bo‘ladi')}: <Son v={Math.abs(qoladi)} /></span>
        <button type="button" className="fz-btn" disabled={band || !sana || !q.every(toliqmi)} onClick={() => void yoz()}>{band ? t('Saqlanmoqda…') : t('Hisobotni yozish')}</button>
      </div>
      {!q.every(toliqmi) && <p className="text-[12px] text-text-mute">{t('Har chekda raqam, sana, summa va nimaga sarflangani to‘ldirilsin. Ish haqi, material va subpudrat puli bu yerdan yozilmaydi.')}</p>}
    </div>
  );
}

type Bekor = (h: HisobdorHisobot) => unknown;
function Tarix({ d, yozadi, band, onBekor }: { d: Hisobdor; yozadi: boolean; band: boolean; onBekor: Bekor }) {
  const orderlar = d.orderlar ?? [], hisobotlar = d.hisobotlar ?? [];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><p className="mb-1 text-[12.5px] font-semibold">{t('Kassa orderlari')}</p>
        {orderlar.length === 0 && <p className="text-[12px] text-text-mute">{t('Order yo‘q.')}</p>}
        <ul className="space-y-1 text-[12.5px]">{orderlar.map((o) => <li key={o.id} className={o.holat === 'bekor' ? 'text-text-mute line-through' : ''}>{orderNom(o)} · {ddmmyyyy(o.sana)} · {o.tur === 'chiqim' ? t('berildi') : t('qaytdi')} <Son v={o.summa} /></li>)}</ul></div>
      <div><p className="mb-1 text-[12.5px] font-semibold">{t('Avans hisobotlari')}</p>
        {hisobotlar.length === 0 && <p className="text-[12px] text-text-mute">{t('Hisobot hali yo‘q.')}</p>}
        <ul className="space-y-2 text-[12.5px]">{hisobotlar.map((h) => (
          <li key={h.id} className={h.holat === 'bekor' ? 'text-text-mute line-through' : ''}>
            <div className="flex items-center gap-2"><span className="flex-1">№ {h.raqam}/{h.yil} · {ddmmyyyy(h.sana)} · <Son v={h.summa} qalin /></span>
              {yozadi && h.holat === 'faol' && <button type="button" className="fz-btn" disabled={band} aria-label={t('Hisobot №{n} ni bekor qilish', { n: `${h.raqam}/${h.yil}` })} onClick={() => void onBekor(h)}><Undo2 size={12} /></button>}</div>
            {h.cheklar.map((c) => <div key={c.id} className="pl-3 text-text-mute">{t('chek')} {c.chek_raqam} · {ddmmyyyy(c.chek_sana)} · <Son v={c.summa} /> · {c.material || c.izoh || CHEK_TUR[c.tur]?.()}{c.obyekt ? ` · ${c.obyekt}` : ''}
              {c.keyin_qarzga && <span className="block text-warn">{t('Bu kirim keyin yetkazib beruvchi qarziga ham yozilgan: omborda ikki marta turibdi. Hisobotni bekor qilib, qayta yozing.')}</span>}
              {c.manba_bekor && <span className="block text-warn">{t('Chek bog‘langan hujjat keyin bekor qilingan: hisobotni tekshiring.')}</span>}</div>)}
          </li>))}</ul></div>
    </div>
  );
}
