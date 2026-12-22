import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, LoaderCircle } from 'lucide-react';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { fakturaSaqla, manbaQatorlari, narxManbalari, narxPaketYoz, natijaOl } from '../../api/t2-taminot-nazorat';
import { t } from '../../i18n/til';
import { davrOrtachasi, eslangan, hujjatQatorlari, kirimJuftla, manbaGuruh, narxTaqsimla, type Juft } from '../../lib/taminot-nazorat/bir-c';
import type { Kirim } from '../../lib/taminot-nazorat/hisob';
import type { Kuzatuv } from '../../lib/taminot-nazorat/kuzatuv';
import { excelNarxOqi, narxQiymati, type ExcelNarx, type ExcelOqish, type NdsTanlov } from '../../lib/taminot-nazorat/narx-kiritish';
import { toast } from '../../umumiy/ui/Toast';
import { foiz, pul } from './matn';

const XATO = { NOM_YOQ: 'nom yo‘q', BIRLIK_YOQ: 'birlik yo‘q', NARX_YOQ: 'narx yo‘q', SANA_XATO: 'sana noto‘g‘ri' } as const;
/** Shu balldan yuqori taklif «O‘xshashlarini tasdiqlash» bilan birdan tasdiqlanadi. */
const ISHONCHLI = 0.75;
const birlik = (kalit: string) => kalit.slice(kalit.lastIndexOf('|') + 1);
const narxlar = (xs: readonly ExcelNarx[] | undefined) => [...new Set((xs ?? []).map((x) => x.narx))].slice(0, 3).map(pul).join(' · ');
type Manba = { id: number | null; nom: string; nds: NdsTanlov | null; satrlar: ExcelNarx[]; xatolar: ExcelOqish['xatolar']; fayl: File | null };

/**
 * Narx manbasi (saqlangan 1C hisoboti yoki yangi fayl) -> narxsiz kirimlar. Aniq nomlar o'zi bog'lanadi, qolganini odam ommaviy tasdiqlaydi;
 * tasdiqlangan juft kuzatuvda (asl nom) qoladi va keyingi safar so'ralmaydi. Kirimning o'zi o'zgarmaydi.
 */
