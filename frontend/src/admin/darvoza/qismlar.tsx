/** Darvoza ekranlarining umumiy bo'laklari: katta tugma, rasm olish, kun tasmasi, yozuvlar lentasi, ichkaridagilar rasmi. */
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, Ban, Camera, CloudOff, Footprints, LogIn, LogOut, PackageCheck, PencilLine, Truck, User, Users, type LucideIcon } from 'lucide-react';
import { fotoManzili, fotoYukla, darvozaXato } from '../../api/t2-darvoza';
import { yangiOperationId } from '../../api/supabase';
import { fotoSiq } from '../../lib/usta/foto-siq';
import { soat, tasmaOrni, xavfliTur, yozuvMazmuni, YOZUV_NOMI } from '../../lib/darvoza/mantiq';
import type { DvYozuv, Ichkarida, YozuvTuri } from '../../lib/darvoza/tur';
import { t } from '../../i18n/til';
import type { Foto } from './useDarvoza';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';

export const Katta = ({ className = '', asosiy, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { asosiy?: boolean }) =>
  <button type="button" data-asosiy={asosiy || undefined} {...p} className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border px-3 text-[16px] font-semibold active:scale-[0.99] disabled:opacity-50 ${asosiy ? 'border-transparent bg-accent text-[var(--on-accent)]' : 'border-border bg-surface text-text'} ${className}`} />;

export const Blok = ({ nom, children, yon }: { nom: string; children: ReactNode; yon?: ReactNode }) => (
  <section aria-label={nom} className="flex flex-col gap-2">
    <div className="flex items-center justify-between gap-2"><h2 className="m-0 text-[15px] font-bold text-text">{nom}</h2>{yon}</div>
    {children}
  </section>
);

/** Kamera: rasm siqiladi va odam yozib turgan paytda yuklab qo'yiladi; aloqa bo'lmasa navbat o'zi yuboradi. */
export function FotoTugma({ kompaniyaId, foto, onFoto }: { kompaniyaId: number; foto: Foto | null; onFoto: (f: Foto | null) => void }) {
  const [url, setUrl] = useState('');
  const [xato, setXato] = useState('');
  useEffect(() => {
    if (!foto) { setUrl(''); return; }
    const u = URL.createObjectURL(foto.blob); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [foto]);
  const tanlandi = async (f: File | undefined) => {
    if (!f) return;
    setXato('');
    const yangi: Foto = { blob: await fotoSiq(f), operationId: yangiOperationId(), kalit: null };
    onFoto(yangi);
    const r = await fotoYukla(kompaniyaId, yangi.blob, yangi.operationId);
    if (r.ok) onFoto({ ...yangi, kalit: { r2Kalit: r.r2Kalit, sha256: r.sha256 } });
    else if (r.code === 'TUR_NOTOGRI' || r.code === 'HAJM_NOTOGRI') { setXato(t(darvozaXato(r.code))); onFoto(null); }
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface text-[16px] font-semibold text-text focus-within:outline focus-within:outline-2 focus-within:outline-accent">
        <Camera size={22} aria-hidden="true" />{foto ? t('Rasmni qayta olish') : t('Rasmga olish')}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void tanlandi(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}
      {url && <img src={url} alt={t('Olingan rasm')} className="max-h-44 w-full rounded-[var(--radius-md)] object-cover" />}
    </div>
  );
}

const BELGI: Readonly<Record<YozuvTuri, LucideIcon>> = {
  mashina_kirdi: LogIn, mashina_chiqdi: LogOut, mehmon_kirdi: LogIn, mehmon_chiqdi: LogOut, ishchi_sanoq: Users, material_chiqdi: PackageCheck, material_toxtatildi: Ban, aylanma: Footprints, hodisa: AlertTriangle, tuzatish: PencilLine,
};
const RANG = (y: DvYozuv): string => (xavfliTur(y.tur) ? 'bg-[var(--danger-soft)] text-danger' : y.tur === 'aylanma' ? 'bg-surface-2 text-text-dim' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]');

/** Kun tasmasi: 0-24 soat chizig'ida har yozuv bitta nuqta; xavf — katta va qizil. Bitta qarashda kun ko'rinadi. */
export function KunTasmasi({ yozuvlar }: { yozuvlar: readonly DvYozuv[] }) {
  const q = yozuvlar.filter((y) => y.tuzatildi == null && y.tur !== 'tuzatish');
  const qator = [
    { nom: t('Kirdi'), f: (y: DvYozuv) => y.tur === 'mashina_kirdi' || y.tur === 'mehmon_kirdi', c: 'bg-accent' },
    { nom: t('Chiqdi'), f: (y: DvYozuv) => y.tur === 'mashina_chiqdi' || y.tur === 'mehmon_chiqdi' || y.tur === 'material_chiqdi', c: 'bg-text-mute' },
    { nom: t('Aylanish'), f: (y: DvYozuv) => y.tur === 'aylanma', c: 'bg-ok' },
    { nom: t('Xavf'), f: (y: DvYozuv) => xavfliTur(y.tur), c: 'bg-danger' },
  ];
  return (
    <div className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-3" data-testid="kun-tasmasi" role="img"
      aria-label={qator.map((r) => `${r.nom}: ${q.filter(r.f).length}`).join(', ')}>
      {qator.map((r) => (
        <div key={r.nom} className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-[12px] text-text-dim">{r.nom}</span>
          <div className="relative h-5 flex-1 rounded-full bg-surface-2">
            {q.filter(r.f).map((y) => <span key={y.operationId} title={`${soat(y.vaqt)} ${t(YOZUV_NOMI[y.tur])}`} className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-surface ${r.c}`} style={{ left: `${Math.min(98, Math.max(2, tasmaOrni(y.vaqt)))}%` }} />)}
          </div>
        </div>
      ))}
      <div className="flex justify-between pl-[72px] text-[11px] text-text-mute" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
    </div>
  );
}

