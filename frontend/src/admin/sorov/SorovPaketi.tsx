/**
 * SorovPaketi.tsx - «So'rov paketi» (WP-18): nazorat/audit organi so'ragan hujjatlar BITTA ekranda:
 * har band uchun tizimda nima bor, nima yo'q («faylsiz» hisobot), kim qarz, muddat; tomon bo'yicha eksport;
 * ichki izoh tashqi eksportga chiqmaydi; bitta amaldagi versiya; 20 faylni birdan joylash (taklif + tasdiq).
 * Yangi menyu sahifasi YO'Q: mavjud «Hujjat nazorati» sahifasiga bo'lim sifatida qo'shiladi.
 * Server (t2_sorov_*) tayyor bo'lmaguncha ekran brauzer qoralamasi bilan ishlaydi va buni ogohlantirish bilan ko'rsatadi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, FileUp, Info, Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { faylSha256 } from '../../api/t2-hujjat-canonical';
import { TOMONLAR, TOMON_NOMI, type SorovBand, type SorovPaket, type Tomon } from '../../lib/sorov/tur';
import { amaldagiFayllar, amaldagiVersiya, arxivFayllar, bandHolati, bandlar, bandlarniYoz, faylsizHisobot, jamiHisob, masulBoyicha, yangiBand, yangiPaket, yangiVersiyaChiqar } from '../../lib/sorov/yadro';
import { eksportMatn, eksportTayyor, eksportTuz, eksportXlsx, type EksportKimga } from '../../lib/sorov/eksport';
import { joylashniTasdiqla, taklifQil, type KelganFayl, type Taklif } from '../../lib/sorov/qabul';
import { saqla, yukla, type SaqlashHolati } from '../../lib/sorov/saqlash';

const yangiId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const inp = 'rounded-lg border border-border bg-surface-2 px-2 py-1 text-[13px] text-text';

export default function SorovPaketi({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number | null }) {
  const bugun = bugunToshkent();
  const [paketlar, setPaketlar] = useState<SorovPaket[]>([]);
  const [tanlangan, setTanlangan] = useState<string | null>(null);
  const [holat, setHolat] = useState<SaqlashHolati>('brauzer');
  const [yuklanmoqda, setYuklanmoqda] = useState(true);
  const [yaratish, setYaratish] = useState(false);
  const [kimga, setKimga] = useState<string>('soragan');
  const [versiyaSabab, setVersiyaSabab] = useState('');

  useEffect(() => {
    let tirik = true;
    setYuklanmoqda(true);
    void yukla(kompaniyaId).then((r) => { if (!tirik) return; setPaketlar(r.paketlar); setHolat(r.holat); setTanlangan((p) => p ?? r.paketlar[0]?.id ?? null); setYuklanmoqda(false); });
    return () => { tirik = false; };
  }, [kompaniyaId]);

  const paket = useMemo(() => paketlar.find((p) => p.id === tanlangan) ?? null, [paketlar, tanlangan]);
  const yoz = useCallback(async (yangi: SorovPaket) => {
    setPaketlar((eski) => [...eski.filter((p) => p.id !== yangi.id), yangi].sort((a, b) => b.sana.localeCompare(a.sana)));
    setHolat(await saqla(kompaniyaId, yangi));
  }, [kompaniyaId]);
  const bandniYoz = (bandId: string, o: Partial<SorovBand>) => {
    if (!paket) return;
    void yoz(bandlarniYoz(paket, bandlar(paket).map((b) => (b.id === bandId ? { ...b, ...o } : b)), bugun));
  };

  const jami = paket ? jamiHisob(paket, bugun) : null;
  const eksportKimga: EksportKimga = kimga === 'soragan' ? { tur: 'soragan' } : { tur: 'masul', tomon: kimga as Tomon };
  const tayyor = paket ? eksportTayyor(paket, bugun) : { ok: false as const, sabab: '' };
  const eksport = paket ? eksportTuz(paket, eksportKimga) : null;

  async function yuklabOl() {
    if (!paket || !eksport) return;
    const { bytes, faylNomi } = eksportXlsx(eksport);
    const r = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: 'SOROV_PAKET', obyekt: obyektId, sabab: `Запрос · ${paket.nom}`.slice(0, 120),
      disk: diskJoy({ tur: 'hujjat_aylanish', kompaniyaId, obyektId, oy: bugun, qism: `${paket.id}-${kimga}`, qismNom: eksport.kimga, faylNomi }) }, () => downloadBlob(bytes, faylNomi));
    toast(r.ok ? (r.xabar || t('Tayyor')) : r.xabar, r.ok ? 'ok' : 'danger');
  }

  if (yuklanmoqda) return <section className="fz-card p-3 text-[13px] text-text-dim" aria-busy="true">{t('So‘rovlar yuklanmoqda…')}</section>;

  return (
    <section className="fz-card flex flex-col gap-3 p-3 text-text" aria-label={t('So‘rov paketi')}>
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-[15px] font-semibold">{t('So‘rov paketi')}</h2>
        <span className="text-[12px] text-text-dim">{t('Nazorat organi so‘ragan hujjatlar: nima bor, nima yo‘q, kim beradi')}</span>
        <span className="flex-1" />
        <select aria-label={t('So‘rovni tanlash')} className={inp} value={tanlangan ?? ''} onChange={(e) => setTanlangan(e.target.value || null)}>
          {paketlar.length === 0 && <option value="">{t('— so‘rov yo‘q —')}</option>}
          {paketlar.map((p) => <option key={p.id} value={p.id}>{p.nom} · {p.soragan}</option>)}
        </select>
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => setYaratish((x) => !x)}><Plus size={14} />{t('Yangi so‘rov')}</button>
      </header>

      {holat === 'brauzer' && <p role="status" className="fz-note fz-note--warn m-0"><AlertTriangle aria-hidden="true" />{t('Server hali tayyor emas: so‘rovlar faqat shu brauzerda saqlanadi. Boshqa qurilmada ko‘rinmaydi.')}</p>}
      {holat === 'ziddiyat' && <p role="alert" className="fz-note fz-note--danger m-0">{t('Boshqa qurilmada o‘zgargan: sahifani yangilang.')}</p>}

      {yaratish && <YangiSorov onSaqla={(p) => { void yoz(p); setTanlangan(p.id); setYaratish(false); }} onBekor={() => setYaratish(false)} bugun={bugun} obyektId={obyektId} />}

      {!paket && !yaratish && <p className="m-0 text-[13px] text-text-dim"><Info size={14} className="mr-1 inline" aria-hidden="true" />{t('Hali so‘rov yo‘q. «Yangi so‘rov» bilan so‘ralgan hujjatlar ro‘yxatini kiriting.')}</p>}

      {paket && jami && <>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" aria-live="polite">
          <strong>{paket.nom}</strong><span className="text-text-dim">{t('So‘ragan')}: {paket.soragan}</span>
          <span className="text-text-dim">{t('Muddat')}: {paket.muddat ?? '—'}</span>
          <span className="text-text-dim">{t('Amaldagi versiya')}: v{amaldagiVersiya(paket).raqam}</span>
          <span className="tabular-nums">{t('{n} band: {a} bor, {b} yo‘q', { n: jami.jami, a: jami.bor, b: jami.yoq })}</span>
          {jami.masulsiz > 0 && <span className="text-warn">{t('{n} bandda mas’ul yo‘q', { n: jami.masulsiz })}</span>}
          {jami.kechikkan > 0 && <span className="text-danger">{t('{n} kechikkan', { n: jami.kechikkan })}</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <thead><tr className="text-left text-[12px] text-text-dim">
              <th className="p-1">№</th><th className="p-1">{t('Hujjat')}</th><th className="p-1">{t('Holat')}</th><th className="p-1">{t('Kim beradi')}</th><th className="p-1">{t('Muddat')}</th><th className="p-1">{t('Fayllar')}</th>
            </tr></thead>
            <tbody>
              {bandlar(paket).map((b) => <BandQatori key={b.id} b={b} bugun={bugun} onO={(o) => bandniYoz(b.id, o)} />)}
            </tbody>
          </table>
        </div>

        <FaylsizBlok paket={paket} bugun={bugun} />

        <OmmaviyJoylash kompaniyaId={kompaniyaId} obyektId={obyektId} bandlar={bandlar(paket)} bugun={bugun} onTayyor={(bs) => void yoz(bandlarniYoz(paket, bs, bugun))} />

        <div className="flex flex-col gap-2 border-t border-border pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-[13px] font-semibold">{t('Eksport (tashqi)')}</h3>
            <select aria-label={t('Kimga eksport')} className={inp} value={kimga} onChange={(e) => setKimga(e.target.value)}>
              <option value="soragan">{t('So‘ragan tomonga')}: {paket.soragan}</option>
              {TOMONLAR.map((x) => <option key={x} value={x}>{t('Mas’ul tomon ro‘yxati')}: {t(TOMON_NOMI[x])}</option>)}
            </select>
            <button type="button" className="fz-btn fz-btn--sm" disabled={!tayyor.ok || !eksport?.qatorlar.length} onClick={() => void yuklabOl()}>{t('Excel yuklab olish')}</button>
            <button type="button" className="fz-btn fz-btn--sm" disabled={!eksport?.qatorlar.length} onClick={() => { void navigator.clipboard?.writeText(eksport ? eksportMatn(eksport) : '').then(() => toast(t('Nusxa olindi'), 'ok')); }}>{t('Matnni nusxalash')}</button>
          </div>
          {!tayyor.ok && tayyor.sabab && <p className="fz-note fz-note--warn m-0">{t('Eksport to‘xtatilgan')}: {t(tayyor.sabab)}</p>}
          <p className="m-0 text-[12px] text-text-dim">{t('Ichki izohlar eksportga hech qachon chiqmaydi.')}</p>
          {eksport && eksport.qatorlar.length === 0 && <p className="m-0 text-[13px] text-text-dim">{t('Bu tomon uchun band yo‘q.')}</p>}
        </div>

        <div className="flex flex-col gap-1 border-t border-border pt-2">
          <h3 className="m-0 text-[13px] font-semibold">{t('Versiyalar')}</h3>
          <ul className="m-0 list-none p-0 text-[12.5px]">
            {[...paket.versiyalar].sort((a, b) => b.raqam - a.raqam).map((v) => (
              <li key={v.raqam} className="flex gap-2"><span className="tabular-nums">v{v.raqam}</span><span>{v.sana}</span><span className="text-text-dim">{v.amaldagi ? t('amaldagi') : t('arxiv')}{v.sabab ? ` · ${v.sabab}` : ''}</span></li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label={t('Yangi versiya sababi')} className={`${inp} min-w-[220px] flex-1`} value={versiyaSabab} onChange={(e) => setVersiyaSabab(e.target.value)} placeholder={t('Sabab (masalan: nazorat organi band qo‘shdi)')} />
            <button type="button" className="fz-btn fz-btn--sm" disabled={!versiyaSabab.trim()} onClick={() => { void yoz(yangiVersiyaChiqar(paket, bugun, versiyaSabab)); setVersiyaSabab(''); }}>{t('Yangi versiya chiqarish')}</button>
          </div>
          <p className="m-0 text-[12px] text-text-dim">{t('Eski versiya arxivda qoladi, hech narsa o‘chmaydi.')}</p>
        </div>
      </>}
    </section>
  );
}

function BandQatori({ b, bugun, onO }: { b: SorovBand; bugun: string; onO: (o: Partial<SorovBand>) => void }) {
  const bor = bandHolati(b) === 'bor';
  const kechikkan = !bor && !!b.muddat && b.muddat < bugun;
  const joriy = amaldagiFayllar(b);
  const arxiv = arxivFayllar(b).length;
  return (
    <tr className="border-t border-border align-top">
      <td className="p-1 tabular-nums">{b.tartib}</td>
      <td className="p-1">
        <div>{b.nom}</div>
        <label className="mt-1 block text-[12px] text-text-dim">{t('Ichki izoh (tashqi eksportga chiqmaydi)')}
          <textarea className={`${inp} mt-0.5 block w-full`} rows={1} value={b.ichkiIzoh} onChange={(e) => onO({ ichkiIzoh: e.target.value })} />
        </label>
        <label className="mt-1 block text-[12px] text-text-dim">{t('Tashqi izoh (eksportga chiqadi)')}
          <input className={`${inp} mt-0.5 block w-full`} value={b.tashqiIzoh} onChange={(e) => onO({ tashqiIzoh: e.target.value })} />
        </label>
      </td>
      <td className="p-1 whitespace-nowrap">
        {bor ? <span className="inline-flex items-center gap-1"><CheckCircle2 size={14} aria-hidden="true" />{t('Bor')}</span>
          : <span className={`inline-flex items-center gap-1 ${kechikkan ? 'text-danger' : ''}`}><CircleDashed size={14} aria-hidden="true" />{t('Fayl yo‘q')}{kechikkan ? ` · ${t('kechikkan')}` : ''}</span>}
      </td>
      <td className="p-1">
        <select aria-label={t('Kim beradi')} className={`${inp} ${b.masul ? '' : 'border-warn'}`} value={b.masul ?? ''} onChange={(e) => onO({ masul: (e.target.value || null) as Tomon | null })}>
          <option value="">{t('— belgilanmagan —')}</option>
          {TOMONLAR.map((x) => <option key={x} value={x}>{t(TOMON_NOMI[x])}</option>)}
        </select>
        {!b.masul && <div className="text-[12px] text-warn">{t('Mas’ul tomon majburiy')}</div>}
      </td>
      <td className="p-1"><input aria-label={t('Muddat')} type="date" className={inp} value={b.muddat ?? ''} onChange={(e) => onO({ muddat: e.target.value || null })} /></td>
      <td className="p-1">
        {joriy.length === 0 && b.bogliq.length === 0 && <span className="text-text-dim">—</span>}
        {joriy.map((f) => <div key={f.id}>{f.nom}{f.versiya > 1 ? ` (v${f.versiya})` : ''}</div>)}
        {b.bogliq.map((x) => <div key={x.kalit} className="text-text-dim">{x.nom}</div>)}
        {arxiv > 0 && <div className="text-[12px] text-text-dim">{t('Arxivda: {n}', { n: arxiv })}</div>}
      </td>
    </tr>
  );
}

function FaylsizBlok({ paket, bugun }: { paket: SorovPaket; bugun: string }) {
  const h = faylsizHisobot(paket, bugun);
  const g = masulBoyicha(paket);
  return (
    <details className="rounded-lg border border-border p-2" open={h.length > 0}>
      <summary className="cursor-pointer text-[13px] font-semibold">{t('Fayl yo‘q hisoboti')}: {h.length}</summary>
      {h.length === 0 ? <p className="m-1 text-[13px] text-text-dim">{t('Hamma bandda hujjat bor.')}</p> : (
        <div className="mt-1 flex flex-col gap-1 text-[13px]">
          {g.map((x) => (
            <div key={x.masul ?? 'yoq'}>
              <strong>{x.masul ? t(TOMON_NOMI[x.masul]) : t('Mas’ul belgilanmagan')}</strong> ({x.bandlar.length})
              <ul className="m-0 pl-5">{x.bandlar.map((b) => <li key={b.id}>{b.tartib}. {b.nom}{b.muddat ? ` — ${b.muddat}` : ''}{b.muddat && b.muddat < bugun ? ` (${t('kechikkan')})` : ''}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}

function YangiSorov({ onSaqla, onBekor, bugun, obyektId }: { onSaqla: (p: SorovPaket) => void; onBekor: () => void; bugun: string; obyektId: number | null }) {
  const [nom, setNom] = useState('');
  const [soragan, setSoragan] = useState('');
  const [muddat, setMuddat] = useState('');
  const [matn, setMatn] = useState('');
  const qatorlar = matn.split(/\r?\n/).map((s) => s.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  const ok = nom.trim() && soragan.trim() && qatorlar.length > 0;
  return (
    <form className="flex flex-col gap-2 rounded-lg border border-border p-2" onSubmit={(e) => { e.preventDefault(); if (!ok) return; onSaqla(yangiPaket({ id: yangiId('s'), nom: nom.trim(), soragan: soragan.trim(), sana: bugun, muddat: muddat || null, obyektId, bandlar: qatorlar.map((q, i) => yangiBand({ id: yangiId('b'), tartib: i + 1, nom: q, tur: q, muddat: muddat || null })) })); }}>
      <div className="flex flex-wrap gap-2">
        <label className="text-[12px] text-text-dim">{t('So‘rov nomi')}<input className={`${inp} block`} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Kim so‘radi')}<input className={`${inp} block`} value={soragan} onChange={(e) => setSoragan(e.target.value)} /></label>
        <label className="text-[12px] text-text-dim">{t('Muddat')}<input type="date" className={`${inp} block`} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>
      </div>
      <label className="text-[12px] text-text-dim">{t('So‘ralgan hujjatlar (har qatorda bittadan)')}
        <textarea className={`${inp} block w-full`} rows={5} value={matn} onChange={(e) => setMatn(e.target.value)} />
      </label>
      <div className="flex gap-2"><button type="submit" className="fz-btn fz-btn--sm" disabled={!ok}>{t('{n} bandni saqlash', { n: qatorlar.length })}</button><button type="button" className="fz-btn fz-btn--sm" onClick={onBekor}>{t('Bekor')}</button></div>
    </form>
  );
}

type Qator = { f: File; xesh: string };

function OmmaviyJoylash({ kompaniyaId, obyektId, bandlar: bs, bugun, onTayyor }: { kompaniyaId: number; obyektId: number | null; bandlar: SorovBand[]; bugun: string; onTayyor: (b: SorovBand[]) => void }) {
  const [qatorlar, setQatorlar] = useState<Qator[]>([]);
  const [taklif, setTaklif] = useState<Taklif[]>([]);
  const [tanlov, setTanlov] = useState<Map<number, string | null>>(new Map());
  const [band, setBand] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function tanla(files: FileList | null) {
    if (!files?.length) return;
    setBand(true);
    try {
      const q: Qator[] = [];
      for (const f of Array.from(files)) q.push({ f, xesh: await faylSha256(f) });
      const k: KelganFayl[] = q.map((x) => ({ nom: x.f.name, xesh: x.xesh, hajm: x.f.size }));
      const t2 = taklifQil(k, bs);
      setQatorlar(q); setTaklif(t2); setTanlov(new Map(t2.map((x) => [x.indeks, x.bandId] as const)));
    } finally { setBand(false); if (ref.current) ref.current.value = ''; }
  }

  async function tasdiqla() {
    setBand(true);
    try {
      const k: KelganFayl[] = [];
      let yuklanmadi = 0;
      for (let i = 0; i < qatorlar.length; i++) {
        const q = qatorlar[i];
        let hujjatId: number | null = null;
        if (tanlov.get(i)) {
          const r = await aslFaylSaqla(q.f, { kompaniyaId, obyektId, turi: 'asl_boshqa' });
          if (r.ok) hujjatId = r.documentId; else yuklanmadi += 1;
        }
        k.push({ nom: q.f.name, xesh: q.xesh, hajm: q.f.size, hujjatId });
      }
      const n = joylashniTasdiqla(bs, k, tanlov, bugun, () => yangiId('f'));
      onTayyor(n.bandlar);
      toast(t('{a} fayl joylandi ({b} yangi versiya), {c} o‘tkazildi', { a: n.joylandi, b: n.yangiVersiya, c: n.otkazildi + n.takror }) + (yuklanmadi ? ` · ${t('{n} fayl reestrga yuklanmadi', { n: yuklanmadi })}` : ''), yuklanmadi ? 'warn' : 'ok');
      setQatorlar([]); setTaklif([]); setTanlov(new Map());
    } finally { setBand(false); }
  }

  const SABAB: Record<Taklif['sabab'], string> = { raqam: 'raqam bo‘yicha', nom: 'nom bo‘yicha', noaniq: 'bir nechta band mos', yoq: 'taklif yo‘q', takror: 'takror fayl' };
  const joylanadigan = [...tanlov.values()].filter(Boolean).length;
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 text-[13px] font-semibold">{t('Ko‘p faylni birdan joylash')}</h3>
        <label className="fz-btn fz-btn--sm cursor-pointer"><FileUp size={14} aria-hidden="true" />{t('Fayllarni tanlash')}
          <input ref={ref} type="file" multiple className="sr-only" onChange={(e) => void tanla(e.target.files)} />
        </label>
        {band && <span className="text-[12px] text-text-dim" aria-live="polite">{t('Ishlanmoqda…')}</span>}
      </div>
      {taklif.length > 0 && <>
        <p className="m-0 text-[12px] text-text-dim">{t('Taklif fayl nomi bo‘yicha. Tasdiqlamaguncha hech narsa joylanmaydi.')}</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse text-[13px]"><tbody>
          {taklif.map((x) => (
            <tr key={x.indeks} className="border-t border-border">
              <td className="p-1">{x.fayl.nom}</td>
              <td className="p-1 text-[12px] text-text-dim">{t(SABAB[x.sabab])}</td>
              <td className="p-1">
                <select aria-label={`${x.fayl.nom}: ${t('band')}`} className={inp} value={tanlov.get(x.indeks) ?? ''} onChange={(e) => setTanlov((m) => new Map(m).set(x.indeks, e.target.value || null))}>
                  <option value="">{t('— o‘tkazib yuborish —')}</option>
                  {bs.map((b) => <option key={b.id} value={b.id}>{b.tartib}. {b.nom}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody></table></div>
        <div className="flex gap-2">
          <button type="button" className="fz-btn fz-btn--sm" disabled={band || joylanadigan === 0} onClick={() => void tasdiqla()}>{t('{n} faylni joylash', { n: joylanadigan })}</button>
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => { setQatorlar([]); setTaklif([]); setTanlov(new Map()); }}>{t('Bekor')}</button>
        </div>
      </>}
    </div>
  );
}

