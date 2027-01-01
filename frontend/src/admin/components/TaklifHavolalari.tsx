/**
 * Taklif havolalari («Telegram modeli», egasi 2026-10-22): rahbar havola yaratadi (rol, muddat, necha kishi) —
 * odam havolani ochib, tasdiqsiz qo'shiladi. Havola/kod faqat yaratilganda BIR MARTA ko'rsatiladi (bazada xeshi).
 */
import { useEffect, useState } from 'react';
import { Copy, Link2, Loader2, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { ROLE_LABELS } from '../../lib/company-authorization/permission-labels';
import { TAKLIF_ROLLARI, ishJoyiXato, taklifBekor, taklifHavolasi, taklifYarat, takliflar, type Taklif, type TaklifRoli } from '../../api/t2-ish-joyi';

/** Tashqi tashkilot odami ko'pincha shu lavozimlar bilan adashib ichki a'zo qilinadi: u holda begona kompaniya ichida, bo'sh kabinetda qoladi. */
const TASHQI_BOLISHI_MUMKIN: ReadonlySet<TaklifRoli> = new Set(['buyurtmachi', 'pudratchi', 'inspektor', 'loyihachi', 'laborant']);
/** Faqat o'ziga biriktirilgan obyektni ko'radigan lavozimlar (server qoidasi). */
const OBYEKT_BIRIKTIRILADI: ReadonlySet<TaklifRoli> = new Set(['usta', 'brigadir', 'haydovchi', 'inspektor', 'qorovul', 'ishchi']);
/** Yuborishga tayyor matn: odam kim, qayerga va kim sifatida chaqirganini havolani ochmasdan ham biladi. */
export const taklifMatni = (kompaniya: string, rol: TaklifRoli, havola: string): string =>
  `${t('«{nom}» sizni QURAI tizimiga taklif qildi. Lavozimingiz: {rol}.', { nom: kompaniya, rol: t(ROLE_LABELS[rol] ?? rol) })} ${t('Havolani oching, kiring yoki ro‘yxatdan o‘ting va «Qo‘shilish» ni bosing:')} ${havola}`;

const HOLAT: Record<Taklif['holat'], string> = { faol: 'Faol', bekor: 'Bekor qilingan', muddati_otgan: 'Muddati tugagan', toldi: 'Joylar tugagan' };
const MUDDATLAR: ReadonlyArray<readonly [number, string]> = [[24, '1 kun'], [72, '3 kun'], [168, '7 kun'], [720, '30 kun']];

export function TaklifHavolalari({ kompaniyaId, kompaniyaNom = '', isDirector }: { kompaniyaId: number; kompaniyaNom?: string; isDirector: boolean }) {
  const [royxat, setRoyxat] = useState<Taklif[] | null>(null);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [rol, setRol] = useState<TaklifRoli>('pto');
  const [muddat, setMuddat] = useState(72);
  const [soni, setSoni] = useState(1);
  const [yangi, setYangi] = useState<{ havola: string; matn: string } | null>(null);
  const [nusxa, setNusxa] = useState<'havola' | 'matn' | null>(null);

  async function yukla() {
    try { setRoyxat(await takliflar(kompaniyaId)); setXato(''); } catch (e) { setXato(e instanceof Error ? e.message : t('Takliflar o‘qilmadi')); }
  }
  useEffect(() => { if (isDirector) void yukla(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [kompaniyaId, isDirector]);

  if (!isDirector) return null;
  async function yarat() {
    setBand(true); setXato(''); setYangi(null); setNusxa(null);
    const r = await taklifYarat({ kompaniyaId, rol, muddatSoat: muddat, maxSoni: soni });
    setBand(false);
    if (!r.ok || !r.kod) { setXato(ishJoyiXato(r)); return; }
    const havola = taklifHavolasi(r.kod);
    setYangi({ havola, matn: taklifMatni(kompaniyaNom || t('Kompaniya'), rol, havola) });
    void yukla();
  }
  async function bekor(id: number) {
    if (!(await tasdiqSora({ matn: 'Havola bekor qilinsinmi? U orqali endi hech kim qo‘shila olmaydi (qo‘shilganlar qoladi).', xavfli: true }))) return;
    const r = await taklifBekor(kompaniyaId, id);
    if (!r.ok) { setXato(ishJoyiXato(r)); return; }
    void yukla();
  }
  async function nusxala(nima: 'havola' | 'matn') {
    if (!yangi) return;
    try { await navigator.clipboard.writeText(yangi[nima]); setNusxa(nima); } catch { setNusxa(null); }
  }

  return (
    <div className="karta mt-3 space-y-3 p-4">
      <div>
        <h3 className="text-sm font-semibold flex items-center gap-2"><Link2 size={14} /> {t('Taklif havolalari')}</h3>
        <p className="text-xs text-text-dim">{t('Havola yuboring — odam uni ochib, tasdiqsiz shu ish joyiga tanlangan rol bilan qo‘shiladi. Rahbar (boss) va admin havola orqali berilmaydi.')}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-[12px]">
        <label className="grid gap-0.5">{t('Rol')}
          <select className="input h-8" value={rol} onChange={(e) => setRol(e.target.value as TaklifRoli)}>
            {TAKLIF_ROLLARI.map((r) => <option key={r} value={r}>{t(ROLE_LABELS[r] ?? r)}</option>)}
          </select></label>
        <label className="grid gap-0.5">{t('Muddat')}
          <select className="input h-8" value={muddat} onChange={(e) => setMuddat(Number(e.target.value))}>
            {MUDDATLAR.map(([s, n]) => <option key={s} value={s}>{t(n)}</option>)}
          </select></label>
        <label className="grid gap-0.5">{t('Necha kishi')}
          <input className="input h-8 w-20" type="number" min={1} max={500} value={soni} onChange={(e) => setSoni(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} /></label>
        <button type="button" className="tugma tugma-asosiy h-8" disabled={band} onClick={() => void yarat()}>
          {band ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />} {t('Havola yaratish')}</button>
      </div>
      {TASHQI_BOLISHI_MUMKIN.has(rol) && <p className="text-xs text-text-dim" data-testid="taklif-tashqi-izoh">{t('Bu lavozim sizning kompaniyangiz ichidagi odam uchun. Alohida tashkilot bo‘lsa, pastdagi «Tashqi kompaniyani taklif qilish» dan yuboring: u o‘z ish joyida ishlaydi.')}</p>}
      {OBYEKT_BIRIKTIRILADI.has(rol) && <p className="text-xs text-text-dim" data-testid="taklif-obyekt-izoh">{t('Bu lavozim faqat o‘ziga biriktirilgan obyektni ko‘radi. Qo‘shilgandan keyin unga obyekt biriktiring, aks holda ekrani bo‘sh turadi.')}</p>}
      {yangi && <div role="status" className="rounded border border-accent/40 bg-accent/10 p-2 text-[12px]">
        <p className="font-semibold">{t('Havola tayyor — hozir nusxalang, keyin qayta ko‘rsatilmaydi:')}</p>
        <div className="mt-1 flex items-center gap-2">
          <code className="min-w-0 flex-1 break-all">{yangi.havola}</code>
          <button type="button" className="tugma h-7" onClick={() => void nusxala('havola')}><Copy size={12} /> {nusxa === 'havola' ? t('Nusxalandi') : t('Nusxalash')}</button>
        </div>
        <p className="mt-2 text-text-dim" data-testid="taklif-matni">{yangi.matn}</p>
        <button type="button" className="tugma mt-1 h-7" onClick={() => void nusxala('matn')}><Copy size={12} /> {nusxa === 'matn' ? t('Nusxalandi') : t('Xabar matnini nusxalash')}</button>
      </div>}
      {xato && <p role="alert" className="text-[12px] text-rose-300">{xato}</p>}
      {royxat && royxat.length > 0 && <ul className="divide-y divide-border/60 text-[12px]">
        {royxat.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-2 py-1.5">
          <span className="font-medium">{ROLE_LABELS[x.rol] ?? x.rol}</span>
          <span className="text-text-dim">{x.foydalanildi}/{x.max_soni} {t('kishi')}</span>
          <span className="text-text-mute">{t('muddat')}: {new Date(x.muddat).toLocaleString('ru-RU')}</span>
          <span className={x.holat === 'faol' ? 'text-emerald-400' : 'text-text-mute'}>{t(HOLAT[x.holat])}</span>
          {x.holat === 'faol' && <button data-sorovli="" type="button" className="ml-auto text-text-mute hover:text-danger" aria-label={`${t('Bekor qilish')}: #${x.id}`} onClick={() => void bekor(x.id)}><X size={13} /></button>}
        </li>)}
      </ul>}
    </div>
  );
}
