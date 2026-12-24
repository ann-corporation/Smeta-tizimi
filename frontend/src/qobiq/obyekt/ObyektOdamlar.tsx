/**
 * OBYEKTGA ODAM BIRIKTIRISH (prorab/direktor uchun oddiy oyna): tugma -> odamni bosish = biriktirildi (2 bosish).
 * Ma'lumot va yozuv mindmap bilan BIR XIL: `t2_mindmap_grafi_v4` (odamlar + masul_obyekt) va `t2_mindmap_masul_v1`.
 * Huquq ham o'sha (`mindmapMasulRuxsati`); huquqi yo'q prorab/PTO faqat ko'radi. Rol - a'zoning kompaniyadagi roli (obyektga alohida rol yo'q).
 * So'rov faqat oyna ochilganda.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, UserPlus, Users, X } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { sbMindmapGrafOl, sbMindmapMasul, type MindmapGraf } from '../../api/t2-mindmap';
import { mindmapMasulRuxsati } from '../../lib/mindmap-ruxsat';
import { rolNomi } from '../../components/mindmap/jamoa-nomlar';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { kodTeng } from '../../i18n/lotin-kirill';
import { t } from '../../i18n/til';
import { ObyektUstalar } from './ObyektUstalar';

const DALA = ['usta', 'brigadir', 'haydovchi'];

export type ObyektOdam = { id: number; nom: string; rol: string; biriktirilgan: boolean };

/** Grafdan shu obyekt uchun odamlar ro'yxati. `null` - server odamlarni yubormagan (eski funksiya yoki bo'sh javob). */
export function obyektOdamlari(graf: MindmapGraf, obyektId: number): ObyektOdam[] | null {
  const bor = new Set(graf.bogichlar.filter((b) => b.tur === 'masul_obyekt' && b.maqsad === `obyekt:${obyektId}`).map((b) => b.manba));
  const odamlar = graf.tugunlar.filter((x) => x.tur === 'foydalanuvchi').map((x) => ({
    id: Number(x.id.split(':')[1]), nom: x.nom, rol: String(x.meta?.rol ?? ''), biriktirilgan: bor.has(x.id),
  })).filter((x) => Number.isSafeInteger(x.id) && x.id > 0);
  return odamlar.length ? odamlar.sort((a, b) => Number(!DALA.includes(a.rol)) - Number(!DALA.includes(b.rol)) || a.nom.localeCompare(b.nom)) : null;
}

