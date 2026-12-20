import { Search } from 'lucide-react';
import { RowOrderControls } from '../row-order/RowOrderControls';
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import type { EstimateDoc, NamedVolume, Occurrence } from '../../lib/smeta-studio/model';
import { refersToVolume } from '../../lib/smeta-studio/named-volumes';
import { VolumesPanel } from './VolumesPanel';
import { normDec } from '../../lib/smeta-studio/model';
import type { DocCalc } from '../../lib/smeta-studio/calc';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import { parseQuantityInput } from '../../lib/smeta-studio/quantity-input';
import { indexEstimate } from '../smeta-studio-pro/hierarchy';
import { coefficientWorkCode } from '../../lib/smeta-studio/koef-notation';
import { unitKey } from '../../lib/smeta-studio/resource-match';
import { FmtN } from '../../lib/format';
import { KatNishon } from '../../umumiy/ui/KatNishon';
import { KAT_GURUH_NOMI } from '../../lib/f2-hujjat-korinish';
import { foiz, ishKesimi, scopeMatn, type Kesim } from './draft-kesim';
import { QuickEntry } from './QuickEntry';
import { useHotkeys } from '../../lib/hotkeys/useHotkeys';
import type { NormWork } from '../../lib/catalog-extraction/norm-catalog';
import type { QuickAdd, QuickCatalog } from '../../lib/smeta-studio/quick-entry';
import { withPriceMemory } from '../../lib/smeta-studio/price-memory';
import { buildClip, CLIP_MIME, mirrorClip, parseClipPayload, pasteCommands, readMirror } from '../../lib/smeta-studio/row-clipboard';
import { inputdami } from '../../lib/hotkeys/core';

const GURUH_KAT = { chel: 'ЧЕЛ', mash: 'МАШ', mat: 'МАТ', ob: 'ОБ', nomalum: null } as const;
/** Tor stolda («Bo‘lim» va «Amallar» ustunlari) jadval to‘liq ko‘rinishi uchun ikki ustun olib tashlanadi. */
const NARROW = '(max-width: 1250px)';
function useNarrow(): boolean {
  return useSyncExternalStore(
    cb => { if (typeof window === 'undefined' || !window.matchMedia) return () => {}; const m = window.matchMedia(NARROW); m.addEventListener?.('change', cb); return () => m.removeEventListener?.('change', cb); },
    () => (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(NARROW).matches), () => false);
}
const num = (v: string | null) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

