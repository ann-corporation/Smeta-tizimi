/**
 * AosrImzoPanel.tsx — АОСР: (A3) noto'g'ri/sanasiz sanali aktlar ro'yxati; (A4) bo'sh komissiyani obyekt/loyiha imzochilaridan
 * to'ldirish (avval ko'rish, so'ng tasdiq). Hamma qoida bazada (20270212000900); bu yerda faqat ko'rsatish va tasdiq.
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { aosrKomissiyaToldir, aosrSanaMuammoOl, type KomissiyaToldirNatija } from '../api/t2-aosr-imzo';
import type { SanaMuammoJavob } from '../lib/aosr-sana';
import { toast } from '../umumiy/ui/Toast';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { t } from '../i18n/til';

const MUAMMO_NOM: Record<string, string> = { teskari: 'teskari sana', kelajak: 'kelajak sanasi', sanasiz: 'sanasiz' };

export function AosrImzoPanel({ kompaniyaId, obyektId, yangilanish, onAktOch, onYangila }: {
  kompaniyaId: number; obyektId: number; yangilanish: number; onAktOch: (aosrId: number) => void; onYangila: () => void;
}) {
  const [r, setR] = useState<SanaMuammoJavob | null>(null);
  const [ochiq, setOchiq] = useState(false);
  const [band, setBand] = useState(false);

  const yukla = useCallback(() => {
    void aosrSanaMuammoOl(kompaniyaId, obyektId, 'hammasi', 500).then(setR);
  }, [kompaniyaId, obyektId]);
  useEffect(() => { yukla(); }, [yukla, yangilanish]);

  const toldir = async () => {
    setBand(true);
    try {
      const ko: KomissiyaToldirNatija = await aosrKomissiyaToldir(kompaniyaId, obyektId, true);
      if (!ko.ok) { toast(String(ko.error || ko.code || t('Xato')), 'danger'); return; }
      const n = ko.toldirildi ?? 0;
      const otk = ko.otkazildi?.length ?? 0;
      if (n === 0) { toast(otk ? t('Imzochilar kiritilmagan — {n} aktni to‘ldirib bo‘lmadi', { n: otk }) : t('Komissiyasi bo‘sh akt yo‘q'), 'warn'); return; }
      const ok = await tasdiqSora({
        sarlavha: t('Komissiyani imzochilardan to‘ldirish'),
        matn: t('{n} ta aktning bo‘sh komissiyasi obyekt imzochilari bilan to‘ldiriladi (mavjud komissiya o‘zgarmaydi, tasdiqlangan aktlarga tegilmaydi).', { n }) + (otk ? ' ' + t('{n} ta akt o‘tkazib yuboriladi (imzochi yo‘q).', { n: otk }) : ''),
        tasdiqMatni: t('To‘ldirish'),
      });
      if (!ok) return;
      const yoz = await aosrKomissiyaToldir(kompaniyaId, obyektId, false);
      if (!yoz.ok) { toast(String(yoz.error || yoz.code || t('Xato')), 'danger'); return; }
      toast(t('✓ {n} ta aktning komissiyasi to‘ldirildi', { n: yoz.toldirildi ?? 0 }), 'ok');
      onYangila(); yukla();
    } finally { setBand(false); }
  };

  const s = r?.soni;
  const buzuq = (r?.aktlar ?? []).filter((a) => a.muammo.includes('teskari') || a.muammo.includes('kelajak'));
  const sanasiz = (r?.aktlar ?? []).filter((a) => a.muammo.includes('sanasiz'));
  if (!r || !r.ok || !s) return null;
  return (
    <div className="fz-note fz-note--info flex-col items-stretch gap-1.5" data-testid="aosr-imzo-panel">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <AlertTriangle size={13} />
        <span>{t('Sana tekshiruvi:')}</span>
        <span className={`fz-chip ${s.teskari ? 'fz-chip--warn' : ''}`} data-testid="aosr-sana-teskari">{t('teskari: {n}', { n: s.teskari })}</span>
        <span className={`fz-chip ${s.kelajak ? 'fz-chip--warn' : ''}`} data-testid="aosr-sana-kelajak">{t('kelajak: {n}', { n: s.kelajak })}</span>
        <span className={`fz-chip ${s.sanasiz ? 'fz-chip--warn' : ''}`} data-testid="aosr-sana-sanasiz">{t('sanasiz: {n}', { n: s.sanasiz })}</span>
        {(buzuq.length > 0 || sanasiz.length > 0) && <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => setOchiq((x) => !x)}>{ochiq ? t('Yopish') : t('Ro‘yxat')}</button>}
        <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void toldir()} data-testid="aosr-komissiya-toldir" title={t('Bo‘sh komissiyali aktlarga obyekt imzochilarini qo‘yadi (avval ko‘rsatadi)')}><Users size={13} /> {t('Komissiyani to‘ldirish')}</button>
      </div>
      {ochiq && (
        <ul className="max-h-48 space-y-0.5 overflow-y-auto text-[12px]" data-testid="aosr-sana-royxat">
          {[...buzuq, ...sanasiz.filter((a) => !buzuq.some((b) => b.id === a.id))].map((a) => (
            <li key={a.id}>
              <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onAktOch(a.id)}>
                № {a.raqam || '—'} · {a.sana ?? '—'} ({a.boshlanish_sana ?? '—'} → {a.tugash_sana ?? '—'}) · {a.muammo.map((m) => t(MUAMMO_NOM[m])).join(', ')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
