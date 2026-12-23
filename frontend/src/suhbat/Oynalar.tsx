/** Suhbat ichidagi yordamchi oynalar: faylni ko'rib yuborish, QURAI hujjatini tanlash, uzatish, a'zolar, rasmni ochish, xabarlar bo'yicha qidiruv natijasi. */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Search, X } from 'lucide-react';
import { t } from '../i18n/til';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { faylManzil, suhbatApi, type Karta } from './api';
import { royxatFiltr, suhbatNomi, type KartaHavola, type Profil, type SuhbatHolat, type SuhbatInfo, type Xabar } from './holat';
import { hajmMatn, kartaHolati, kartaSarlavha, royxatVaqti, toliqVaqt, xabarQisqa, xatoMatn } from './yordamchi';
import { Avatar, Oyna } from './Umumiy';
import { KartaBelgi } from './HujjatKarta';

const MAYDON = 'w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm text-text outline-none focus:border-accent';

export function FaylOynasi({ fayllar, onYop, onYubor }: { fayllar: File[]; onYop(): void; onYubor(f: File[], izoh: string): void }) {
  const [royxat, setRoyxat] = useState(fayllar);
  const [izoh, setIzoh] = useState('');
  const url = useMemo(() => royxat.map(f => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null)), [royxat]);
  useEffect(() => () => { for (const u of url) if (u) URL.revokeObjectURL(u); }, [url]);
  return (
    <Oyna nom={royxat.length > 1 ? t('{n} ta fayl yuborish', { n: royxat.length }) : t('Fayl yuborish')} onYop={onYop}>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4">
        {royxat.map((f, i) => (
          <li key={i} className="flex items-center gap-3">
            {url[i] ? <img src={url[i]!} alt="" className={royxat.length === 1 ? 'max-h-64 min-w-0 flex-1 rounded-xl bg-[var(--surface-3)] object-contain' : 'h-14 w-14 rounded-lg object-cover'} /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]"><FileText size={22} /></span>}
            {(royxat.length > 1 || !url[i]) && <span className="min-w-0 flex-1"><span className="block truncate text-sm">{f.name}</span><span className="text-xs text-text-dim">{hajmMatn(f.size)}</span></span>}
            {royxat.length > 1 && <button type="button" aria-label={t('Olib tashlash')} className="rounded-full p-2 text-text-dim hover:bg-surface-2" onClick={() => setRoyxat(r => r.filter((_, j) => j !== i))}><X size={16} /></button>}
          </li>
        ))}
      </ul>
      <form className="flex gap-2 p-4" onSubmit={e => { e.preventDefault(); onYubor(royxat, izoh.trim()); }}>
        <input autoFocus className={MAYDON} maxLength={1000} placeholder={t('Izoh qo‘shing')} value={izoh} onChange={e => setIzoh(e.target.value)} />
        <button type="submit" className="shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-[var(--on-accent)]">{t('Yuborish')}</button>
      </form>
    </Oyna>
  );
}