export function BirCImport({ kompaniyaId, kirimlar, kuzatuvlar, nds, onYozildi }: { kompaniyaId: number; kirimlar: Kirim[]; kuzatuvlar: readonly Kuzatuv[]; nds: NdsTanlov | null; onYozildi: () => void }) {
  const [m, setM] = useState<Manba | null>(null); const [sanasiz, setSanasiz] = useState(false);
  const [tanlov, setTanlov] = useState<Record<string, string>>({}); const [soni, setSoni] = useState(30);
  const [tur, setTur] = useState<'taklif' | 'yoq'>('taklif'); const [q, setQ] = useState(''); const [ochiq, setOchiq] = useState<string | null>(null); const [izla, setIzla] = useState('');
  const [band, setBand] = useState<string | null>(null); const [xato, setXato] = useState<string | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  const bor = useQuery({ queryKey: ['taminot-nazorat', 'manbalar', kompaniyaId], staleTime: 60_000, queryFn: () => natijaOl(narxManbalari(kompaniyaId)) });
  const guruh = useMemo(() => manbaGuruh(m?.satrlar ?? []), [m]);
  const xom = useMemo(() => (m ? kirimJuftla(kirimlar, guruh, eslangan(kuzatuvlar)) : []), [m, guruh, kirimlar, kuzatuvlar]);
  const juftlar = useMemo(() => xom.map((j): Juft => ({ ...j, tanlangan: j.tanlangan ?? (tanlov[j.kalit] || null) })), [xom, tanlov]);
  const qqs = m?.nds ?? nds;
  const taqsim = useMemo(() => narxTaqsimla(juftlar, guruh, sanasiz), [juftlar, guruh, sanasiz]);
  // Davr o'rtachasi (sanaga qaramaslik) va avval saqlangan manba faktura kuzatuvi bo'lib qayta yozilmaydi.
  const hujjat = useMemo(() => (m?.fayl && !sanasiz ? hujjatQatorlari(juftlar, guruh, taqsim, qqs ?? 'nomalum') : { qatorlar: [], sanasiz: 0 }), [m, sanasiz, juftlar, guruh, taqsim, qqs]);
  const holat = (h: Juft['holat']) => xom.filter((j) => j.holat === h).length;
  const takliflar = xom.filter((j) => j.holat === 'taklif'), ishonchli = takliflar.filter((j) => j.nomzodlar[0].ball >= ISHONCHLI);
  const s = q.trim().toLowerCase(), royxat = xom.filter((j) => j.holat === tur && (!s || j.nomi.toLowerCase().includes(s)));

  const ochish = (x: Manba) => {
    setM(x); setTanlov({}); setSoni(30); setTur('taklif'); setQ(''); setOchiq(null);
    // Sanalari asosan yo'q hisobot — davr o'rtachasi; sanali faylda 3 oylik oyna ishlaydi. Odam o'zgartira oladi.
    setSanasiz(davrOrtachasi(x.satrlar));
  };
  const oqi = async (x: File) => {
    setXato(null); setBand(t('Fayl o‘qilmoqda'));
    try {
      const X = await import('xlsx'), wb = X.read(await x.arrayBuffer(), { type: 'array' });
      const o = excelNarxOqi(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null, blankrows: true }) as unknown[][]);
      if (o.sarlavha === 'topilmadi') setXato(t('Faylda «Material», «Birlik» va «Narx» (yoki «Summa» va «Miqdor») ustunlari topilmadi.')); else ochish({ id: null, nom: x.name, nds: null, satrlar: o.qatorlar, xatolar: o.xatolar, fayl: x });
    } catch { setXato(t('Faylni o‘qib bo‘lmadi. .xlsx fayl tanlang.')); }
    setBand(null); if (inp.current) inp.current.value = '';
  };
  const manbaOch = async (id: number) => {
    const x = bor.data?.find((y) => y.id === id); if (!x) return;
    setXato(null); setBand(t('Manba o‘qilmoqda'));
    const r = await manbaQatorlari(kompaniyaId, id);
    setBand(null); if (!r.ok) setXato(t(r.xato)); else ochish({ id, nom: x.nom, nds: x.nds, satrlar: r.d, xatolar: [], fayl: null });
  };
  const yoz = async () => {
    if (!m || !qqs) return;
    setXato(null); setBand(t('Fayl saqlanmoqda'));
    const izohlar: string[] = []; let id = m.id;
    if (m.fayl) {
      const a = await aslFaylSaqla(m.fayl, { kompaniyaId, turi: 'asl_narx' }); if (!a.ok) izohlar.push(t('Asl fayl arxivga saqlanmadi.'));
      const f = await fakturaSaqla(kompaniyaId, m.nom, m.satrlar, qqs); if (f.ok) id = f.d.id; else izohlar.push(t('Fayl narx manbasi sifatida saqlanmadi: {x}', { x: t(f.xato) }));
    }
    // Manba saqlanmasa (ruxsat yo'q) kirim narxi baribir yoziladi; hujjat qatorlari manbasiz yozilmaydi.
    const kirimNarx = taqsim.yozuvlar.flatMap((x) => { const n = narxQiymati(x.narx, qqs); return n ? [{ ...n, harakat_id: x.harakat_id, moslik: x.moslik, asl_nom: x.asl_nom }] : []; });
    const r = await narxPaketYoz(kompaniyaId, { kelib: 'import', ...(id ? { manba_id: id } : {}) }, [...kirimNarx, ...(id ? hujjat.qatorlar : [])], (n) => setBand(`${t('Yozilmoqda')} ${n}`));
    setBand(null);
    if (!r.ok) { setXato([t(r.xato), r.qisman ? t('{n} ta kirimga yozildi.', { n: r.qisman }) : '', ...izohlar].filter(Boolean).join(' ')); if (r.qisman) onYozildi(); return; }
    toast(t('{n} ta kirimga narx yozildi', { n: r.d.yozildi }) + (r.d.hujjat ? `, ${t('{n} ta faktura narxi saqlandi', { n: r.d.hujjat })}` : ''), 'ok');
    if (izohlar.length) setXato(izohlar.join(' '));
    if (m.fayl) { setM(null); void bor.refetch(); } setTanlov({}); onYozildi();
  };
  const izlangan = (j: Juft) => { const z = izla.trim().toLowerCase(); return z.length < 2 ? [] : [...guruh].filter(([k, x]) => birlik(k) === birlik(j.kalit) && x[0].nomi.toLowerCase().includes(z)).slice(0, 12); };

  return <div className="flex flex-col gap-3">
    <input ref={inp} type="file" accept=".xlsx,.xls" className="sr-only" tabIndex={-1} aria-label={t('1C hisoboti yoki Excel fayl')} onChange={(e) => { const x = e.target.files?.[0]; if (x) void oqi(x); }} />
    <div className="flex flex-wrap gap-2">
      <button type="button" className="fz-btn min-h-[44px]" disabled={!!band} onClick={() => inp.current?.click()}><FileSpreadsheet size={16} aria-hidden="true" />{t('1C yoki Excel’dan olish')}</button>
      {!!bor.data?.length && <select className="h-[44px] min-w-0 max-w-full rounded-md border border-[var(--border-strong)] bg-bg px-2 text-[14px]" aria-label={t('Saqlangan narx manbasi')} disabled={!!band} value={m?.id ?? ''} onChange={(e) => { if (e.target.value) void manbaOch(Number(e.target.value)); else setM(null); }}>
        <option value="">{t('Saqlangan narx manbasi')}</option>{bor.data.map((x) => <option key={x.id} value={x.id}>{x.nom} ({x.soni})</option>)}</select>}
    </div>
    {band && !m && <p role="status" className="m-0 text-[13px]">{band}</p>}
    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
    {m && <section className="flex flex-col gap-3 rounded-lg border border-accent p-3 text-[13px]" aria-label={t('Manbani tekshirish')}>
      <div><h3 className="m-0 break-words text-[15px] font-semibold">{m.nom}</h3>
        <p className="m-0 mt-1">{t('Manbada {n} ta narx.', { n: m.satrlar.length })} {t('Narxsiz kirim nomlari: aniq mos {a}, avval tasdiqlangan {e}, taklif bor {b}, topilmadi {y}.', { a: holat('aniq'), e: holat('eslab'), b: holat('taklif'), y: holat('yoq') })}
          {m.nds && ` ${m.nds === 'siz' ? t('Manbadagi narxlar QQS siz.') : m.nds === 'bilan' ? t('Manbadagi narxlar QQS bilan.') : t('Manbada QQS holati yozilmagan.')}`}</p>
        {m.xatolar.length > 0 && <p className="m-0 mt-1 text-warn">{t('O‘qilmagan qatorlar')}: {m.xatolar.slice(0, 8).map((x) => `${x.qator} (${t(XATO[x.kod])})`).join(', ')}{m.xatolar.length > 8 ? ` +${m.xatolar.length - 8}` : ''}</p>}</div>
      <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5 flex-shrink-0" checked={sanasiz} onChange={(e) => setSanasiz(e.target.checked)} /><span>{t('Sanaga qaramaslik: bu eski davrning o‘rtacha narxi. Yozilgan narx taxminiy deb belgilanadi.')}</span></label>
      {holat('taklif') + holat('yoq') > 0 && <div><h4 className="m-0 text-[14px] font-semibold">{t('Shu bitta materialmi? Tasdiqlang')}</h4>
        <p className="m-0 mt-1 text-text-dim">{t('Tasdiqlanmagani yozilmaydi. Tasdiqlaganingiz eslab qolinadi va keyingi safar so‘ralmaydi.')}</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Ro‘yxat turi')}>{(['taklif', 'yoq'] as const).map((k) => <button key={k} type="button" aria-pressed={tur === k} className={`fz-btn min-h-[44px] ${tur === k ? 'fz-btn--primary' : ''}`} onClick={() => { setTur(k); setSoni(30); setOchiq(null); }}>{k === 'taklif' ? t('Taklif bor') : t('Topilmadi')} {holat(k)}</button>)}
          {ishonchli.length > 0 && <button type="button" className="fz-btn min-h-[44px]" onClick={() => setTanlov((x) => ({ ...Object.fromEntries(ishonchli.map((j) => [j.kalit, j.nomzodlar[0].kalit])), ...x }))}>{t('O‘xshashlarini tasdiqlash')} ({ishonchli.length})</button>}
          {Object.values(tanlov).some(Boolean) && <button type="button" className="fz-btn min-h-[44px]" onClick={() => setTanlov({})}>{t('Hammasini bekor qilish')}</button>}</div>
        <input className="mt-2 h-[44px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] sm:max-w-md" type="search" placeholder={t('Kirim nomi')} aria-label={t('Kirim nomi')} value={q} onChange={(e) => { setQ(e.target.value); setSoni(30); }} />
        <ul className="m-0 mt-2 max-h-[420px] list-none overflow-auto p-0">{royxat.slice(0, soni).map((j) => { const qolda = tanlov[j.kalit] && !j.nomzodlar.some((n) => n.kalit === tanlov[j.kalit]) ? tanlov[j.kalit] : null; return <li key={j.kalit} className="grid grid-cols-1 gap-1 border-b border-border py-2 sm:grid-cols-2 sm:items-start sm:gap-3">
          <span className="min-w-0 break-words">{j.nomi}, {j.birligi}<span className="block text-text-dim">{t('{n} ta kirim', { n: j.kirimlar.length })}{tanlov[j.kalit] ? ` · ${narxlar(guruh.get(tanlov[j.kalit]))}` : ''}</span></span>
          <span className="flex min-w-0 flex-col gap-1">{(j.nomzodlar.length > 0 || qolda) && <select className="h-[44px] w-full min-w-0 rounded-md border border-[var(--border-strong)] bg-bg px-2" aria-label={`${j.nomi}: ${t('1C dagi nomi')}`} value={tanlov[j.kalit] ?? ''} onChange={(e) => setTanlov((x) => ({ ...x, [j.kalit]: e.target.value }))}>
            <option value="">{t('Bunday emas')}</option>{j.nomzodlar.map((n) => <option key={n.kalit} value={n.kalit}>{n.nomi} ({foiz(n.ball * 100)}) · {narxlar(guruh.get(n.kalit))}</option>)}{qolda && <option value={qolda}>{guruh.get(qolda)?.[0].nomi}</option>}</select>}
            {ochiq === j.kalit ? <><input autoFocus className="h-[44px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3" type="search" placeholder={t('1C dagi nomidan yozing')} aria-label={t('1C dagi nomidan yozing')} value={izla} onChange={(e) => setIzla(e.target.value)} />
              {izla.trim().length > 1 && !izlangan(j).length && <span className="text-text-dim">{t('Shu birlikda bunday nom yo‘q.')}</span>}
              {izlangan(j).map(([k, x]) => <button key={k} type="button" className="min-h-[44px] break-words border-b border-border text-left" onClick={() => { setTanlov((y) => ({ ...y, [j.kalit]: k })); setOchiq(null); }}>{x[0].nomi} · {narxlar(x)}</button>)}</>
              : <button type="button" className="min-h-[44px] self-start text-accent underline" onClick={() => { setOchiq(j.kalit); setIzla(''); }}>{t('1C dan qidirish')}</button>}</span></li>; })}</ul>
        {royxat.length > soni && <button type="button" className="fz-btn mt-2 min-h-[44px]" onClick={() => setSoni(soni + 50)}>{t('Yana ko‘rsatish')} ({royxat.length - soni})</button>}</div>}
      <p className="m-0" data-testid="import-natija">{t('{n} ta kirim narx oladi, shundan {o} tasi taxminiy.', { n: taqsim.yozuvlar.length, o: taqsim.yozuvlar.filter((x) => x.moslik === 'oyna').length })}
        {hujjat.qatorlar.length > 0 && ` ${t('Yana {n} ta faktura narxi alohida saqlanadi.', { n: hujjat.qatorlar.length })}`}
        {hujjat.sanasiz > 0 && ` ${t('Sanasi yo‘q {n} ta faktura narxi faqat manbada qoladi.', { n: hujjat.sanasiz })}`}
        {taqsim.ziddiyat > 0 && ` ${t('{n} ta kirimga ikki xil narx chiqdi, yozilmaydi.', { n: taqsim.ziddiyat })}`}
        {taqsim.sanaUzoq + taqsim.taminotchiBoshqa > 0 && ` ${t('{n} ta kirimga 3 oy ichida shu ta’minotchi fakturasi topilmadi.', { n: taqsim.sanaUzoq + taqsim.taminotchiBoshqa })}`}</p>
      <div className="flex flex-wrap gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!!band || !qqs || !(taqsim.yozuvlar.length + hujjat.qatorlar.length)} onClick={() => void yoz()}>
        {band && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{band ?? (qqs ? t('Narxlarni yozish') : t('Avval QQS holatini tanlang'))}</button>
        <button type="button" className="fz-btn min-h-[44px]" disabled={!!band} onClick={() => setM(null)}>{t('Bekor')}</button></div>
    </section>}
  </div>;
}
