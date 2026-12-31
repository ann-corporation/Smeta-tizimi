/**
 * Yaroqsiz molni yetkazuvchiga qaytarish: forma (rad etilgan partiyadan) va dalolatnomalar ro'yxati. Miqdor, material va kirim sanasi nazorat yozuvidan olinadi —
 * qayta so'ralmaydi. Server hali yangilanmagan bo'lsa eski yo'l qoladi (faqat karantin yechiladi) va qoldiq kamaymasligi aytiladi.
 */
import { useRef, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { yangiOperationId } from '../../api/supabase';
import { kirishNazoratYop } from '../../api/t2-sifat';
import { TALABLAR, yetkazuvchigaQaytar, type Qaytarish, type QaytarishForma as Forma, type Talab } from '../../api/t2-qaytarish';
import type { NazoratYozuv } from '../../lib/quruvchi/sifat';
import { qaytarishRadMatni } from '../../lib/qaytarish';
import { qaytarishRaqami, qaytarishVaragi } from '../../lib/maydon-bugun/qaytarish-hujjat';

const inp = 'mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]';
const lbl = 'block text-[12px] text-text-dim';
const son = (x: number | null): string => (x == null ? '—' : raqamFormatla(x, { maximumFractionDigits: 3 }));
const TALAB_NOMI: Readonly<Record<Talab, string>> = { almashtirish: 'Yaroqlisiga almashtirib bersin', pul: 'Pulini qaytarsin', kelishiladi: 'Keyin kelishiladi' };
const sana = (s: string): string => s.slice(0, 10).split('-').reverse().join('.');

export function QaytarishForma({ kompaniyaId, n, onYozildi, onYop }: { kompaniyaId: number; n: NazoratYozuv; onYozildi: () => void; onYop: () => void }) {
  const [f, setF] = useState<Forma>({ talab: 'almashtirish', sana: bugunToshkent(), sabab: n.izoh ?? '', yetkazuvchi: n.yetkazuvchi ?? '', yukXati: n.yetkazuvchiHujjat ?? '', topshirdi: '', qabul: '' });
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null); const [yoq, setYoq] = useState(false);
  const op = useRef<{ yuk: string; id: string } | null>(null);
  const ozgar = (k: keyof Forma, v: string) => { setXato(null); setF((s) => ({ ...s, [k]: v })); };
  const kam = f.yetkazuvchi.trim().length < 1 ? 'Yetkazuvchi nomini yozing: kirimda u ko‘rsatilmagan.' : f.sabab.trim().length < 3 ? 'Qaytarish sababini yozing (kamida 3 belgi).' : null;
  const yubor = async () => {
    if (band) return;
    if (kam) { setXato(t(kam)); return; }
    // Bir xil ma'lumot qayta yuborilsa — o'sha raqam (ikkinchi dalolatnoma chiqmaydi); o'zgarsa — yangi.
    const yuk = JSON.stringify(f); if (op.current?.yuk !== yuk) op.current = { yuk, id: yangiOperationId() };
    setBand(true); setXato(null);
    try {
      const r = await yetkazuvchigaQaytar({ kompaniyaId, nazoratId: n.id, forma: f, operationId: op.current.id });
      if (!r.ok) { if (r.code === 'FUNKSIYA_YOQ') setYoq(true); else setXato(qaytarishRadMatni(r)); return; }
      toast(t('{raqam} dalolatnomasi tuzildi: {n} {b} ombor qoldig‘idan chiqdi.', { raqam: qaytarishRaqami(r.raqam), n: son(r.miqdor), b: r.birligi })
        + (r.aslOy ? ' ' + t('Kirim oyi ({oy}) yopilgan: qaytarish shu dalolatnoma sanasiga yozildi.', { oy: r.aslOy }) : ''), 'ok');
      onYozildi();
    } finally { setBand(false); }
  };
  const faqatBelgi = async () => {
    if (band || f.sabab.trim().length < 3) return;
    setBand(true);
    try {
      const r = await kirishNazoratYop({ kompaniyaId, nazoratId: n.id, amal: 'qaytarildi', sabab: f.sabab.trim() });
      if (!r.ok) { setXato(t(r.xato)); return; }
      toast(t('Qaytarildi — karantin yechildi.'), 'ok'); onYozildi();
    } finally { setBand(false); }
  };
  const qolgan = n.miqdor != null && n.radMiqdor != null && n.miqdor > n.radMiqdor;
  if (yoq) return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-border p-2" role="status">
      <div className="text-[13px]">{t('Qaytarish dalolatnomasi serverda hali yoqilmagan. Hozircha faqat karantinni yechish mumkin: ombor qoldig‘i kamaymaydi, uni omborchi alohida tuzatadi.')}</div>
      {xato && <div className="text-[12px] text-danger" role="alert">{xato}</div>}
      <div className="flex gap-2">{n.holat === 'faol' && <button type="button" className="fz-btn min-h-[44px] flex-1" disabled={band} onClick={() => void faqatBelgi()}>{t('Faqat karantinni yechish')}</button>}
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button></div>
    </div>
  );
  return (
    <form className="mt-2 flex w-full flex-col gap-2 rounded border border-border p-2" data-testid="qaytarish-forma" onSubmit={(e) => { e.preventDefault(); void yubor(); }}>
      <div className="text-[13px]"><b>{t('Yetkazuvchiga qaytarish')}: {son(n.radMiqdor)} {n.birligi ?? ''}</b></div>
      <div className="text-[12px] text-text-dim">{qolgan
        ? t('Bu miqdor ombor qoldig‘idan va xarid to‘lovidan chiqadi, qolgani omborda qoladi. Dalolatnomani keyin o‘zgartirib bo‘lmaydi.')
        : t('Kirimning hammasi ombor qoldig‘idan chiqadi, xaridi bekor bo‘ladi. Dalolatnomani keyin o‘zgartirib bo‘lmaydi.')}</div>
      <fieldset className="flex flex-col gap-1"><legend className={lbl}>{t('Yetkazuvchidan nima talab qilasiz?')}</legend>
        {TALABLAR.map((x) => <label key={x} className="flex min-h-[40px] items-center gap-2 text-[14px]"><input type="radio" name={`talab-${n.id}`} checked={f.talab === x} onChange={() => ozgar('talab', x)} />{t(TALAB_NOMI[x])}</label>)}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={`${lbl} sm:col-span-2`}>{t('Sababi')}<input className={inp} value={f.sabab} maxLength={1000} onChange={(e) => ozgar('sabab', e.target.value)} /></label>
        <label className={lbl}>{t('Yetkazuvchi')}<input className={inp} value={f.yetkazuvchi} maxLength={200} onChange={(e) => ozgar('yetkazuvchi', e.target.value)} /></label>
        <label className={lbl}>{t('Yuk xati (nakladnoy, ТТН)')}<input className={inp} value={f.yukXati} maxLength={200} onChange={(e) => ozgar('yukXati', e.target.value)} /></label>
        <label className={lbl}>{t('Kim topshirdi (F.I.Sh.)')}<input className={inp} value={f.topshirdi} maxLength={200} onChange={(e) => ozgar('topshirdi', e.target.value)} /></label>
        <label className={lbl}>{t('Yetkazuvchidan kim oldi (F.I.Sh.)')}<input className={inp} value={f.qabul} maxLength={200} onChange={(e) => ozgar('qabul', e.target.value)} /></label>
        <label className={lbl}>{t('Sana')}<input type="date" className={inp} value={f.sana} min={n.kirimSana} max={bugunToshkent()} onChange={(e) => e.target.value && ozgar('sana', e.target.value)} /></label>
      </div>
      {xato && <div className="text-[12px] text-danger" role="alert">{xato}</div>}
      <div className="flex gap-2">
        <button type="submit" className="fz-btn fz-btn--primary min-h-[44px] flex-1" disabled={band}>{band ? t('Saqlanmoqda…') : t('Dalolatnoma tuzish')}</button>
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button>
      </div>
    </form>
  );
}