export function WorkSheet({doc,calculation,command,onWork,onSelect,renderDetails,activeWorkId,revealToken=0,docked=false,unitText,quickCatalog=null,onQuickAdd,clipboardCompany}: {
  doc:EstimateDoc;calculation:DocCalc;command:(c:StudioCommand)=>boolean;onWork:(id:string)=>void;/** Klaviatura (Enter) bilan keyingi qatorga o‘tish: faqat tanlash, tafsilot ochmaydi. Berilmasa onWork. */onSelect?:(id:string)=>void;renderDetails:(id:string)=>ReactNode;activeWorkId?:string|null;revealToken?:number;docked?:boolean;unitText?:Parameters<typeof ishKesimi>[3];/** Tezkor kiritish: katalog va ishni KatalogPanel bilan bir xil buyruq yo‘li orqali qo‘shuvchi funksiya (yangi qator id si yoki null). */quickCatalog?:QuickCatalog|null;onQuickAdd?:QuickAdd;/** Nusxa/qo‘yish faqat shu kompaniya ichida ishlaydi (berilmasa smeta konteksti). */clipboardCompany?:number|null;
}) {
  const [search,setSearch]=useState(''), [selected,setSelected]=useState<string[]>([]), [page,setPage]=useState(0);
  const narrow=useNarrow();
  const [quantity,setQuantity]=useState(''), [destination,setDestination]=useState(''), [message,setMessage]=useState('');
  const rows=useMemo(()=>indexEstimate(doc).rows.filter(x=>x.kind==='work').map(x=>doc.occurrences[x.occurrenceId!]).filter((w):w is Occurrence=>!!w),[doc]);
  const filtered=useMemo(()=>{const query=qidiruvKaliti(search);return rows.filter(w=>qidiruvKaliti([w.source.code,w.source.name,doc.sections[w.sectionId]?.name].join(' ')).includes(query));},[rows,doc.sections,search]);
  const lastPage=Math.max(0,Math.ceil(filtered.length/50)-1);
  const currentPage=Math.min(page,lastPage);
  const visible=filtered.slice(currentPage*50,(currentPage+1)*50);
  useEffect(()=>{setPage(p=>Math.min(p,lastPage));},[lastPage]);
  const [quantityFocus,setQuantityFocus]=useState<string|null>(null);
  const quickInput=useRef<HTMLInputElement>(null);
  /** Row just added from quick entry: Enter in its volume cell returns to the quick-entry field. */
  const returnToQuick=useRef<string|null>(null);
  const [pendingAdd,setPendingAdd]=useState<string|null>(null);
  useEffect(()=>{
    if(!pendingAdd)return;
    const position=rows.findIndex(w=>w.id===pendingAdd);
    if(position<0)return;
    setSearch('');setPage(Math.floor(position/50));setQuantityFocus(pendingAdd);(onSelect ?? onWork)(pendingAdd);setPendingAdd(null);
  },[pendingAdd,rows]);
  useHotkeys('studio-tezkor',t('Smeta jadvali: tezkor kiritish'),[
    {id:'studio.quick-entry',keys:'alt+n',nom:t('Tezkor kiritish: shifr yoki so‘z yozib ish qo‘shish (Enter — hajmga o‘tadi, hajmda Enter — qaytadi)'),inInput:true,enabled:()=>!!quickCatalog&&!!onQuickAdd,run:()=>{quickInput.current?.focus();quickInput.current?.select();return true;}},
  ]);
  const company=clipboardCompany===undefined ? doc.context.companyId : clipboardCompany;
  /** Ctrl+C / Ctrl+X / Ctrl+V: faqat jadval qatorlarida; matn maydonlari ichidagi oddiy nusxa olish buzilmaydi. */
  const textArea=(e:{target:EventTarget}) => e.target instanceof HTMLElement && inputdami(e.target);
  const hasTextSelection=()=>{const s=typeof window!=='undefined' ? window.getSelection?.() : null;return !!s && !s.isCollapsed && s.toString().length>0;};
  function copyRows(e:React.ClipboardEvent,cut:boolean) {
    if(textArea(e) || hasTextSelection())return;
    const list=ids.length ? ids : activeWorkId && doc.occurrences[activeWorkId] ? [activeWorkId] : [];
    const clip=buildClip(doc,list,company);
    if(!clip)return;
    e.preventDefault();
    e.clipboardData.setData(CLIP_MIME,JSON.stringify(clip.payload));e.clipboardData.setData('text/plain',clip.text);mirrorClip(clip);
    if(cut)batch(list.map(id=>({type:'REMOVE_OCCURRENCE' as const,occurrenceId:id})));
    else setMessage(t('{n} ta ish nusxalandi',{n:clip.payload.rows.length}));
  }
  function pasteRows(e:React.ClipboardEvent) {
    if(textArea(e))return;
    const raw=e.clipboardData.getData(CLIP_MIME) || readMirror(e.clipboardData.getData('text/plain'));
    if(!raw)return;
    e.preventDefault();
    let rowsToPaste;
    try{rowsToPaste=parseClipPayload(raw,company).rows;}
    catch(err){setMessage(err instanceof Error && err.message==='CLIPBOARD_OTHER_COMPANY' ? t('Boshqa kompaniya ishlarini bu yerga qo‘yib bo‘lmaydi.') : t('Buferdagi ma’lumot yaroqsiz — qo‘yilmadi.'));return;}
    const anchor=(activeWorkId && doc.occurrences[activeWorkId]) || (ids.length ? doc.occurrences[ids[ids.length-1]] : null) || rows[rows.length-1] || null;
    const sectionId=anchor?.sectionId ?? Object.keys(doc.sections)[0];
    if(!sectionId){setMessage(t('Avval bo‘lim yarating.'));return;}
    const index=anchor ? doc.sections[sectionId].items.indexOf(anchor.id)+1 : doc.sections[sectionId].items.length;
    const made=pasteCommands(rowsToPaste,sectionId,index,()=>crypto.randomUUID());
    const mem=withPriceMemory(doc,{type:'BATCH',label:t('Ishlarni qo‘yish'),commands:made.commands},made.ids,t('Ishlarni qo‘yish'));
    if(command(mem.command)){setSelected(made.ids);setMessage(t('{n} ta ish qo‘yildi. Bir marta bekor qilish mumkin.',{n:made.ids.length})+(mem.applied?' '+t('Narx: shu smetadan — {n} ta resurs',{n:mem.applied}):mem.conflicts?' '+t('Ba’zi resurslarda ikki xil narx bor — Narxlash bo‘limida tanlang.'):''));(onSelect ?? onWork)(made.ids[0]);}
    else setMessage(t('Buferdagi ma’lumot yaroqsiz — qo‘yilmadi.'));
  }
  async function quickPick(work:NormWork) {
    const id=await onQuickAdd?.(work);
    if(!id)return false;
    returnToQuick.current=id;setPendingAdd(id);return true;
  }
  function nextQuantity(id:string,direction:number) {
    if(direction>0 && returnToQuick.current===id){returnToQuick.current=null;quickInput.current?.focus();return;}
    if(returnToQuick.current===id)returnToQuick.current=null;
    const position=filtered.findIndex(w=>w.id===id);
    const next=position>=0 ? filtered[position+direction] : null;
    if(!next)return;
    setPage(Math.floor((position+direction)/50));setQuantityFocus(next.id);(onSelect ?? onWork)(next.id);
  }
  const revealed=useRef('');
  const keyboardRoot=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!quantityFocus)return;
    const input=Array.from(keyboardRoot.current?.querySelectorAll<HTMLInputElement>('input[data-work-quantity]') ?? []).find(el=>el.dataset.workQuantity===quantityFocus);
    if(input){input.focus();input.select();setQuantityFocus(null);}
  },[quantityFocus,currentPage]);
  useEffect(()=>{const key=JSON.stringify([doc.draftId,activeWorkId,revealToken]);if(!activeWorkId || revealed.current===key)return;revealed.current=key;const found=filtered.findIndex(w=>w.id===activeWorkId);if(found>=0)setPage(Math.floor(found/50));else {setSearch('');const position=rows.findIndex(w=>w.id===activeWorkId);if(position>=0)setPage(Math.floor(position/50));}},[activeWorkId,doc.draftId,revealToken,filtered,rows]);
  useEffect(()=>{setPage(0);setSelected([]);},[doc.draftId]);
  const ids=selected.filter(id=>!!doc.occurrences[id]);
  const selectedUnits=ids.map(id=>unitKey(doc.occurrences[id].basis.unitLabel));
  const sameUnit=selectedUnits.length>0 && selectedUnits.every(u=>!!u && u===selectedUnits[0]);
  function batch(commands:StudioCommand[]) {if(!commands.length) return; if(command({type:'BATCH',label:t('Jadvaldagi guruh tahriri'),commands})){setSelected([]);setMessage(t('O‘zgarishlar qo‘llandi. Barchasini bir marta bekor qilish mumkin.'));}}
  function reorderSelected(edge:'first'|'last') {
    const commands:StudioCommand[]=[];
    for(const section of Object.values(doc.sections)) {
      const members=section.items.filter(id=>ids.includes(id));
      for(const id of edge==='first' ? [...members].reverse() : members)
        commands.push({type:'MOVE_OCCURRENCE',occurrenceId:id,sectionId:section.id,index:edge==='first' ? 0 : section.items.length-1});
    }
    batch(commands);
  }
  return <section ref={keyboardRoot} tabIndex={docked ? 0 : undefined} className={`karta min-w-0 space-y-3 p-3 ${docked ? 'studio-worksheet' : ''}`} aria-label={t('Smeta ishlar jadvali')} onCopy={e=>copyRows(e,false)} onCut={e=>copyRows(e,true)} onPaste={pasteRows} onKeyDown={e=>{if(!docked || !(e.target instanceof HTMLElement) || e.target.closest('input,textarea,select') || !['ArrowUp','ArrowDown'].includes(e.key))return;const position=filtered.findIndex(w=>w.id===activeWorkId);const next=filtered[Math.max(0,Math.min(filtered.length-1,position+(e.key==='ArrowDown' ? 1 : -1)))];if(next){e.preventDefault();keyboardRoot.current?.focus({preventScroll:true});onWork(next.id);}}}>
    {quickCatalog && onQuickAdd && <QuickEntry ref={quickInput} catalog={quickCatalog} onPick={quickPick} companyId={doc.context.companyId} />}
    <div className="studio-sheet-head flex flex-wrap items-center gap-2"><h2 className="font-semibold">{t('Ishlar va hajmlar')}</h2><label className="studio-filter relative ml-auto"><Search aria-hidden="true" className="studio-filter__icon" /><input className="input w-64 studio-search" aria-label={t('Jadvaldan qidirish')} placeholder={t('Jadvalni filtrlash: shifr, ish yoki bo‘lim')} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} /></label></div>
    <p className="text-xs text-text-dim studio-hint">{t('Hajmni satrda tahrirlang. Bir nechta ishni belgilang va bitta amal bilan o‘zgartiring.')} {t('Enter — keyingi hajm, Shift+Enter — oldingi, Esc — kiritishni bekor qilish.')}</p>
    <p className="sr-only">{t('Ctrl+C, Ctrl+X, Ctrl+V — belgilangan ishlarni nusxalash, qirqish va faol qatordan keyin qo‘yish.')}</p>
    {Boolean(ids.length) && <div className="studio-bulk">
      <span>{t('Tanlangan ishlar')}: {ids.length}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={()=>reorderSelected('first')}>{t('Tanlanganlarni bo‘lim boshiga')}</button>
      <button type="button" className="fz-btn fz-btn--sm" onClick={()=>reorderSelected('last')}>{t('Tanlanganlarni bo‘lim oxiriga')}</button>
      <label>{t('Yangi hajm yoki formula')}<input className="input mt-1 block w-40" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="12 * 0.6 * 0.4" /></label>
      <button className="fz-btn fz-btn--sm" disabled={!quantity.trim() || !sameUnit} onClick={()=>{if(!sameUnit)return;try{const q=parseQuantityInput(quantity).qiymat;batch(ids.map(id=>({type:'SET_QUANTITY',occurrenceId:id,quantity:q})));}catch{setMessage(t('Formulani tekshiring'));}}}>{t('Tanlanganlarga hajm qo‘llash')}</button>
      {!sameUnit && <span className="text-warn">{t('Umumiy hajm uchun birliklari bir xil ishlarni tanlang.')}</span>}
      <label>{t('Ko‘chirish bo‘limi')}<select className="input mt-1 block max-w-56" value={destination} onChange={e=>setDestination(e.target.value)}><option value="">{t('Bo‘limni tanlang')}</option>{Object.values(doc.sections).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <button className="fz-btn fz-btn--sm" disabled={!doc.sections[destination]} onClick={()=>batch(ids.filter(id=>doc.occurrences[id].sectionId!==destination).map(id=>({type:'MOVE_OCCURRENCE',occurrenceId:id,sectionId:destination})))}>{t('Ko‘chirish')}</button>
      <button className="fz-btn fz-btn--sm" onClick={()=>batch(ids.map(id=>({type:'REMOVE_OCCURRENCE',occurrenceId:id})))}>{t('Tanlangan ishlarni olib tashlash')}</button>
    </div>}
    <VolumesPanel doc={doc} command={command} />
    {message && <p role="status" className="text-xs text-accent">{message}</p>}
    <div className="overflow-x-auto fz-table-wrap"><table className="fz-table"><thead><tr>
      <th className="c-chk"><input type="checkbox" aria-label={t('Sahifadagi ishlarni tanlash')} checked={!!visible.length && visible.every(w=>ids.includes(w.id))} onChange={e=>setSelected(old=>e.target.checked ? [...new Set([...old,...visible.map(w=>w.id)])] : old.filter(id=>!visible.some(w=>w.id===id)))} /></th>
      {([['Shifr va ish nomi','c-name'],['Bo‘lim','c-sec'],['Birlik','c-unit'],['Hajm','c-qty'],['Qiymat','c-amt'],['Amallar','c-act']] as const).filter(([,c])=>!narrow || (c!=='c-sec' && c!=='c-act')).map(([x,c])=><th className={c} key={x}>{t(x)}</th>)}
    </tr></thead><tbody>{visible.map((w,i)=><Fragment key={w.id}>{(i===0 || visible[i-1].sectionId!==w.sectionId) && <SectionHeadRow doc={doc} sectionId={w.sectionId} calculation={calculation} narrow={narrow} />}<WorkRow volumes={doc.volumes} docked={docked} onNextQuantity={direction=>nextQuantity(w.id,direction)} active={activeWorkId===w.id} work={w} orderIndex={doc.sections[w.sectionId].items.indexOf(w.id)} orderCount={doc.sections[w.sectionId].items.length} section={doc.sections[w.sectionId]?.name ?? '—'} amount={calculation.occurrences[w.id]?.amount ?? null} selected={ids.includes(w.id)} select={v=>setSelected(old=>v ? [...new Set([...old,w.id])] : old.filter(id=>id!==w.id))} command={command} onWork={()=>onWork(w.id)} details={docked ? null : renderDetails(w.id)} narrow={narrow} kesim={ishKesimi(doc,calculation,w.id,unitText)} priceMissing={(calculation.occurrences[w.id]?.lines ?? []).filter(l=>l.issues.includes('PRICE_MISSING')).length} /></Fragment>)}</tbody></table></div>
    {!filtered.length && <p className="py-8 text-center text-sm text-text-dim">{t('Ish topilmadi. Katalog yoki AI yordamida ish qo‘shing.')}</p>}
    <div className="flex items-center justify-end gap-3 text-xs"><span>{filtered.length ? currentPage*50+1 : 0}–{Math.min((currentPage+1)*50,filtered.length)} / {filtered.length}</span><button className="fz-btn fz-btn--sm" disabled={!currentPage} onClick={()=>setPage(p=>p-1)}>{t('Oldingi')}</button><button className="fz-btn fz-btn--sm" disabled={(currentPage+1)*50>=filtered.length} onClick={()=>setPage(p=>p+1)}>{t('Keyingi')}</button></div>
  </section>;
}

