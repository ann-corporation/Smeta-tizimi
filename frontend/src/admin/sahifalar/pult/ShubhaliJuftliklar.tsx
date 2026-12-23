/**
 * Superadmin: «Shubhali juftliklar» — bir odamda ikki akkaunt bo'lishi mumkin bo'lgan juftliklar (docs/BITTA_AKKAUNT.md).
 * Tizim hech kimni o'zi bloklamaydi: bu ro'yxat faqat ko'rsatadi, qarorni superadmin beradi. Birlashtirishdan oldin server SINOV hisobini qaytaradi
 * (nima ko'chadi), tasdiqlangach bajariladi va belgilangan muddat ichida qaytarish mumkin. Telefon niqoblangan, hujjat va qurilma ma'lumoti ko'rsatilmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { GitMerge, Loader2, Undo2, UserCheck } from 'lucide-react';
import { boshqaruvNatija, boshqaruvOqi } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import { matnSora } from '../../../umumiy/ui/Tasdiq';
import { toast } from '../../../umumiy/ui/Toast';
import { sanaFormatla, t } from '../../../i18n/til';

export type AkkauntXulosa = {
  id: number; ism: string | null; yaratildi: string | null; telefon: string | null; telefon_tasdiqlangan?: boolean; usullar?: string[]; oxirgi_kirish?: string | null;
  kompaniya_soni?: number | null; haydovchi?: boolean; baho_ortacha?: number | null; baho_soni?: number | null; superadmin?: boolean;
};
export type ShubhaliJuftlik = { a: AkkauntXulosa; b: AkkauntXulosa; belgilar: string[]; kuch: 'kuchli' | 'orta' };
type Birlashgan = { id: number; asosiy_id: number; asosiy_ism: string | null; ikkinchi_id: number; ikkinchi_ism: string | null; holat: string; yaratildi: string; qaytarish_muddati: string; qaytarish_mumkin: boolean };
type Royxat = { jami: number; qatorlar: ShubhaliJuftlik[]; birlashtirilgan?: Birlashgan[] };
type SinovNatija = {
  azoliklar?: unknown[]; rol_farqi?: { kompaniya_id: number; qoldi: string; yopildi: string }[]; jadvallar?: Record<string, number>; kochmadi?: Record<string, number>; ozini_baholagan?: number; qaytarish_muddati?: string | null;
};

const BELGI: Record<string, string> = {
  telefon_toqnash: 'Ikkinchi akkaunt birinchisining telefonini o‘ziniki deb tasdiqladi',
  telefon_izi: 'Bitta tasdiqlangan telefon ikkala akkauntda bo‘lgan',
  telefon_matn: 'Profilda bir xil telefon yozilgan',
  telegram: 'Bitta Telegram ikkala akkauntga ulangan',
  email: 'Email bir xil',
  guvohnoma: 'Haydovchilik guvohnomasi bir xil',
  mashina: 'Mashina davlat raqami bir xil',
  qurilma_ism: 'Bitta telefon qurilmasi va ismi o‘xshash',
  tarmoq_ism: 'Bitta internetdan ro‘yxatdan o‘tgan va ismi o‘xshash',
};
const USUL: Record<string, string> = { parol: 'Parol', email: 'Email', google: 'Google', telegram: 'Telegram', telefon: 'Telefon' };
const sana = (s: string | null | undefined) => (s ? sanaFormatla(s, { day: '2-digit', month: '2-digit', year: 'numeric' }) : null);
const royxat = <T,>(x: T[] | undefined | null): T[] => (Array.isArray(x) ? x : []);
/** Sinov natijasidagi «jadval.ustun: son» — odam tushunadigan guruhlarga yig'iladi. */
export function kochadiganlar(j: Record<string, number> | undefined): [string, number][] {
  const g: [string, RegExp][] = [['Reyslar va haydovchi profili', /^t2_(yb_(?!baho)|tr_)/], ['Baholar', /baho/], ['Bozor e’lonlari', /^t2_bz_/], ['Obyekt va loyiha ruxsatlari', /_ruxsat\./], ['Vazifa va naryadlar', /topshiriq|naryad/]];
  const n = new Map<string, number>();
  for (const [k, v] of Object.entries(j ?? {})) { const nom = g.find(([, r]) => r.test(k))?.[0] ?? 'Boshqa yozuvlar'; n.set(nom, (n.get(nom) ?? 0) + Number(v)); }
  return [...n.entries()];
}