export function QaytarishRoyxati({ qaytarishlar, obyektNom }: { qaytarishlar: readonly Qaytarish[]; obyektNom: string }) {
  const { joriy } = useKompaniya();
  const [akt, setAkt] = useState<Qaytarish | null>(null);
  if (!qaytarishlar.length) return null;
  return (
    <section className="mb-2 rounded border border-border p-2" aria-label={t('Qaytarish dalolatnomalari')} data-testid="qaytarish-royxati">
      <div className="text-[13px] font-medium">{t('Qaytarish dalolatnomalari')}: {qaytarishlar.length}</div>
      <ul className="mt-1 flex flex-col">{qaytarishlar.map((q) => (
        <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-1.5 text-[13px]">
          <span className="min-w-0"><b>{qaytarishRaqami(q.raqam)}</b> · {sana(q.sana)} · {q.nomi} — {son(q.miqdor)} {q.birligi}<span className="block text-[12px] text-text-mute">{q.yetkazuvchi} · {t(TALAB_NOMI[q.talab])}{q.aslOyYopiq ? ` · ${t('kirim oyi yopilgan, qaytarish shu sanada hisobda')}` : ''}{q.tolangan ? ` · ${t('xarid to‘langan edi')}` : ''}</span></span>
          <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" onClick={() => setAkt(q)}>{t('Dalolatnomani ko‘rish')}</button>
        </li>
      ))}</ul>
      {akt && <BepulKorish bytes={qaytarishVaragi(akt, { tashkilot: joriy?.nom ?? null, obyekt: obyektNom })} sarlavha={`${t('Qaytarish dalolatnomasi')} ${qaytarishRaqami(akt.raqam)}`} onClose={() => setAkt(null)} />}
    </section>
  );
}