const harflar = (nom: string) => nom.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join('');
const Aylana = ({ nom, dala }: { nom: string; dala: boolean }) => (
  <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[14px] font-semibold ${dala ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'bg-surface-2 text-text-dim'}`}>{harflar(nom)}</span>
);

function Oyna({ kid, oid, obyektNom, mumkin, yop }: { kid: number; oid: number; obyektNom: string; mumkin: boolean; yop: () => void }) {
  const [qidiruv, setQidiruv] = useState('');
  const [hammasi, setHammasi] = useState(false);
  const [band, setBand] = useState<number | null>(null);
  const [xato, setXato] = useState('');
  const graf = useQuery({
    queryKey: ['qobiq-obyekt', 'odamlar', kid], staleTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await sbMindmapGrafOl(kid); if (!r.ok) throw new Error(r.error); return r.graf; },
  });
  const odamlar = graf.data ? obyektOdamlari(graf.data, oid) : null;
  const biriktirilgan = odamlar?.filter((o) => o.biriktirilgan) ?? [];
  const q = qidiruv.trim().toLowerCase();
  const nomzodlar = (odamlar ?? []).filter((o) => !o.biriktirilgan && (q ? kodTeng(o.nom, q) || o.nom.toLowerCase().includes(q) : hammasi || DALA.includes(o.rol)));
  const yashirin = (odamlar ?? []).filter((o) => !o.biriktirilgan && !DALA.includes(o.rol)).length;

  const saqla = async (o: ObyektOdam, ruxsat: 'write' | null) => {
    if (ruxsat === null && !(await tasdiqSora({ matn: t('{nom} shu obyektdan chiqarilsinmi?', { nom: o.nom }), tasdiqMatni: 'Chiqarish', xavfli: true }))) return;
    setBand(o.id); setXato('');
    const r = await sbMindmapMasul(kid, { obyektId: oid, foydalanuvchiId: o.id, ruxsat });
    if (!r.ok) setXato(r.error || t('Saqlanmadi'));
    else { await graf.refetch(); setQidiruv(''); }
    setBand(null);
  };

  return (
    <ModalOyna sarlavha="Obyektdagi odamlar" ikon={<Users size={18} aria-hidden="true" />} yop={yop} kenglik={480}>
      <div className="flex flex-col gap-3" data-testid="obyekt-odam-oyna">
        <p className="m-0 truncate text-[13px] text-text-dim">{obyektNom}</p>
        {graf.isPending && <p role="status" className="m-0 text-[14px] text-text-dim">{t('Yuklanmoqda…')}</p>}
        {graf.isError && <p role="alert" className="m-0 text-[14px] text-warn">{t('Odamlar ro‘yxati ochilmadi.')} <button type="button" className="underline" onClick={() => { void graf.refetch(); }}>{t('Qayta urinish')}</button></p>}
        {graf.data && !odamlar && <p role="alert" data-testid="odam-yoq" className="m-0 text-[14px] text-warn">{t('Server odamlar ro‘yxatini yubormadi.')}</p>}
        {odamlar && (
          <>
            {biriktirilgan.length === 0 && <p className="m-0 rounded-[var(--radius-md)] border border-dashed border-border p-3 text-[14px] text-warn">{t('Bu obyektda hali hech kim yo‘q.')}</p>}
            <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="odam-biriktirilgan">
              {biriktirilgan.map((o) => (
                <li key={o.id} className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--accent)] bg-[var(--accent-soft)] p-2">
                  <Aylana nom={o.nom} dala={DALA.includes(o.rol)} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-text">{o.nom}</span><span className="block text-[12px] text-text-dim">{rolNomi(o.rol)}</span></span>
                  {mumkin && <button type="button" disabled={band != null} onClick={() => void saqla(o, null)} aria-label={t('{nom}ni chiqarish', { nom: o.nom })} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2"><X size={18} aria-hidden="true" /></button>}
                </li>
              ))}
            </ul>
            {!mumkin && <p data-testid="odam-faqat-korish" className="m-0 text-[13px] text-text-dim">{t('Biriktirishni direktor yoki administrator qiladi.')}</p>}
            {mumkin && (
              <>
                <input type="search" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Ism bo‘yicha qidiring')} aria-label={t('Ism bo‘yicha qidiring')} className="input h-11 w-full px-3 text-[16px]" />
                <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="odam-nomzodlar">
                  {nomzodlar.map((o) => (
                    <li key={o.id}>
                      <button type="button" disabled={band != null} onClick={() => void saqla(o, 'write')} className="flex min-h-[56px] w-full items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-2 text-left hover:bg-surface-2 disabled:opacity-60">
                        <Aylana nom={o.nom} dala={DALA.includes(o.rol)} />
                        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-text">{o.nom}</span><span className="block text-[12px] text-text-dim">{rolNomi(o.rol)}</span></span>
                        <Plus size={20} aria-hidden="true" className="text-accent" />
                      </button>
                    </li>
                  ))}
                </ul>
                {nomzodlar.length === 0 && <p className="m-0 text-[14px] text-text-dim">{q ? t('Bunday odam topilmadi.') : t('Bo‘sh usta, brigadir yoki haydovchi yo‘q.')}</p>}
                {!q && yashirin > 0 && <button type="button" className="fz-btn fz-btn--sm self-start" aria-expanded={hammasi} onClick={() => setHammasi((x) => !x)}>{hammasi ? t('Faqat ustalar va haydovchilar') : t('Boshqa xodimlar ham')}</button>}
                {(hammasi || q) && yashirin > 0 && <p className="m-0 text-[12px] text-text-mute">{t('Diqqat: ofis xodimiga birinchi biriktirish uning ko‘rinishini faqat biriktirilgan obyektlar bilan cheklaydi.')}</p>}
              </>
            )}
            {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}
          </>
        )}
      </div>
    </ModalOyna>
  );
}

/** Obyekt sarlavhasidagi tugma. Huquqi yo'q va prorab/PTO bo'lmagan odamga ko'rinmaydi. */
export function ObyektOdamTugmasi({ oid, obyektNom }: { oid: number; obyektNom: string }) {
  const k = useKompaniya();
  const [ochiq, setOchiq] = useState(false);
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  if (kid == null) return null;
  const mumkin = mindmapMasulRuxsati({ superadmin: k.superadmin, joriy: k.joriy, kompaniyaId: kid });
  if (!mumkin && !['prorab', 'pto'].includes(String(k.joriy?.rol ?? ''))) return null;
  // Dala rahbari: faqat ustalar, faqat o'zi biriktirilgan obyekt — serverda tekshiriladi (t2_obyekt_ustalar_v1).
  const prorab = !mumkin && ['object.write', 'hr.tabel.write'].every((x) => k.joriy?.permissions?.includes(x));
  const nom = mumkin || prorab ? t('Odam biriktirish') : t('Obyektdagi odamlar');
  return (
    <>
      <button type="button" data-testid="obyekt-odam-tugma" aria-label={nom} onClick={() => setOchiq(true)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[14px] font-semibold hover:bg-surface-2">
        {mumkin || prorab ? <UserPlus size={16} aria-hidden="true" /> : <Users size={16} aria-hidden="true" />}
        <span className="hidden sm:inline">{nom}</span>
        <span className="sm:hidden">{t('Odamlar')}</span>
      </button>
      {ochiq && prorab && <ObyektUstalar kid={kid} oid={oid} obyektNom={obyektNom} yop={() => setOchiq(false)} />}
      {ochiq && !prorab && <Oyna kid={kid} oid={oid} obyektNom={obyektNom} mumkin={mumkin} yop={() => setOchiq(false)} />}
    </>
  );
}
