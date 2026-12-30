/**
 * «Dala odamlari qaysi obyektda» - Kompaniya > A'zolar: usta, brigadir, haydovchi, ishchi, qorovul... Biriktirilmaganlari tepada (ular tizimda hech narsa
 * ko'rmaydi), obyektni tanlash = biriktirildi. Ma'lumot, yozuv va huquq obyekt oynasi bilan BIR XIL (ObyektOdamlar: t2_mindmap_masul_v1).
 * Og'ir graf faqat ochilganda o'qiladi.
 */
import { useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { sbMindmapMasul, type MindmapGraf } from '../../api/t2-mindmap';
import { rolNomi } from '../../components/mindmap/jamoa-nomlar';
import { dalaRolimi } from '../../lib/usta/dala-rol';
import { mindmapMasulRuxsati } from '../../lib/mindmap-ruxsat';
import { useOdamGrafi } from '../../qobiq/obyekt/ObyektOdamlar';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { t } from '../../i18n/til';

const raqam = (id: string) => Number(id.split(':')[1]);
export type DalaOdami = { id: number; nom: string; rol: string; obyektlar: Array<{ id: number; nom: string }> };
/** Grafdan dala odamlari va obyektlari; obyektsizlar birinchi. */
export function dalaOdamlari(graf: MindmapGraf): { odamlar: DalaOdami[]; obyektlar: Array<{ id: number; nom: string }> } {
  const obyektlar = graf.tugunlar.filter((x) => x.tur === 'obyekt').map((x) => ({ id: raqam(x.id), nom: x.nom }));
  const nom = new Map(obyektlar.map((o) => [`obyekt:${o.id}`, o]));
  const odamlar = graf.tugunlar.filter((x) => x.tur === 'foydalanuvchi' && dalaRolimi(String(x.meta?.rol ?? ''))).map((x) => ({
    id: raqam(x.id), nom: x.nom, rol: String(x.meta?.rol), obyektlar: graf.bogichlar.filter((b) => b.tur === 'masul_obyekt' && b.manba === x.id).flatMap((b) => { const o = nom.get(b.maqsad); return o ? [o] : []; }),
  }));
  return { obyektlar, odamlar: odamlar.sort((a, b) => Number(a.obyektlar.length > 0) - Number(b.obyektlar.length > 0) || a.nom.localeCompare(b.nom)) };
}

function Royxat({ kid }: { kid: number }) {
  const graf = useOdamGrafi(kid);
  const [band, setBand] = useState<number | null>(null);
  const [xato, setXato] = useState('');
  if (graf.isPending) return <p role="status" className="m-0 text-[14px] text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (graf.isError || !graf.data) return <p role="alert" className="m-0 text-[14px] text-warn">{t('Odamlar ro‘yxati ochilmadi.')} <button type="button" className="underline" onClick={() => { void graf.refetch(); }}>{t('Qayta urinish')}</button></p>;
  const { odamlar, obyektlar } = dalaOdamlari(graf.data);
  const saqla = async (o: DalaOdami, obyektId: number, ruxsat: 'write' | null) => {
    if (ruxsat === null && !(await tasdiqSora({ matn: t('{nom} shu obyektdan chiqarilsinmi?', { nom: o.nom }), tasdiqMatni: 'Chiqarish', xavfli: true }))) return;
    setBand(o.id); setXato('');
    const r = await sbMindmapMasul(kid, { obyektId, foydalanuvchiId: o.id, ruxsat });
    if (!r.ok) setXato(r.error || t('Saqlanmadi')); else await graf.refetch();
    setBand(null);
  };
  if (!odamlar.length) return <p className="m-0 text-[14px] text-text-dim">{t('Kompaniyada usta, brigadir, haydovchi, ishchi yoki qorovul yo‘q. Yuqoridagi taklif bilan qo‘shing.')}</p>;
  return (
    <>
      {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {odamlar.map((o) => (
          <li key={o.id} data-testid={`dala-odam-${o.id}`} className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 ${o.obyektlar.length ? 'border-border bg-surface' : 'border-transparent bg-warn-soft'}`}>
            <div className="text-[15px] font-semibold text-text">{o.nom} <span className="text-[13px] font-normal text-text-dim">{rolNomi(o.rol)}</span></div>
            {o.obyektlar.length === 0 && <p className="m-0 text-[13px] text-text">{t('Obyekt biriktirilmagan: tizimda ishini ko‘rmaydi.')}</p>}
            {o.obyektlar.length > 0 && <div className="flex flex-wrap gap-1.5">{o.obyektlar.map((x) => (
              <span key={x.id} className="inline-flex items-center gap-1 rounded-full bg-surface-2 pl-3 text-[13px] text-text">{x.nom}
                <button type="button" disabled={band != null} aria-label={t('{nom}: {obyekt} dan chiqarish', { nom: o.nom, obyekt: x.nom })} onClick={() => void saqla(o, x.id, null)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface"><X size={15} aria-hidden="true" /></button></span>))}</div>}
            <select className="input h-11 w-full px-3 text-[15px]" value="" disabled={band != null} aria-label={t('{nom} uchun obyekt', { nom: o.nom })} onChange={(e) => { const id = Number(e.target.value); if (id) void saqla(o, id, 'write'); }}>
              <option value="">{o.obyektlar.length ? t('Yana obyekt qo‘shish…') : t('Obyektni tanlang')}</option>
              <ObyektOptionlari yordamchi kompaniyaId={kid} obyektlar={obyektlar.filter((x) => !o.obyektlar.some((y) => y.id === x.id))} />
            </select>
          </li>))}
      </ul>
    </>
  );
}

export function DalaOdamlari({ kompaniyaId }: { kompaniyaId: number }) {
  const k = useKompaniya();
  const [ochiq, setOchiq] = useState(false);
  if (!mindmapMasulRuxsati({ superadmin: k.superadmin, joriy: k.joriy, kompaniyaId })) return null;
  return (
    <section className="karta flex flex-col gap-3 p-4" data-testid="dala-odamlari">
      <button type="button" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)} className="flex min-h-[44px] w-full items-center gap-2 text-left">
        {ochiq ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
        <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-text">{t('Kim qaysi obyektda ishlaydi')}</span>
          <span className="block text-[13px] text-text-dim">{t('Usta, brigadir, ishchi, haydovchi va qorovul faqat biriktirilgan obyektini ko‘radi.')}</span></span>
      </button>
      {ochiq && <Royxat kid={kompaniyaId} />}
    </section>
  );
}