/** Hozir ichkarida: har mashina/odam bitta katak. `onTanla` berilsa — bosib chiqariladi. */
export function IchkaridaRasmi({ royxat, onTanla }: { royxat: readonly Ichkarida[]; onTanla?: (i: Ichkarida) => void }) {
  if (!royxat.length) return <p className="m-0 text-[14px] text-text-dim">{t('Ichkarida begona mashina ham, mehmon ham yo‘q.')}</p>;
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-2 p-0">
      {royxat.map((i) => {
        const Belgi = i.tur === 'mashina_kirdi' ? Truck : User; const nom = i.raqam ?? i.ism ?? t('Noma‘lum');
        const ich = <><Belgi size={26} aria-hidden="true" className="shrink-0 text-[var(--accent-text)]" /><span className="min-w-0 flex-1 text-left"><span className="block truncate text-[15px] font-semibold text-text">{nom}</span><span className="block text-[12px] text-text-dim">{t('{s} dan beri', { s: soat(i.vaqt) })}</span></span></>;
        return <li key={i.operationId}>{onTanla
          ? <button type="button" onClick={() => onTanla(i)} aria-label={t('{nom} chiqdi', { nom })} className="flex min-h-[64px] w-full items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-3 active:scale-[0.99]">{ich}</button>
          : <div className="flex min-h-[56px] items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-3">{ich}</div>}</li>;
      })}
    </ul>
  );
}

/** Yozuvlar lentasi. Yozuv o'chirilmaydi: tuzatilgani ustidan chizilib, sababi yonida turadi. */
export function Lenta({ yozuvlar, kompaniyaId, onTuzat, kimBilan }: { yozuvlar: readonly DvYozuv[]; kompaniyaId: number; onTuzat?: (y: DvYozuv) => void; kimBilan?: boolean }) {
  const [rasm, setRasm] = useState<number | null>(null);
  const k = yozuvlar.filter((y) => y.tur !== 'tuzatish');
  if (!k.length) return <p className="m-0 text-[14px] text-text-dim">{t('Hali yozuv yo‘q.')}</p>;
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0" data-testid="darvoza-lenta">
      {k.map((y) => {
        const Belgi = BELGI[y.tur]; const m = yozuvMazmuni(y, t);
        return (
          <li key={y.operationId} className="flex flex-col gap-2 rounded-[var(--radius-md)] px-1 py-2">
            <div className="flex items-center gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${RANG(y)}`} aria-hidden="true"><Belgi size={18} /></span>
              <div className="min-w-0 flex-1">
                <div className={`text-[15px] font-semibold text-text ${y.tuzatildi != null ? 'line-through opacity-60' : ''}`}>{t(YOZUV_NOMI[y.tur])}{m && <span className="font-normal text-text-dim"> · {m}</span>}</div>
                <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-text-mute">
                  <span className="num">{soat(y.vaqt)}</span>{kimBilan && y.kim && <span>{y.kim}</span>}
                  {y.telefonda && <span className="flex items-center gap-1 text-warn"><CloudOff size={12} aria-hidden="true" />{t('telefonda, yuborilmagan')}</span>}
                  {y.tuzatildi != null && <span>{t('Tuzatildi: {sabab}', { sabab: y.tuzatildi })}</span>}
                </div>
              </div>
              {y.foto && y.id != null && <button type="button" aria-expanded={rasm === y.id} onClick={() => setRasm(rasm === y.id ? null : y.id)} aria-label={t('Rasmni ko‘rish')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] border border-border bg-surface"><Camera size={18} /></button>}
              {onTuzat && y.meniki && !y.telefonda && y.tuzatildi == null && <button type="button" onClick={() => onTuzat(y)} aria-label={t('Xato yozilgan: tuzatish')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] text-text-mute"><PencilLine size={17} /></button>}
            </div>
            {rasm != null && rasm === y.id && <KorishHavola url={fotoManzili(kompaniyaId, y.id)} nom={`${t(YOZUV_NOMI[y.tur])}.jpg`}><img src={fotoManzili(kompaniyaId, y.id)} alt={t(YOZUV_NOMI[y.tur])} loading="lazy" className="max-h-72 w-full rounded-[var(--radius-md)] object-contain" /></KorishHavola>}
          </li>
        );
      })}
    </ol>
  );
}
