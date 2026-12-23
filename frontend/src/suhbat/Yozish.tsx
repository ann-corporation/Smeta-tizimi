/**
 * Xabar yozish paneli. Kompyuterda: Enter — yuborish, Shift+Enter — yangi qator, Esc — javob/tahrirni bekor qilish, ↑ (bo'sh maydonda) — oxirgi xabarni tahrirlash,
 * Ctrl+V — rasm/fayl qo'yish. Telefonda Enter — yangi qator (yuborish tugma bilan).
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, Check, FileText, Paperclip, Pencil, Reply, Sparkles, X } from 'lucide-react';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import type { Profil, Xabar } from './holat';
import { eslatmaBoshi, eslatmaMos, xabarMatni, xabarQisqa, xatoMatn } from './yordamchi';
import { Avatar, Menyu, type MenyuJoy } from './Umumiy';
import { JARVIS_NOMI, jarvisChaqirildi } from './jarvis/chaqiruv';

type Props = {
  qoralama: string; onQoralama(m: string): void;
  javob: Xabar | null; tahrir: Xabar | null; javobNom: string; onBekor(): void;
  azolar: Profil[]; onYubor(matn: string): void; onTahrirla(x: Xabar, matn: string): void; onOxirgisi(): void;
  /** undefined — server fayl/hujjatni hali qabul qilmaydi: biriktirish tugmasi chiqmaydi. */
  onFayl?: (f: File[]) => void; onHujjat?: () => void;
  /** Jarvis savollari paneli: tugma yoki «@jarvis» yozilganda ochiladi. */
  jarvis?: (onSavol: (m: string) => void, onYop: () => void) => ReactNode;
};
/** Eslatma ro'yxatidagi birinchi «odam»: xotirada yo'q, server a'zosi emas. */
const JARVIS: Profil = { id: 0, ism: 'Jarvis', username: JARVIS_NOMI };
const barmoqli = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function Yozish({ qoralama, onQoralama, javob, tahrir, javobNom, onBekor, azolar, onYubor, onTahrirla, onOxirgisi, onFayl, onHujjat, jarvis }: Props) {
  const [matn, setMatn] = useState(qoralama);
  const [kursor, setKursor] = useState(0);
  const [tanlov, setTanlov] = useState(0);
  const [joy, setJoy] = useState<MenyuJoy | null>(null);
  /** null — o'zi hal qiladi: «@jarvis» yozilganda ochiq. */
  const [jarvisOchiq, setJarvisOchiq] = useState<boolean | null>(null);
  const maydon = useRef<HTMLTextAreaElement | null>(null);
  const fayl = useRef<HTMLInputElement | null>(null);

  // Qoralama: yozish to'xtagach (400 ms) va oyna yopilganda saqlanadi; tahrir matni qoralamaga aralashmaydi
  const oxirgi = useRef({ matn, tahrir: false, onQoralama }); oxirgi.current = { matn, tahrir: !!tahrir, onQoralama };
  useEffect(() => { if (tahrir) return; const i = setTimeout(() => oxirgi.current.onQoralama(matn), 400); return () => clearTimeout(i); }, [matn, tahrir]);
  useEffect(() => () => { if (!oxirgi.current.tahrir) oxirgi.current.onQoralama(oxirgi.current.matn); }, []);

  const asl = useRef(qoralama);
  const tahrirSeq = tahrir?.seq ?? null;
  const oldingi = useRef<number | null>(null);
  useEffect(() => {
    if (tahrirSeq !== null) { if (oldingi.current === null) asl.current = oxirgi.current.matn; setMatn(tahrir ? xabarMatni(tahrir) : ''); }
    else if (oldingi.current !== null) setMatn(asl.current);
    oldingi.current = tahrirSeq;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat boshqa xabar tahrirga olinganda
  }, [tahrirSeq]);
  const javobSeq = javob?.seq ?? null;
  useEffect(() => { if (tahrirSeq !== null || javobSeq !== null || !barmoqli()) maydon.current?.focus({ preventScroll: true }); }, [tahrirSeq, javobSeq]);

  useLayoutEffect(() => { const m = maydon.current; if (!m) return; m.style.height = 'auto'; m.style.height = `${Math.min(m.scrollHeight, 160)}px`; }, [matn]);

  const es = eslatmaBoshi(matn, kursor);
  const mos = es ? eslatmaMos(jarvis && !tahrir ? [JARVIS, ...azolar] : azolar, es.soz) : [];
  const panel = jarvis && !tahrir && (jarvisOchiq ?? jarvisChaqirildi(matn));
  const qoy = (p: Profil) => {
    if (!es || !p.username) return;
    const yangi = `${matn.slice(0, es.bosh)}@${p.username} ${matn.slice(kursor)}`; const k = es.bosh + p.username.length + 2;
    setMatn(yangi); setKursor(k); setTanlov(0);
    requestAnimationFrame(() => { maydon.current?.focus(); maydon.current?.setSelectionRange(k, k); });
  };

  const jonat = () => {
    const m = matn.trim();
    if ([...m].length > 4096) { toast(xatoMatn('MATN_UZUN'), 'danger'); return; }
    if (tahrir) { if (m) onTahrirla(tahrir, m); else onBekor(); return; }
    if (!m) return;
    onYubor(m); setMatn(''); setKursor(0); setJarvisOchiq(null); oxirgi.current.onQoralama('');
    maydon.current?.focus({ preventScroll: true });
  };
  const fayllar = (l: FileList | null) => { const f = [...(l ?? [])]; if (f.length && onFayl) { onFayl(f); return true; } return false; };

  return (
    <div className="relative shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
      {mos.length > 0 && (
        <ul role="listbox" aria-label={t('Kimni eslatish')} className="absolute bottom-full left-2 right-2 z-10 mb-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-xl md:right-auto md:w-72">
          {mos.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === tanlov}>
              <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => qoy(p)} className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm ${i === tanlov ? 'bg-[var(--accent-soft)]' : 'hover:bg-surface-2'}`}>
                {p === JARVIS ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]"><Sparkles size={16} /></span> : <Avatar kichik nom={p.ism} id={p.id} />}<span className="min-w-0 flex-1 truncate">{p.ism}</span><span className="text-xs text-text-dim">@{p.username}</span></button>
            </li>
          ))}
        </ul>
      )}
      {(javob || tahrir) && (
        <div className="flex items-center gap-3 border-b border-border px-4 py-2">
          {tahrir ? <Pencil size={18} className="shrink-0 text-[var(--accent-text)]" /> : <Reply size={18} className="shrink-0 text-[var(--accent-text)]" />}
          <div className="min-w-0 flex-1 border-l-[3px] border-accent pl-2 text-[13px]">
            <div className="truncate font-semibold text-[var(--accent-text)]">{tahrir ? t('Tahrirlash') : javobNom}</div>
            <div className="truncate text-text-dim">{xabarQisqa((tahrir ?? javob)!)}</div>
          </div>
          <button type="button" className="rounded-full p-2 text-text-dim hover:bg-surface-2" aria-label={t('Bekor qilish')} onClick={onBekor}><X size={18} /></button>
        </div>
      )}
      {panel && jarvis(s => { setJarvisOchiq(null); if (/^\s*@\S*\s*$/.test(matn)) setMatn(''); onYubor(`@Jarvis ${s}`); }, () => setJarvisOchiq(false))}
      <form className="flex items-end gap-1.5 p-2" onSubmit={e => { e.preventDefault(); jonat(); }}>
        {onFayl && !tahrir && <>
          <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-dim hover:bg-surface-2" aria-label={t('Biriktirish')} aria-haspopup="menu" data-testid="biriktirish"
            onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setJoy({ x: r.left, y: r.top - 104 }); }}><Paperclip size={21} /></button>
          <input ref={fayl} type="file" multiple hidden data-testid="fayl-tanla" onChange={e => { fayllar(e.target.files); e.target.value = ''; }} />
        </>}
        {jarvis && !tahrir && <button type="button" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2 ${panel ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-text-dim'}`} aria-label={t('Jarvisdan so‘rash')} aria-expanded={!!panel} data-testid="jarvis-tugma" onClick={() => setJarvisOchiq(!panel)}><Sparkles size={21} /></button>}
        <textarea
          ref={maydon} rows={1} value={matn} placeholder={t('Xabar yozing…')} aria-label={t('Xabar matni')} data-testid="xabar-maydoni"
          onChange={e => { setMatn(e.target.value); setKursor(e.target.selectionStart); setTanlov(0); }}
          onSelect={e => setKursor(e.currentTarget.selectionStart)}
          onPaste={e => { if (e.clipboardData.files.length && fayllar(e.clipboardData.files)) e.preventDefault(); }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (mos.length) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setTanlov(i => (i + (e.key === 'ArrowDown' ? 1 : mos.length - 1)) % mos.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); qoy(mos[tanlov] ?? mos[0]); return; }
            }
            if (e.key === 'Enter' && !e.shiftKey && !barmoqli()) { e.preventDefault(); jonat(); return; }
            if (e.key === 'Escape' && (javob || tahrir)) { e.preventDefault(); e.stopPropagation(); onBekor(); return; }
            if (e.key === 'ArrowUp' && !matn && !tahrir) { e.preventDefault(); onOxirgisi(); }
          }}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-surface-2 px-4 py-2.5 text-[15px] leading-snug text-text outline-none placeholder:text-text-dim focus:border-accent"
        />
        <button type="submit" disabled={!matn.trim()} aria-label={tahrir ? t('Saqlash') : t('Yuborish')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-[var(--on-accent)] disabled:bg-[var(--surface-3)] disabled:text-text-dim">{tahrir ? <Check size={21} /> : <ArrowUp size={21} />}</button>
      </form>
      {joy && <Menyu joy={joy} onYop={() => setJoy(null)} bandlar={[
        { nom: t('Rasm yoki fayl'), belgi: <Paperclip size={17} />, bos: () => fayl.current?.click() },
        ...(onHujjat ? [{ nom: t('QURAI hujjati (F-2, АОСР, zayavka)'), belgi: <FileText size={17} />, bos: onHujjat }] : []),
      ]} />}
    </div>
  );
}