const TURLAR = [['t2_akt', 'F-2'], ['t2_aosr', 'АОСР'], ['t2_erp_taminot', 'Zayavka']] as const;
export function HujjatOynasi({ kompaniyaId, onYop, onTanla }: { kompaniyaId: number | null; onYop(): void; onTanla(k: KartaHavola): void }) {
  const { joriyId } = useKompaniya();
  const kompaniya = kompaniyaId ?? joriyId ?? null;
  const [tur, setTur] = useState<(typeof TURLAR)[number][0]>('t2_akt');
  const [soz, setSoz] = useState('');
  const [holat, setHolat] = useState<{ r: Karta[] } | { xato: string } | null>(null);
  useEffect(() => {
    if (!kompaniya) return;
    let faol = true;
    setHolat(null);
    const i = setTimeout(() => { void suhbatApi.hujjatTanla(kompaniya, tur, soz.trim()).then(r => { if (faol) setHolat(r.ok ? (Array.isArray(r.royxat) ? { r: r.royxat } : { xato: 'FUNKSIYA_YOQ' }) : { xato: r.code }); }); }, soz ? 300 : 0);
    return () => { faol = false; clearTimeout(i); };
  }, [kompaniya, tur, soz]);
  return (
    <Oyna nom={t('Hujjat biriktirish')} onYop={onYop}>
      <div className="flex gap-2 px-4" role="tablist">{TURLAR.map(([k, n]) => (
        <button key={k} type="button" role="tab" aria-selected={k === tur} onClick={() => setTur(k)} className={`rounded-full px-4 py-2 text-sm font-medium ${k === tur ? 'bg-accent text-[var(--on-accent)]' : 'bg-surface-2 text-text'}`}>{t(n)}</button>))}</div>
      <div className="px-4 py-3"><input autoFocus className={MAYDON} placeholder={t('Raqami, nomi yoki obyekt')} value={soz} onChange={e => setSoz(e.target.value)} /></div>
      <ul className="min-h-40 flex-1 overflow-y-auto pb-2">
        {!kompaniya && <li className="px-4 py-6 text-center text-sm text-text-dim">{t('Avval kompaniyani tanlang.')}</li>}
        {kompaniya && !holat && <li className="px-4 py-6 text-center text-sm text-text-dim">{t('Yuklanmoqda…')}</li>}
        {holat && 'xato' in holat && <li className="px-4 py-6 text-center text-sm text-text-dim">{holat.xato === 'RUXSAT_YOQ' ? t('Bu turdagi hujjatlarni ko‘rish huquqingiz yo‘q.') : xatoMatn(holat.xato)}</li>}
        {holat && 'r' in holat && holat.r.length === 0 && <li className="px-4 py-6 text-center text-sm text-text-dim">{t('Hech narsa topilmadi.')}</li>}
        {holat && 'r' in holat && holat.r.map(k => {
          const h = kartaHolati(k);
          return (
            <li key={k.id}><button type="button" onClick={() => onTanla({ jadval: tur, id: k.id })} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]"><KartaBelgi jadval={tur} /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{kartaSarlavha(k)}{k.nom ? ` — ${k.nom}` : ''}</span>
                <span className="block truncate text-xs text-text-dim">{[k.obyekt, h?.matn].filter(Boolean).join(' · ')}</span></span></button></li>
          );
        })}
      </ul>
    </Oyna>
  );
}

export function UzatishOynasi({ h, onYop, onTanla }: { h: SuhbatHolat; onYop(): void; onTanla(suhbat: string): void }) {
  const [soz, setSoz] = useState('');
  const r = royxatFiltr(h, soz, qidiruvKaliti, t('Suhbat'));
  return (
    <Oyna nom={t('Kimga uzatamiz?')} onYop={onYop}>
      <div className="px-4 pb-3"><input autoFocus className={MAYDON} placeholder={t('Suhbat nomi')} value={soz} onChange={e => setSoz(e.target.value)} /></div>
      <ul className="min-h-40 flex-1 overflow-y-auto pb-2">
        {r.length === 0 && <li className="px-4 py-6 text-center text-sm text-text-dim">{t('Hech narsa topilmadi.')}</li>}
        {r.map(e => { const nom = suhbatNomi(h, e, t('Suhbat')); return (
          <li key={e.suhbat}><button type="button" onClick={() => onTanla(e.suhbat)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2"><Avatar nom={nom} guruh={e.turi === 'guruh'} id={e.hamroh ?? e.suhbat} /><span className="truncate text-sm font-medium">{nom}</span></button></li>); })}
      </ul>
    </Oyna>
  );
}

const ROL: Record<string, string> = { egasi: 'guruh egasi', admin: 'admin', bot: 'yordamchi' };
export function AzolarOynasi({ info, profillar, men, onYop }: { info: SuhbatInfo; profillar: Record<string, Profil>; men: number | null; onYop(): void }) {
  return (
    <Oyna nom={t('A’zolar: {n}', { n: info.azolar.length })} onYop={onYop}>
      <ul className="flex-1 overflow-y-auto pb-3">{info.azolar.map(a => { const p = profillar[String(a.u)]; const nom = p?.ism ?? t('A’zo'); return (
        <li key={a.u} className="flex items-center gap-3 px-4 py-2"><Avatar nom={nom} id={a.u} />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{nom}{a.u === men ? ` (${t('siz')})` : ''}</span>{p?.username && <span className="text-xs text-text-dim">@{p.username}</span>}</span>
          {ROL[a.rol] && <span className="text-xs text-text-dim">{t(ROL[a.rol])}</span>}</li>); })}</ul>
    </Oyna>
  );
}

export function RasmOynasi({ x, muallif, onYop }: { x: Xabar; muallif: string; onYop(): void }) {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onYop(); } }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true); }, [onYop]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Rasm')} className="fixed inset-0 z-[95] flex flex-col bg-black/90 text-white" onClick={onYop}>
      <div className="flex items-center gap-2 p-3" onClick={e => e.stopPropagation()}>
        <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{muallif}</div><div className="text-xs opacity-80">{toliqVaqt(x.vaqt)}</div></div>
        <a href={faylManzil(x.suhbat, x.seq)} download={x.media?.nom ?? ''} aria-label={t('Yuklab olish')} className="rounded-full p-3 hover:bg-black/60"><Download size={20} /></a>
        <button type="button" autoFocus aria-label={t('Yopish')} className="rounded-full p-3 hover:bg-black/60" onClick={onYop}><X size={20} /></button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2 pb-6"><img src={faylManzil(x.suhbat, x.seq, true)} alt={x.media?.nom ?? ''} className="max-h-full max-w-full object-contain" onClick={e => e.stopPropagation()} /></div>
    </div>, document.body);
}