function WorkRow({volumes,onNextQuantity,work:w,section,amount,selected,select,command,onWork,details,active,docked,orderIndex,orderCount,kesim,priceMissing,narrow}: {volumes?:NamedVolume[];onNextQuantity:(direction:number)=>void;narrow:boolean;kesim:Kesim;priceMissing:number;orderIndex:number;orderCount:number;work:Occurrence;section:string;amount:string|null;selected:boolean;select:(v:boolean)=>void;command:(c:StudioCommand)=>boolean;onWork:()=>void;details:ReactNode;active?:boolean;docked?:boolean}) {
  const [expanded,setExpanded]=useState(false);
  const [value,setValue]=useState(w.quantity ?? ''), [error,setError]=useState(false);
  useEffect(()=>{dirty.current=false;setValue(w.quantity ?? '');setError(false);},[w.quantity]);
  /** Faqat foydalanuvchi yozgan bo‘lsa saqlanadi: fokus/blur bilan formula yoki qiymat qayta yozilmasin. */
  const dirty=useRef(false);
  function save() {
    if(!dirty.current){setValue(w.quantity ?? '');setError(false);return true;}
    const text=value.trim();
    // Unchanged formula text (focus + blur): nothing to do, show the number again.
    if(w.quantityFormula && text===w.quantityFormula){setValue(w.quantity ?? '');setError(false);return true;}
    // A formula over named volumes: the command resolves the number and keeps the text.
    if(text && refersToVolume(text,volumes)){if(!command({type:'SET_QUANTITY_FORMULA',occurrenceId:w.id,formula:text})){setError(true);return false;}setValue(w.quantity ?? '');setError(false);return true;}
    try {const next=value.trim() ? normDec(parseQuantityInput(value).qiymat) : null;if((next!==w.quantity || w.quantityFormula) && !command({type:'SET_QUANTITY',occurrenceId:w.id,quantity:next})) throw new Error();setValue(next ?? '');setError(false);return true;}catch{setError(true);return false;}}
  const accepted=(w.coefficients ?? []).filter(c=>c.accepted), proposed=(w.coefficients ?? []).length-accepted.length;
  const n=num(amount);
  return <><tr aria-selected={active} className={`${selected ? 'studio-selected-row' : ''} ${active ? 'studio-active-row' : ''}`}>
    <td><input type="checkbox" aria-label={t('Tanlash: {n}',{n:w.source.code})} checked={selected} onChange={e=>select(e.target.checked)} /></td>
    <td className="studio-name-cell"><button className="text-left studio-row-name" aria-pressed={active} onClick={onWork}><span className="font-mono text-accent">{coefficientWorkCode(w)}</span><span className="block font-medium">{w.source.name ?? '—'}</span></button>
      <span className="studio-row-flags">
        {kesim.qismlar.map(q=>{const kat=GURUH_KAT[q.guruh];return kat ? <span key={q.guruh} title={`${t(KAT_GURUH_NOMI[q.guruh])} · ${foiz(q.ulush)}`}><KatNishon kat={kat}/></span> : <span key={q.guruh} className="fz-chip" title={t(KAT_GURUH_NOMI[q.guruh])}>{t('kat?')}</span>;})}
        {accepted.map(c=><span key={c.id} className="fz-chip fz-chip--accent" title={`${c.name} — ${scopeMatn(c.scope)} × ${c.value.replace('.',',')}`}>{`×${c.value.replace('.',',')}`} <small>{c.scope==='ALL' ? t('hammasi') : c.scope}</small></span>)}
        {proposed>0 && <span className="fz-chip" title={t('Qabul qilinmagan takliflar — hisobga olinmaydi')}>{t('taklif: {n}',{n:proposed})}</span>}
        {w.quantity==null && <span className="fz-chip fz-chip--warn">{t('hajm yo‘q')}</span>}
        {priceMissing>0 && <span className="fz-chip fz-chip--warn" title={t('Narxi belgilanmagan resurs qatorlari')}>{t('narxsiz: {n}',{n:priceMissing})}</span>}
        {!docked && <button className="mt-1 text-[11px] underline text-text-dim" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{t('Koeffitsientlar')} · {accepted.length}</button>}
        <span className="studio-row-order"><RowOrderControls index={orderIndex} count={orderCount} label={w.source.code} onMove={index=>command({type:'MOVE_OCCURRENCE',occurrenceId:w.id,sectionId:w.sectionId,index})}/></span>
        {docked && <span className="studio-row-coeff">{t('Koeffitsientlar')}: {accepted.length}</span>}
      </span></td>
    {!narrow && <td className="studio-sec-cell">{section}</td>}<td className="fz-c-unit">{w.basis.unitLabel ?? '—'}</td>
    <td><input className={`input w-32 tabular-nums ${error ? 'border-danger' : ''}`} aria-label={t('Hajm: {n}',{n:w.source.code})} data-work-quantity={w.id} title={w.quantityFormula ? `${w.quantityFormula} = ${w.quantity ?? ''}` : undefined} onFocus={()=>{if(w.quantityFormula){dirty.current=false;setValue(w.quantityFormula);}}} aria-invalid={error} value={value} onChange={e=>{dirty.current=true;setValue(e.target.value);}} onBlur={save} onKeyDown={e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing) {e.preventDefault();if(save())onNextQuantity(e.shiftKey ? -1 : 1);} if(e.key==='Escape'){dirty.current=false;setValue(w.quantity ?? '');setError(false);}}} />{error && <p role="alert" className="text-danger">{t('Formulani tekshiring')}</p>}</td>
    <td className="fz-c-num studio-amount">{n==null ? <span className="text-text-mute" title={t('Summa hisoblanmagan: hajm, norma yoki narx yetishmaydi')}>{t('Aniqlanmagan')}</span> : <FmtN val={n}/>}
      {kesim.qismlar.length>0 && <span className="fz-split studio-mini-split" aria-hidden="true">{kesim.qismlar.map(q=><i key={q.guruh} className={`fz-bg-${q.guruh}`} style={{flexGrow:Math.max(q.ulush,0.002)}}/>)}</span>}</td>
    {!narrow && <td><button className="underline" onClick={onWork}>{t(docked ? 'Ochish →' : 'Tarkibi va narxlar')}</button></td>}
  </tr>{!docked && expanded && <tr><td colSpan={narrow ? 5 : 7} className="bg-surface-2 p-3">{details}</td></tr>}</>;
}

function SectionHeadRow({doc,sectionId,calculation,narrow}:{doc:EstimateDoc;sectionId:string;calculation:DocCalc;narrow:boolean}) {
  const s=doc.sections[sectionId], c=calculation.sections[sectionId];
  if(!s) return null;
  const jami=num(c?.amount ?? null), known=num(c?.knownAmount ?? null);
  return <tr className="fz-row-rz studio-sec-row"><td colSpan={narrow ? 4 : 5}>{s.name}<span className="studio-sec-meta">{t('{n} ta ish',{n:s.items.length})}</span></td><td colSpan={narrow ? 1 : 2} className="fz-c-num">{jami!=null ? <FmtN val={jami}/> : <span title={t('Bo‘limda summasi noma’lum qatorlar bor — faqat ma’lum qism ko‘rsatilgan')}>{known!=null ? <>≈ <FmtN val={known}/></> : '—'}</span>}</td></tr>;
}
