/** Bitta xabar pufagi: ism, javob iqtibosi, uzatilgan belgisi, rasm/fayl/hujjat kartasi, matn (havola va @eslatma), reaksiyalar, vaqt va ✓/✓✓. */
import { memo, useState } from 'react';
import { Check, CheckCheck, ChevronDown, Clock, Download, FileText, Forward, RotateCw, Trash2 } from 'lucide-react';
import { t } from '../i18n/til';
import { faylManzil } from './api';
import type { Kutilayotgan, Xabar } from './holat';
import { bolakla, hajmMatn, soatMatn, toliqVaqt, xabarMatni, xabarQisqa, xatoMatn } from './yordamchi';
import { Avatar, rangi, useUzoqBosish, type MenyuJoy } from './Umumiy';
import { HujjatKarta } from './HujjatKarta';
import { KorishHavola } from '../umumiy/koruvchi/useKoruvchi';

export function BoyMatn({ matn, menUsername }: { matn: string; menUsername?: string | null }) {
  return <>{bolakla(matn).map((b, i) => (b.tur === 'havola'
    ? <a key={i} href={b.m} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="break-all underline underline-offset-2">{b.m}</a>
    : b.tur === 'eslatma' ? <span key={i} className={`font-semibold ${menUsername && b.m.slice(1).toLowerCase() === menUsername.toLowerCase() ? 'rounded bg-warn/25 px-0.5' : ''}`}>{b.m}</span>
      : b.m))}</>;
}

/** Rasm o'lchami oldindan ma'lum (qat'iy quti) — yuklanganda ro'yxat sakramaydi. */
function Rasm({ x, onOch }: { x: Xabar; onOch(): void }) {
  const [xato, setXato] = useState(false);
  const m = x.media!;
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onOch(); }} aria-label={t('Rasmni ochish')} className="relative my-1 block h-44 w-60 max-w-full overflow-hidden rounded-xl bg-[var(--surface-3)]">
      {m.eskiz && <img src={m.eskiz} alt="" className="absolute inset-0 h-full w-full object-cover blur-[2px]" />}
      {xato ? <span className="absolute inset-0 flex items-center justify-center bg-[var(--surface-3)]/80 px-3 text-xs text-text-dim">{t('Rasm yuklanmadi')}</span>
        : <img src={faylManzil(x.suhbat, x.seq, true)} alt={m.nom ?? ''} loading="lazy" decoding="async" onError={() => setXato(true)} className="absolute inset-0 h-full w-full object-cover" />}
    </button>
  );
}
function Fayl({ x }: { x: Xabar }) {
  const m = x.media!;
  return (
    // Oddiy bosish — ichida ko'rish (ko'ruvchida yuklab olish tugmasi bor); Ctrl/o'rta tugma va ochilmaydigan turlar — avvalgidek yuklab olish.
    <KorishHavola url={faylManzil(x.suhbat, x.seq)} nom={m.nom} mime={m.mime} bayt={m.bayt} kalit={`suh:${x.suhbat}:${x.seq}`} download={m.nom ?? ''} onClick={e => e.stopPropagation()} className="my-1 flex w-[min(16rem,64vw)] items-center gap-3 rounded-xl bg-surface/60 p-2 text-text">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]"><FileText size={20} /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{m.nom ?? t('Fayl')}</span><span className="text-xs text-text-dim">{hajmMatn(m.bayt)}</span></span>
      <Download size={17} className="shrink-0 text-text-dim" aria-label={t('Yuklab olish')} />
    </KorishHavola>
  );
}

