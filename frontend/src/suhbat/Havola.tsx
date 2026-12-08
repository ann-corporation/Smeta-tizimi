/** Guruh taklif havolasi (Telegram: Invite link): yaratish/almashtirish, muddat, bekor qilish, nusxalash. Huquq serverda tekshiriladi (faqat egasi/admin). */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import { suhbatApi } from './api';

const MUDDAT: { qiymat: string; yorliq: string }[] = [
  { qiymat: '', yorliq: 'Muddatsiz' }, { qiymat: '24', yorliq: '24 soat' }, { qiymat: '168', yorliq: '7 kun' }, { qiymat: '720', yorliq: '30 kun' },
];

export async function nusxala(matn: string): Promise<void> {
  try { await navigator.clipboard.writeText(matn); toast(t('Havola nusxalandi.')); } catch { toast(matn, 'warn'); }
}

export function HavolaOynasi({ suhbat, onYop }: { suhbat: string; onYop: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [tugaydi, setTugaydi] = useState<string | null>(null);
  const [muddat, setMuddat] = useState('');
  const [yuk, setYuk] = useState(true);

  useEffect(() => {
    void suhbatApi.havola(suhbat, false, null).then(r => { if (r.ok) { setUrl(r.url); setTugaydi(r.tugaydi); } else toast(t('Amal bajarilmadi.'), 'danger'); setYuk(false); });
  }, [suhbat]);

  const yarat = async () => {
    const r = await suhbatApi.havola(suhbat, true, muddat ? Number(muddat) : null);
    if (r.ok) { setUrl(r.url); setTugaydi(r.tugaydi); } else toast(t('Amal bajarilmadi.'), 'danger');
  };
  const bekor = async () => {
    const r = await suhbatApi.havolaBekor(suhbat);
    if (r.ok) { setUrl(null); setTugaydi(null); } else toast(t('Amal bajarilmadi.'), 'danger');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={t('Taklif havolasi')} onClick={onYop}>
      <div className="w-full max-w-md rounded-lg bg-white p-4 shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 font-semibold">{t('Taklif havolasi')}</h2>
          <button aria-label={t('Yopish')} onClick={onYop}><X size={18} /></button>
        </div>
        {yuk && <p className="text-sm text-slate-500">{t('Yuklanmoqda…')}</p>}
        {!yuk && url && (
          <div className="mb-3">
            <input readOnly className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" value={url} onFocus={e => e.currentTarget.select()} />
            <p className="mt-1 text-xs text-slate-500">{tugaydi ? t('Amal qilish muddati: {v}', { v: new Date(tugaydi).toLocaleString() }) : t('Muddatsiz')}</p>
            <div className="mt-2 flex gap-3 text-xs">
              <button className="text-blue-600 underline" onClick={() => void nusxala(url)}>{t('Nusxalash')}</button>
              <button className="text-red-600 underline" onClick={() => void bekor()}>{t('Havolani bekor qilish')}</button>
            </div>
          </div>
        )}
        {!yuk && !url && <p className="mb-3 text-sm text-slate-500">{t('Faol havola yo‘q.')}</p>}
        {!yuk && (
          <div className="flex items-center gap-2">
            <select aria-label={t('Amal qilish muddati')} className="flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800" value={muddat} onChange={e => setMuddat(e.target.value)}>
              {MUDDAT.map(m => <option key={m.qiymat} value={m.qiymat}>{t(m.yorliq)}</option>)}
            </select>
            <button className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white" onClick={() => void yarat()}>{url ? t('Yangi havola yaratish') : t('Havola yaratish')}</button>
          </div>
        )}
      </div>
    </div>
  );
}