/** Ro'yxat ostidagi «Xabarlar» natijalari: barcha suhbatlardagi matn bo'yicha. Natija bosilsa — suhbat o'sha xabarda ochiladi. */
export function XabarNatijalari({ h, soz, onProfillar, onOch }: { h: SuhbatHolat; soz: string; onProfillar(p: Record<string, Profil>): void; onOch(suhbat: string, seq: number): void }) {
  const q = soz.trim();
  const [r, setR] = useState<{ q: string; x: Xabar[]; toliq: boolean; xato?: string } | null>(null);
  useEffect(() => {
    if (q.length < 2) { setR(null); return; }
    let faol = true;
    const i = setTimeout(() => { void suhbatApi.xabarQidir(q).then(j => {
      if (!faol) return;
      if (j.ok && Array.isArray(j.xabarlar)) { if (j.profillar) onProfillar(j.profillar); setR({ q, x: j.xabarlar, toliq: j.toliq !== false }); }
      else setR({ q, x: [], toliq: true, xato: j.ok ? 'ICHKI_XATO' : j.code });
    }); }, 350);
    return () => { faol = false; clearTimeout(i); };
  }, [q, onProfillar]);
  if (q.length < 2) return null;
  const natija = r?.q === q ? r : null;
  const izoh = !natija ? t('Qidirilmoqda…') : natija.xato ? xatoMatn(natija.xato) : natija.x.length === 0 ? t('Bunday xabar topilmadi.') : null;
  return (
    <section aria-label={t('Xabarlar')} data-testid="xabar-natijalari">
      <h2 className="flex items-center gap-2 bg-surface-2 px-3 py-1.5 text-xs font-semibold text-text-dim"><Search size={13} />{t('Xabarlar')}</h2>
      {izoh && <p className="px-3 py-3 text-sm text-text-dim">{izoh}</p>}
      {!izoh && natija?.x.map(x => {
              const e = h.royxat.find(z => z.suhbat === x.suhbat); if (!e) return null;
              const nom = suhbatNomi(h, e, t('Suhbat')); const kim = x.muallif === h.men ? t('Siz') : h.profillar[String(x.muallif)]?.ism;
              return (
                <button key={`${x.suhbat}:${x.seq}`} type="button" onClick={() => onOch(x.suhbat, x.seq)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                  <Avatar nom={nom} guruh={e.turi === 'guruh'} id={e.hamroh ?? e.suhbat} />
                  <span className="min-w-0 flex-1"><span className="flex gap-2"><span className="min-w-0 flex-1 truncate text-[15px] font-medium text-text">{nom}</span><span className="shrink-0 text-xs text-text-dim">{royxatVaqti(x.vaqt)}</span></span>
                    <span className="line-clamp-2 text-[13px] text-text-dim">{kim ? <span className="text-text">{kim}: </span> : null}{xabarQisqa(x)}</span></span>
                </button>
              );
            })}
      {r && r.q === q && !r.toliq && <p className="px-3 py-2 text-xs text-text-dim">{t('Eng so‘nggi 30 suhbat ichida qidirildi. Eskisini topish uchun suhbatni ochib, ichidan qidiring.')}</p>}
    </section>
  );
}
