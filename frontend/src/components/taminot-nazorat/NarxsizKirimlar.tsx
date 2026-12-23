import { useMemo, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { Kuzatuv } from '../../lib/taminot-nazorat/kuzatuv';
import { narxPaketYoz } from '../../api/t2-taminot-nazorat';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import type { Kirim } from '../../lib/taminot-nazorat/hisob';
import { narxQiymati, narxsizGuruhlar, summadanNarx, type NarxYozuv, type NdsTanlov } from '../../lib/taminot-nazorat/narx-kiritish';
import { nomKaliti } from '../../lib/ombor-moslash/moslash';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { BirCImport } from './BirCImport';
import { oyNomi, pul, son } from './matn';

const inp = 'h-[44px] w-full min-w-0 rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text';
const raqam = (v: string) => { const n = Number(v.replace(',', '.').replace(/\s/g, '')); return v.trim() && Number.isFinite(n) && n > 0 ? n : null; };
function RejimTanla({ rejim, onRejim }: { rejim: NdsTanlov | null; onRejim: (r: NdsTanlov) => void }) {
  return <div className="flex flex-wrap items-center gap-2 text-[13px]" role="group" aria-label={t('Narxlar QQS bilanmi?')}><span>{t('Yozayotgan narxlaringiz:')}</span>
    {(['siz', 'bilan', 'nomalum'] as const).map((r) => <button key={r} type="button" aria-pressed={rejim === r} className={`fz-btn min-h-[44px] ${rejim === r ? 'fz-btn--primary' : ''}`} onClick={() => onRejim(r)}>{r === 'siz' ? t('QQS siz') : r === 'bilan' ? t('QQS bilan') : t('Bilmayman')}</button>)}</div>;
}

/** Narxsiz kirimlar: guruhga bitta narx yoki Excel'dan. Yozishdan oldin nechta kirimga qanday narx tushishi ko'rinadi. */
export function NarxsizKirimlar({ kompaniyaId, kirimlar, yozaOladi, kuzatuvlar, onYozildi }: { kompaniyaId: number; kirimlar: Kirim[]; yozaOladi: boolean; kuzatuvlar: readonly Kuzatuv[]; onYozildi: () => void }) {
  const guruhlar = useMemo(() => narxsizGuruhlar(kirimlar), [kirimlar]);
  const [qidir, setQidir] = useState(''); const [soni, setSoni] = useState(30);
  const [rejim, setRejim] = useState<NdsTanlov | null>(null);
  const [ochiq, setOchiq] = useState<string | null>(null);
  const [f, setF] = useState({ narx: '', summa: '', raqam: '', sana: '' });
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const q = nomKaliti(qidir);
  const korinadi = q ? guruhlar.filter((g) => nomKaliti(g.nomi).includes(q) || nomKaliti(g.taminotchi ?? '').includes(q)) : guruhlar;

  const yoz = async (yozuvlar: NarxYozuv[], hujjat: { hujjat_raqam?: string; hujjat_sana?: string }) => {
    setBand(true); setXato(null);
    const r = await narxPaketYoz(kompaniyaId, { kelib: 'keyin', ...hujjat }, yozuvlar);
    setBand(false);
    if (!r.ok) { setXato(t(r.xato) + (r.qisman ? ` ${t('{n} ta kirimga yozildi.', { n: r.qisman })}` : '')); if (r.qisman) onYozildi(); return; }
    const o = r.d.otkazildi.length;
    toast(t('{n} ta kirimga narx yozildi', { n: r.d.yozildi }) + (o ? `, ${t('{n} tasi o‘tkazildi', { n: o })}` : ''), o ? 'warn' : 'ok');
    setOchiq(null); setF({ narx: '', summa: '', raqam: '', sana: '' }); onYozildi();
  };

  return <div className="flex flex-col gap-4">
    <p className="m-0 max-w-[70ch] text-[14px]">{t('Bir marta kiriting: bitta narx shu material, ta’minotchi va oydagi hamma kirimga yoziladi. Bor narx o‘zgarmaydi.')}</p>
    {!yozaOladi && <p className="m-0 text-[13px] text-warn">{t('Sizda faqat ko‘rish huquqi bor. Narxni omborchi yoki hujjat yuritadigan xodim kiritadi.')}</p>}
    {yozaOladi && <RejimTanla rejim={rejim} onRejim={setRejim} />}
    {yozaOladi && <BirCImport kompaniyaId={kompaniyaId} kirimlar={kirimlar} kuzatuvlar={kuzatuvlar} nds={rejim} onYozildi={onYozildi} />}
    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
    {!guruhlar.length && <p className="m-0 text-[14px]">{kirimlar.length ? t('Hamma kirimning narxi bor.') : t('Bu davrda kirim yo‘q. Davrni kengaytiring yoki boshqa obyektni tanlang.')}</p>}

    <input className={`${inp} sm:max-w-md`} value={qidir} onChange={(e) => { setQidir(e.target.value); setSoni(30); }} placeholder={t('Material yoki ta’minotchi')} aria-label={t('Material yoki ta’minotchi')} />
    <ul className="m-0 list-none p-0">{korinadi.slice(0, soni).map((g) => {
      const n = raqam(f.narx) ?? summadanNarx(raqam(f.summa), g.miqdor);
      const y = rejim ? narxQiymati(n, rejim) : null;
      const kelajak = f.sana > bugunToshkent();
      return <li key={g.kalit} className="border-b border-border py-2">
        <button type="button" className="grid min-h-[48px] w-full grid-cols-[1fr_auto] items-center gap-3 text-left text-[14px]" aria-expanded={ochiq === g.kalit} disabled={!yozaOladi}
          onClick={() => { setOchiq(ochiq === g.kalit ? null : g.kalit); setF({ narx: '', summa: '', raqam: '', sana: '' }); }}>
          <span className="min-w-0 break-words">{g.nomi}<span className="block text-[12px] text-text-dim">{oyNomi(g.oy)} · {g.taminotchi ?? t('ta’minotchi yozilmagan')}</span></span>
          <span className="text-right text-[13px]">{t('{n} ta kirim', { n: g.idlar.length })}<span className="block text-[12px] text-text-dim">{son(g.miqdor)} {g.birligi}</span></span></button>
        {ochiq === g.kalit && <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (y && !kelajak) void yoz(g.idlar.map((id) => ({ ...y, harakat_id: id, moslik: 'tasdiqlangan' })), { hujjat_raqam: f.raqam.trim() || undefined, hujjat_sana: f.sana || undefined }); }}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <label className="text-[12px] text-text-dim">{t('Narx, 1 {b} uchun', { b: g.birligi })}<MoneyInput className={inp} inputMode="decimal" value={f.narx} onValueChange={(v) => setF((s) => ({ ...s, narx: v, summa: '' }))} /></label>
            <label className="text-[12px] text-text-dim">{t('yoki hammasining summasi')}<MoneyInput className={inp} inputMode="decimal" disabled={!g.miqdor} value={f.summa} onValueChange={(v) => setF((s) => ({ ...s, summa: v, narx: '' }))} /></label>
            <label className="text-[12px] text-text-dim">{t('Hujjat raqami (ixtiyoriy)')}<input className={inp} maxLength={100} value={f.raqam} onChange={(e) => setF((s) => ({ ...s, raqam: e.target.value }))} /></label>
            <label className="text-[12px] text-text-dim">{t('Hujjat sanasi (ixtiyoriy)')}<input type="date" className={inp} max={bugunToshkent()} value={f.sana} onChange={(e) => setF((s) => ({ ...s, sana: e.target.value }))} /></label></div>
          <p className="m-0 text-[13px]" role="status">{!rejim ? t('Avval yuqorida narx QQS bilan yoki QQS sizligini tanlang.') : y
            ? t('{n} ta kirimga 1 {b} uchun {narx} yoziladi.', { n: g.idlar.length, b: g.birligi, narx: pul(y.narx) }) + ` ${rejim === 'bilan' ? t('QQS 12% ayirildi.') : rejim === 'siz' ? t('QQS siz.') : t('QQS holati noma’lum deb belgilanadi: faqat shunday narxlar bilan solishtiriladi.')}` : t('Narxni yoki summani yozing.')}</p>
          <button type="submit" className="fz-btn fz-btn--primary min-h-[44px] justify-center sm:self-start" disabled={band || !y || kelajak}>{band && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{t('Narxni saqlash')}</button>
        </form>}</li>;
    })}</ul>
    {korinadi.length > soni && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={() => setSoni(soni + 50)}>{t('Yana ko‘rsatish')} ({korinadi.length - soni})</button>}
  </div>;
}
