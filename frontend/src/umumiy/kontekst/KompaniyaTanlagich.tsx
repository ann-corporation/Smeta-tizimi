/**
 * KompaniyaTanlagich — qobiq tepasidagi "Kontekst: <Kompaniya>" ko'rsatkichi
 * va almashtirish tugmasi. AdminShell va TestShell bir xil komponentni
 * ishlatadi (bitta kompaniya konteksti).
 */
import { Building2, Globe, ChevronDown, RefreshCw } from 'lucide-react';
import { useKompaniya, type KompaniyaMavqe } from './KompaniyaKontekst';
import { tizimdanChiq } from './chiqish';
import { IshJoyiAmallari, IshJoyiBelgi, turiPrefiksi } from './IshJoyiAmallari';
import { t } from '../../i18n/til';
import { useKorinadiganJoylar } from './useSinovKorinish';

const MAVQE_BELGI: Record<string, { nom: string; rang: string }> = {
  zakazchik: { nom: 'Buyurtmachi', rang: 'bg-[var(--info-soft)] text-[var(--info)] border-[var(--info)]/30' },
  pudratchi: { nom: 'Pudratchi', rang: 'bg-ok/15 text-ok border-ok/30' },
  loyihachi: { nom: 'Loyihachi', rang: 'bg-accent/15 text-[var(--accent-text)] border-accent/30' },
};

/** Eski UI mosligi — `mavqe` bo'lsa rangli belgi, bo'lmasa hech narsa. */
export function MavqeBelgisi({ mavqe }: { mavqe: KompaniyaMavqe | null | undefined }) {
  if (!mavqe) return null;
  const b = MAVQE_BELGI[mavqe] || { nom: String(mavqe), rang: 'bg-surface-3 text-text-dim border-border' };
  return (
    <span className={'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ' + b.rang}>
      {t(b.nom)}
    </span>
  );
}

export function KompaniyaTanlagich() {
  const k = useKompaniya();
  /* Sinov/test va takroriy shaxsiy joylar oddiy foydalanuvchida yashirin; superadmin tugma bilan ko'radi (sinovFiltr.ts). */
  const { joylar, yashirin, hammasi, qoy } = useKorinadiganJoylar();

  if (k.yuklanmoqda) {
    return <span className="text-[11px] text-text-mute inline-flex items-center gap-1.5"><RefreshCw size={11} className="animate-spin" /> {t('Kompaniya yuklanmoqda…')}</span>;
  }
  if (k.xato) {
    return (
      <span className="text-[11px] text-danger inline-flex items-center gap-2">
        {k.xato}
        {k.authXato
          ? <button onClick={tizimdanChiq} className="underline hover:no-underline">{t('Chiqib, qayta kirish')}</button>
          : <button onClick={k.qayta} className="underline hover:no-underline">{t('Qayta urinish')}</button>}
      </span>
    );
  }

  const options: { qiymat: string; matn: string }[] = [
    ...(k.superadmin ? [{ qiymat: 'global', matn: `🌐 ${t('Global rejim')}` }] : []),
    // «Telegram modeli»: har ish joyi turi bilan (👤 shaxsiy / 🏢 tashkilot).
    ...joylar.map((c) => ({ qiymat: String(c.id), matn: turiPrefiksi(c.turi) + c.nom })),
  ];

  // superadmin, a'zolik yo'q -> faqat global
  if (!joylar.length && k.superadmin) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-accent">
        <Globe size={12} /> {t('Kontekst: Global rejim')} <IshJoyiAmallari />
      </span>
    );
  }
  // oddiy foydalanuvchi, a'zolik yo'q — o'z ish joyini ochadi yoki havola orqali qo'shiladi
  if (!joylar.length) {
    return <span className="text-[11px] text-warn inline-flex items-center gap-1.5"><Building2 size={12} /> {t('Hali ish joyingiz yo‘q')} <IshJoyiAmallari /></span>;
  }
  // yagona ish joyi, superadmin emas -> faqat nom (tanlash shart emas)
  if (joylar.length === 1 && !k.superadmin) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-text-dim">
        <IshJoyiBelgi turi={joylar[0].turi} /> <span className="os-ish-yorliq hidden 2xl:inline">{t('Ish joyi:')}</span> <b className="min-w-0 truncate max-w-[165px] 2xl:max-w-[230px] text-text">{joylar[0].nom}</b> <IshJoyiAmallari />
      </span>
    );
  }

  const joriyQiymat = k.globalRejim ? 'global' : (k.joriyId != null ? String(k.joriyId) : '');

  return (
    <span className="inline-flex items-center gap-1.5">
      {k.globalRejim ? <Globe size={12} className="text-accent" /> : <IshJoyiBelgi turi={k.joriy?.turi} />}
      <span className="os-ish-yorliq hidden 2xl:inline text-[11px] text-text-dim">{t('Ish joyi:')}</span>
      <span className="relative inline-flex items-center">
        <select
          value={joriyQiymat}
          onChange={(e) => { const v = e.target.value; if (v === 'global') k.globalGa(); else k.tanla(Number(v)); }}
          className="appearance-none bg-[var(--surface-2)] border border-border rounded pl-2 pr-6 py-0.5 max-w-[165px] 2xl:max-w-[230px] truncate
                     text-[11px] font-medium text-text outline-none focus:border-accent/50 cursor-pointer"
        >
          {joriyQiymat === '' && <option value="" disabled>{t('— kompaniyani tanlang —')}</option>}
          {options.map((o) => <option key={o.qiymat} value={o.qiymat}>{o.matn}</option>)}
        </select>
        <ChevronDown size={12} className="absolute right-1.5 pointer-events-none text-text-dim" />
      </span>
      {k.superadmin && (yashirin > 0 || hammasi) && (
        <button type="button" aria-pressed={hammasi} onClick={() => qoy(!hammasi)} className="rounded border border-border px-1.5 py-0.5 text-[10px] text-text-dim hover:border-accent"
          title={t('Sinov va takroriy shaxsiy ish joylarini ko‘rsatish/yashirish')}>
          {hammasi ? t('Sinovni yashir') : t('Sinov ({n})', { n: yashirin })}
        </button>
      )}
      <IshJoyiAmallari />
    </span>
  );
}