function Akkaunt({ x, asosiy, tanla, nom, ochiq }: { x: AkkauntXulosa; asosiy: boolean; tanla: () => void; nom: string; ochiq: boolean }) {
  const satr = (yorliq: string, qiymat: string) => <div className="flex justify-between gap-2"><dt className="text-text-dim">{yorliq}</dt><dd className="m-0 min-w-0 text-right">{qiymat}</dd></div>;
  return (
    <label className={`block min-w-0 cursor-pointer rounded-lg border p-3 ${asosiy ? 'border-accent' : 'border-border'}`} data-testid={`akkaunt-${x.id}`}>
      <span className="flex items-start gap-2">
        <input type="radio" name={nom} className="mt-1" checked={asosiy} onChange={tanla} disabled={!ochiq} />
        <span className="min-w-0"><b className="break-words">{x.ism || '—'}</b> <span className="text-text-dim">#{x.id}</span>
          <span className={`block text-[12px] ${asosiy ? 'text-accent' : 'text-text-dim'}`}>{asosiy ? t('Asosiy bo‘lib qoladi') : t('Asosiyga qo‘shiladi')}</span></span>
      </span>
      <dl className="mt-2 mb-0 space-y-0.5 text-[12px]">
        {satr(t('Ochilgan'), sana(x.yaratildi) ?? '—')}
        {satr(t('Oxirgi kirish'), sana(x.oxirgi_kirish) ?? t('noma’lum'))}
        {satr(t('Telefon'), x.telefon ? `${x.telefon} · ${x.telefon_tasdiqlangan ? t('tasdiqlangan') : t('tasdiqlanmagan')}` : t('yo‘q'))}
        {satr(t('Kirish usullari'), royxat(x.usullar).map((u) => t(USUL[u] ?? u)).join(', ') || '—')}
        {satr(t('Kompaniyalar'), x.kompaniya_soni == null ? '—' : String(x.kompaniya_soni))}
        {satr(t('Baho'), x.baho_soni ? `${x.baho_ortacha ?? '—'} ★ (${x.baho_soni})` : t('baholanmagan'))}
      </dl>
    </label>
  );
}