type Props = {
  x: Xabar; men: number | null; guruh: boolean; bosh: boolean; oxir: boolean; oqilgan: boolean; belgilangan: boolean;
  muallif: string; forwardNom: string | null; aslNom?: string; aslMatn?: string; menUsername?: string | null; ism(u: number): string;
  onMenyu(x: Xabar, j: MenyuJoy): void; onJavob(x: Xabar): void; onBor(seq: number): void; onReaksiya?: (x: Xabar, e: string) => void; onRasm(x: Xabar): void;
};
export const XabarBalon = memo(function XabarBalon(p: Props) {
  const { x, guruh, bosh, oxir } = p;
  const meniki = x.muallif === p.men;
  const bosish = useUzoqBosish(j => p.onMenyu(x, j));
  const matn = x.ochirildi ? '' : xabarMatni(x);
  return (
    <div id={`x-${x.seq}`} className={`group flex items-end gap-2 px-2 md:px-4 ${bosh ? 'mt-2.5' : 'mt-0.5'} ${meniki ? 'justify-end' : 'justify-start'} ${p.belgilangan ? 'bg-[var(--accent-soft)]' : ''} transition-colors duration-500`}>
      {!meniki && guruh && (oxir ? <Avatar kichik nom={p.muallif} id={x.muallif} /> : <span className="w-8 shrink-0" />)}
      <div {...(x.ochirildi ? {} : bosish)} tabIndex={x.ochirildi ? undefined : 0} role="group" aria-label={`${meniki ? t('Siz') : p.muallif}, ${soatMatn(x.vaqt)}: ${xabarQisqa(x)}`} data-testid={`xabar-${x.seq}`}
        onDoubleClick={() => { if (!x.ochirildi) p.onJavob(x); }}
        onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); p.onMenyu(x, { x: r.left + 12, y: r.top + 12 }); } }}
        className={`relative min-w-0 max-w-[82%] rounded-2xl px-3 py-1.5 text-[15px] leading-snug text-text outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-accent md:max-w-[70%] xl:max-w-[36rem]
          ${meniki ? `bg-[color-mix(in_srgb,var(--accent)_16%,var(--surface))] ${oxir ? 'rounded-br-md' : ''}` : `border border-border bg-surface ${oxir ? 'rounded-bl-md' : ''}`}`}>
        {!meniki && guruh && bosh && <div className="truncate text-[13px] font-semibold" style={{ color: rangi(x.muallif) }}>{p.muallif}</div>}
        {p.forwardNom != null && <div className="flex items-center gap-1 text-[13px] text-[var(--accent-text)]"><Forward size={13} />{t('Uzatilgan: {n}', { n: p.forwardNom })}</div>}
        {x.javob_seq != null && !x.ochirildi && (
          <button type="button" onClick={e => { e.stopPropagation(); p.onBor(x.javob_seq!); }} className="my-1 block w-full max-w-full rounded-md border-l-[3px] border-accent bg-[var(--surface-3)]/50 px-2 py-1 text-left text-[13px]">
            <span className="block truncate font-semibold text-[var(--accent-text)]">{p.aslNom ?? t('Oldingi xabarga javob')}</span>
            {p.aslMatn && <span className="block truncate text-text-dim">{p.aslMatn}</span>}
          </button>
        )}
        {x.ochirildi ? <span className="italic text-text-dim">{t('Xabar o‘chirildi')}</span> : <>
          {x.media && (x.media.mime.startsWith('image/') ? <Rasm x={x} onOch={() => p.onRasm(x)} /> : <Fayl x={x} />)}
          {x.karta && <HujjatKarta havola={x.karta} />}
          {matn && <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><BoyMatn matn={matn} menUsername={p.menUsername} /></span>}
        </>}
        {/* Vaqt matnning oxirgi qatoriga sig'sa — yonida, sig'masa — pastida (Telegramdagidek) */}
        <span className="float-right ml-2.5 mt-1.5 flex items-center gap-1 text-[11px] leading-none text-text-dim" title={toliqVaqt(x.vaqt)}>
          {x.tahrirlandi != null && !x.ochirildi && <span>{t('tahrirlangan')}</span>}
          {soatMatn(x.vaqt)}
          {meniki && !x.ochirildi && (p.oqilgan ? <CheckCheck size={15} className="text-[var(--accent-text)]" aria-label={t('O‘qildi')} /> : <Check size={15} aria-label={t('Yuborildi')} />)}
        </span>
        {!!x.reaksiyalar?.length && !x.ochirildi && (
          <div className="clear-both flex flex-wrap gap-1 pb-0.5 pt-1.5">
            {x.reaksiyalar.map(r => {
              const men = p.men != null && r.u.includes(p.men);
              return <button key={r.e} type="button" disabled={!p.onReaksiya} aria-pressed={men} title={r.u.map(p.ism).join(', ')} onClick={e => { e.stopPropagation(); p.onReaksiya?.(x, r.e); }}
                className={`!min-h-7 !min-w-0 rounded-full border px-2.5 py-0.5 text-xs ${men ? 'border-accent bg-accent text-[var(--on-accent)]' : 'border-border bg-surface-2 text-text'}`}>{r.e} {r.u.length}</button>;
            })}
          </div>
        )}
        {!x.ochirildi && (
          <button type="button" tabIndex={-1} aria-label={t('Xabar menyusi')} onClick={e => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); p.onMenyu(x, { x: r.left, y: r.bottom + 4 }); }}
            className="absolute right-1 top-1 hidden rounded-full border border-border bg-surface p-0.5 text-text-dim shadow-sm md:group-hover:block"><ChevronDown size={15} /></button>
        )}
      </div>
    </div>
  );
});

