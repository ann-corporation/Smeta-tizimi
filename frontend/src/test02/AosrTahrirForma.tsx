/**
 * AosrTahrirForma.tsx — mavjud aktni tuzilgan tahrirlash: ish tavsifi, materiallar ro'yxati (nomi, marka, xarakteristika, soni, birlik),
 * loyiha hujjati, keyingi ishlar, chetlanishlar, sanalar, seriya/raqam. Avval farq (dry_run), keyin tasdiq. Qoidalar bazada (20270212003100).
 */
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { aosrTahrir, type AosrMaterial, type AosrTahrirMaydon } from '../api/t2-aosr-tahrir';
import { toast } from '../umumiy/ui/Toast';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { t } from '../i18n/til';

type Akt = {
  id: number; versiya: number; ish_tavsifi: string | null; loyiha_hujjati: string | null; keyingi_ishlar: string | null; chetlanishlar: string | null;
  boshlanish_sana: string | null; tugash_sana: string | null; raqam: string | null; materiallar_json?: AosrMaterial[] | null;
};

export function AosrTahrirForma({ kompaniyaId, akt, onSaqlandi }: { kompaniyaId: number; akt: Akt; onSaqlandi: () => void }) {
  const [ochiq, setOchiq] = useState(false);
  const [band, setBand] = useState(false);
  const [m, setM] = useState({
    ish_tavsifi: akt.ish_tavsifi ?? '', loyiha_hujjati: akt.loyiha_hujjati ?? '', keyingi_ishlar: akt.keyingi_ishlar ?? '', chetlanishlar: akt.chetlanishlar ?? '',
    boshlanish_sana: akt.boshlanish_sana ?? '', tugash_sana: akt.tugash_sana ?? '', raqam: akt.raqam ?? '',
  });
  const [mat, setMat] = useState<AosrMaterial[]>(Array.isArray(akt.materiallar_json) ? akt.materiallar_json : []);
  const bosh = (v: string) => (v.trim() === '' ? null : v);
  const matSet = (i: number, p: Partial<AosrMaterial>) => setMat((x) => x.map((r, j) => (j === i ? { ...r, ...p } : r)));

  const yubor = async () => {
    setBand(true);
    try {
      const maydon: AosrTahrirMaydon = {
        ish_tavsifi: bosh(m.ish_tavsifi), loyiha_hujjati: bosh(m.loyiha_hujjati), keyingi_ishlar: bosh(m.keyingi_ishlar), chetlanishlar: bosh(m.chetlanishlar),
        boshlanish_sana: bosh(m.boshlanish_sana), tugash_sana: bosh(m.tugash_sana),
        materiallar: mat.filter((r) => r.nomi.trim()),
      };
      if (m.raqam.trim() && m.raqam !== (akt.raqam ?? '')) maydon.raqam = m.raqam.trim();
      const kor = await aosrTahrir(kompaniyaId, akt.id, maydon, true, akt.versiya);
      if (!kor.ok) { toast(String(kor.error || kor.code || t('Xato')), 'danger'); return; }
      if (!kor.ozgargan_soni) { toast(t('O‘zgarish yo‘q'), 'warn'); return; }
      const ok = await tasdiqSora({
        sarlavha: t('Akt maydonlarini saqlash'),
        matn: t('{n} ta maydon o‘zgaradi: {royxat}', { n: kor.ozgargan_soni, royxat: Object.keys(kor.ozgaradi ?? {}).join(', ') }),
        tasdiqMatni: t('Saqlash'),
      });
      if (!ok) return;
      const yoz = await aosrTahrir(kompaniyaId, akt.id, maydon, false, akt.versiya);
      if (!yoz.ok) { toast(String(yoz.error || yoz.code || t('Xato')), 'danger'); return; }
      toast(t('✓ Akt yangilandi'), 'ok');
      setOchiq(false); onSaqlandi();
    } finally { setBand(false); }
  };

  if (!ochiq) return <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => setOchiq(true)} data-testid="aosr-tahrir-och"><Pencil size={13} /> {t('Maydonlarni tahrirlash')}</button>;
  const ta = (k: keyof typeof m, nom: string) => (
    <label className="block text-[12px]">{nom}
      <textarea className="fz-input mt-0.5 w-full" rows={2} value={m[k]} onChange={(e) => setM((x) => ({ ...x, [k]: e.target.value }))} />
    </label>
  );
  return (
    <div className="fz-panel space-y-2 p-2" data-testid="aosr-tahrir-forma">
      <div className="grid grid-cols-3 gap-2 text-[12px]">
        <label>{t('Raqam')}<input className="fz-input mt-0.5 w-full" value={m.raqam} onChange={(e) => setM((x) => ({ ...x, raqam: e.target.value }))} /></label>
        <label>{t('Boshlanish sanasi')}<input type="date" className="fz-input mt-0.5 w-full" value={m.boshlanish_sana} onChange={(e) => setM((x) => ({ ...x, boshlanish_sana: e.target.value }))} /></label>
        <label>{t('Tugash sanasi')}<input type="date" className="fz-input mt-0.5 w-full" value={m.tugash_sana} onChange={(e) => setM((x) => ({ ...x, tugash_sana: e.target.value }))} /></label>
      </div>
      {ta('ish_tavsifi', t('Ish tavsifi'))}
      {ta('loyiha_hujjati', t('Loyiha hujjati'))}
      <div className="text-[12px]">{t('Materiallar')}
        {mat.map((r, i) => (
          <div key={i} className="mt-1 grid grid-cols-[2fr_1fr_2fr_70px_70px_auto] gap-1" data-testid="aosr-tahrir-material">
            <input className="fz-input" placeholder={t('Nomi')} value={r.nomi} onChange={(e) => matSet(i, { nomi: e.target.value })} />
            <input className="fz-input" placeholder={t('Marka')} value={r.marka ?? ''} onChange={(e) => matSet(i, { marka: e.target.value })} />
            <input className="fz-input" placeholder={t('Xarakteristika')} value={r.xarakteristika ?? ''} onChange={(e) => matSet(i, { xarakteristika: e.target.value })} />
            <input className="fz-input" type="number" placeholder={t('Soni')} value={r.soni ?? ''} onChange={(e) => matSet(i, { soni: e.target.value === '' ? undefined : Number(e.target.value) })} />
            <input className="fz-input" placeholder={t('Birlik')} value={r.birlik ?? ''} onChange={(e) => matSet(i, { birlik: e.target.value })} />
            <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => setMat((x) => x.filter((_, j) => j !== i))} aria-label={t('O‘chirish')}><Trash2 size={13} /></button>
          </div>
        ))}
        <div><button type="button" className="fz-btn fz-btn--sm fz-btn--ghost mt-1" onClick={() => setMat((x) => [...x, { nomi: '' }])}><Plus size={13} /> {t('Material qo‘shish')}</button></div>
      </div>
      {ta('keyingi_ishlar', t('Keyingi ishlar'))}
      {ta('chetlanishlar', t('Chetlanishlar'))}
      <div className="flex gap-2">
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => void yubor()} data-testid="aosr-tahrir-saqla">{t('Farqni ko‘rish va saqlash')}</button>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setOchiq(false)}>{t('Bekor')}</button>
      </div>
    </div>
  );
}