function Juftlik({ q, yangila }: { q: ShubhaliJuftlik; yangila: () => void }) {
  /* Sukutda ESKI akkaunt asosiy: tarixi va bahosi ko'proq bo'lgani odatda shu. */
  const eski = q.b.yaratildi && q.a.yaratildi && q.b.yaratildi < q.a.yaratildi ? q.b.id : q.a.id;
  const [asosiyId, setAsosiyId] = useState(eski);
  const [sinov, setSinov] = useState<{ n: SinovNatija; sabab: string; op: string } | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const ikkinchiId = asosiyId === q.a.id ? q.b.id : q.a.id;
  const superadminBor = !!(q.a.superadmin || q.b.superadmin);
  const kalit = `${q.a.id}-${q.b.id}`;

  const boshqa = async () => {
    const s = await matnSora({ matn: t('Bu ikki akkaunt ikki xil odamniki deb belgilanadi. Yangi belgi chiqmasa, juftlik qayta ko‘rinmaydi.'), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Belgilash') });
    if (!s?.trim()) return;
    setBand(true); setXato('');
    const r = await boshqaruvNatija('akkaunt_boshqa_odam', { a_id: q.a.id, b_id: q.b.id, sabab: s.trim(), operation_id: yangiOperationId() });
    setBand(false);
    if (r.ok) { toast(t('Belgilandi: ikki xil odam'), 'ok'); yangila(); } else setXato(t(r.error));
  };
  const sinab = async () => {
    const s = await matnSora({ matn: t('Avval nima ko‘chishini ko‘rsatamiz, hali hech narsa o‘zgarmaydi. Nega bir odam deb hisoblaysiz?'), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Ko‘rsatish') });
    if (!s?.trim()) return;
    setBand(true); setXato('');
    const r = await boshqaruvNatija<SinovNatija>('akkaunt_birlashtir', { asosiy_id: asosiyId, ikkinchi_id: ikkinchiId, sabab: s.trim(), dry_run: true, operation_id: yangiOperationId() });
    setBand(false);
    if (r.ok) setSinov({ n: r.natija, sabab: s.trim(), op: yangiOperationId() }); else setXato(t(r.error));
  };
  const birlashtir = async () => {
    if (!sinov) return;
    setBand(true); setXato('');
    const r = await boshqaruvNatija('akkaunt_birlashtir', { asosiy_id: asosiyId, ikkinchi_id: ikkinchiId, sabab: sinov.sabab, dry_run: false, operation_id: sinov.op });
    setBand(false);
    if (r.ok) { toast(t('Akkauntlar birlashtirildi'), 'ok'); yangila(); } else setXato(t(r.error));
  };

  const farq = royxat(sinov?.n.rol_farqi), kochmadi = Object.values(sinov?.n.kochmadi ?? {}).reduce((s, x) => s + Number(x), 0);
  return (
    <li className="rounded-xl border border-border p-3 text-sm" data-testid={`juftlik-${kalit}`}>
      <p className="m-0 mb-1 font-semibold">{q.kuch === 'kuchli' ? t('Bir odam bo‘lishi ehtimoli yuqori') : t('Bir odam bo‘lishi mumkin')}</p>
      <ul className="mb-2 list-disc pl-5 text-[13px] text-text-dim">{royxat(q.belgilar).map((b) => <li key={b}>{t(BELGI[b] ?? 'Boshqa belgi')}</li>)}</ul>
      <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:grid-cols-2" disabled={band}>
        <legend className="sr-only">{t('Qaysi akkaunt asosiy bo‘lib qoladi')}</legend>
        {[q.a, q.b].map((x) => <Akkaunt key={x.id} x={x} nom={`asosiy-${kalit}`} asosiy={asosiyId === x.id} ochiq={!sinov} tanla={() => setAsosiyId(x.id)} />)}
      </fieldset>
      {sinov ? (
        <div className="mt-3 rounded-lg border border-accent p-3" role="status" data-testid={`sinov-${kalit}`}>
          <p className="m-0 font-semibold">{t('#{b} akkaunti #{a} ga qo‘shiladi. Hali hech narsa o‘zgarmagan.', { a: asosiyId, b: ikkinchiId })}</p>
          <ul className="my-2 list-disc pl-5 text-[13px]">
            <li>{t('Kompaniya a’zoliklari')}: {royxat(sinov.n.azoliklar).length}</li>
            {kochadiganlar(sinov.n.jadvallar).map(([nom, n]) => <li key={nom}>{t(nom)}: {n}</li>)}
            {farq.map((f) => <li key={f.kompaniya_id}>{t('#{k} kompaniyada ikkalasi ham bor: «{a}» roli qoladi, «{b}» yopiladi', { k: f.kompaniya_id, a: f.qoldi, b: f.yopildi })}</li>)}
            {!!sinov.n.ozini_baholagan && <li>{t('O‘ziga o‘zi qo‘ygan {n} ta baho hisobdan chiqadi', { n: sinov.n.ozini_baholagan })}</li>}
            {kochmadi > 0 && <li>{t('{n} ta yozuv ikkinchi akkauntda qoladi (asosiyda shundayi bor)', { n: kochmadi })}</li>}
          </ul>
          <p className="m-0 mb-2 text-[12px] text-text-dim">{t('Imzolar, hujjat mualliflari va kompaniya tokenlari o‘zgarmaydi.')} {sana(sinov.n.qaytarish_muddati) && t('{s} gacha qaytarish mumkin.', { s: sana(sinov.n.qaytarish_muddati) as string })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void birlashtir()}>{band && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}{t('Birlashtirishni tasdiqlash')}</button>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" disabled={band} onClick={() => setSinov(null)}>{t('Bekor qilish')}</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || superadminBor} onClick={() => void sinab()}><GitMerge size={14} aria-hidden="true" />{t('Bir odam — birlashtirish')}</button>
          <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" disabled={band} onClick={() => void boshqa()}><UserCheck size={14} aria-hidden="true" />{t('Boshqa odam — belgilash')}</button>
          {superadminBor && <p className="m-0 basis-full text-[12px] text-text-dim">{t('Platforma superadmini akkaunti birlashtirilmaydi.')}</p>}
        </div>
      )}
      {xato && <p role="alert" className="mb-0 mt-2 text-danger">{xato}</p>}
    </li>
  );
}

export function ShubhaliJuftliklar() {
  const [d, setD] = useState<Royxat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yoq, setYoq] = useState(false);
  const yukla = useCallback(async () => {
    const r = await boshqaruvOqi<Royxat>('akkaunt_juftlik');
    if (r.ok) { setD(r.natija); setXato(null); setYoq(false); } else if (r.code === 'FUNKSIYA_YOQ') setYoq(true); else setXato(r.error);
  }, []);
  useEffect(() => { void yukla(); }, [yukla]);

  const qaytar = async (b: Birlashgan) => {
    const s = await matnSora({ matn: t('#{b} akkaunti yana alohida bo‘ladi. Birlashtirishdan keyin o‘zgargan yozuvlarga tegilmaydi.', { b: b.ikkinchi_id }), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Qaytarish') });
    if (!s?.trim()) return;
    const r = await boshqaruvNatija('akkaunt_birlashtir_qaytar', { birlashtirish_id: b.id, sabab: s.trim(), operation_id: yangiOperationId() });
    toast(r.ok ? t('Akkauntlar yana ajratildi') : t(r.error), r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };

  const birlashgan = royxat(d?.birlashtirilgan);
  return (
    <section className="space-y-3" data-testid="shubhali-juftliklar" aria-label={t('Shubhali juftliklar')}>
      <h3 className="m-0 text-[14px] font-semibold">{t('Shubhali juftliklar')}{d ? ` · ${d.jami}` : ''}</h3>
      <p className="m-0 text-[13px] text-text-dim">{t('Bir odamda ikki akkaunt bo‘lishi mumkin. Tizim hech kimni o‘zi bloklamaydi, qaror sizniki. Bitta telefondan bir necha ishchi kirishi shubha hisoblanmaydi.')}</p>
      {yoq && <p className="m-0 text-sm text-text-dim" data-testid="juftlik-yoq">{t('Bu tekshiruv serverda hali yoqilmagan.')}</p>}
      {xato && <p className="m-0 text-sm text-danger" role="alert">{t(xato)}</p>}
      {!d && !xato && !yoq && <p className="m-0 text-sm text-text-dim"><Loader2 size={14} className="inline animate-spin" aria-hidden="true" /> {t('Yuklanmoqda…')}</p>}
      {d && d.qatorlar.length === 0 && <p className="m-0 text-sm text-text-dim">{t('Shubhali juftlik topilmadi')}</p>}
      {d && d.qatorlar.length > 0 && <ul className="m-0 list-none space-y-3 p-0">{d.qatorlar.map((q) => <Juftlik key={`${q.a.id}-${q.b.id}`} q={q} yangila={() => void yukla()} />)}</ul>}
      {birlashgan.length > 0 && (
        <div className="rounded-xl border border-border p-3 text-sm">
          <h4 className="m-0 mb-2 text-sm font-semibold">{t('Birlashtirilgan akkauntlar')}</h4>
          <ul className="m-0 list-none space-y-2 p-0">
            {birlashgan.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2" data-testid={`birlashgan-${b.id}`}>
                <span className="min-w-0">{b.ikkinchi_ism || '—'} #{b.ikkinchi_id} → {b.asosiy_ism || '—'} #{b.asosiy_id} <span className="text-text-dim">· {sana(b.yaratildi)}</span></span>
                {b.qaytarish_mumkin ? <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => void qaytar(b)}><Undo2 size={14} aria-hidden="true" />{t('Qaytarish')}</button>
                  : <span className="text-[12px] text-text-dim">{b.holat === 'qaytarildi' ? t('Qaytarilgan') : t('Qaytarish muddati tugagan')}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