/** Hali yuborilmagan xabar: soat belgisi, xato bo'lsa — sababi va «Qayta yuborish». */
export function NavbatBalon({ k, foiz, eskiz, onQayta, onOlib }: { k: Kutilayotgan; foiz?: number; eskiz?: string; onQayta(): void; onOlib(): void }) {
  return (
    <div className="mt-0.5 flex justify-end px-2 md:px-4" data-testid="navbat-xabar">
      <div className={`max-w-[82%] rounded-2xl bg-[color-mix(in_srgb,var(--accent)_16%,var(--surface))] px-3 py-1.5 text-[15px] leading-snug text-text md:max-w-[70%] xl:max-w-[36rem] ${k.xato ? 'ring-1 ring-danger' : ''}`}>
        {k.fayl && (k.fayl.rasm && eskiz
          ? <div className="relative my-1 h-44 w-60 max-w-full overflow-hidden rounded-xl"><img src={eskiz} alt="" className="h-full w-full object-cover" />{!k.xato && <div className="absolute inset-x-0 bottom-0 h-1 bg-[var(--surface-3)]"><div className="h-full bg-accent" style={{ width: `${foiz ?? 0}%` }} /></div>}</div>
          : <div className="my-1 flex items-center gap-2"><FileText size={20} className="text-[var(--accent-text)]" /><span className="min-w-0"><span className="block truncate text-sm font-medium">{k.fayl.nom}</span><span className="text-xs text-text-dim">{hajmMatn(k.fayl.bayt)}{!k.xato && foiz != null ? ` · ${foiz}%` : ''}</span></span></div>)}
        {k.karta && <HujjatKarta havola={k.karta} />}
        {k.matn && <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{k.matn}</span>}
        {k.xato ? (
          <div className="mt-1 text-xs">
            <div className="text-danger">{k.xato === 'TARMOQ' ? t('Aloqa yo‘q — fayl yuborilmadi.') : xatoMatn(k.xato)}</div>
            <div className="mt-1 flex gap-4">
              <button type="button" className="flex items-center gap-1 py-1 font-semibold text-[var(--accent-text)]" onClick={onQayta}><RotateCw size={13} />{t('Qayta yuborish')}</button>
              <button type="button" className="flex items-center gap-1 py-1 text-text-dim" onClick={onOlib}><Trash2 size={13} />{t('Olib tashlash')}</button>
            </div>
          </div>
        ) : <span className="float-right ml-2.5 mt-1.5 flex items-center gap-1 text-[11px] leading-none text-text-dim">{soatMatn(k.vaqt)}<Clock size={13} aria-label={t('Yuborilmoqda')} /></span>}
      </div>
    </div>
  );
}
