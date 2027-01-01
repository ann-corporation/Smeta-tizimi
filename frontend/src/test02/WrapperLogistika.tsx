import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Box, ShoppingCart, Layers, ClipboardList, Truck } from 'lucide-react';
import { t } from '../i18n/til';
import { OpsTablar } from '../components/kompaniya-ops/OpsUi';
import TestSklad from './TestSklad';
import TestBirja from './TestBirja';
import TestMaterialAlias from './TestMaterialAlias';
import TestZayavka from './TestZayavka';
import { useKompaniya } from './KompaniyaTanlov';
import { useRuxsat } from '../umumiy/kontekst/useRuxsat';

type Tab = 'zayavka' | 'sklad' | 'birja' | 'alias';

/** Logistika: zayavka (talab) → sklad (qoldiq) → birja (xarid) → material nomlari sozlamasi.
 *  Kontragentlar bu yerdan olib tashlandi: Tomonlar → Kontragentlar (/admin/kontragentlar) — yagona joy. */
export default function WrapperLogistika() {
  /* Omborchi material so'ramaydi va xarid qilmaydi - uning ishi omborda, shuning uchun darhol «Sklad» ochiladi. */
  const p = useKompaniya().joriy?.permissions;
  const omborchi = !!p?.includes('warehouse.write') && !p.includes('procurement.write') && !p.includes('control.company.write');
  const [qs] = useSearchParams();
  /* «Asboblar» havolasi: ?b=sklad|zayavka — aynan o'sha bo'lim ochiladi. */
  const [tanlov, setActiveTab] = useState<Tab | null>(() => { const b = qs.get('b'); return b === 'sklad' || b === 'zayavka' ? b : null; });
  /* Serverda rad etiladigan bo'lim ko'rsatilmaydi: material nomlari narx katalogidan, birja esa xarid ma'lumotidan o'qiydi. */
  const alias = useRuxsat('narx.read');
  const xaridOqiydi = useRuxsat('procurement.read');
  const taklifBeradi = useRuxsat('supply.offer');
  const birja = xaridOqiydi || taklifBeradi;
  const activeTab: Tab = tanlov ?? (omborchi ? 'sklad' : 'zayavka');
  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-3">
        <OpsTablar<Tab> yorliq={t('Logistika bo‘limlari')} joriy={activeTab} onTanla={setActiveTab} tablar={[
          { id: 'zayavka', nom: t('Zayavkalar'), ikon: <ClipboardList /> },
          { id: 'sklad', nom: t('Sklad (qoldiq)'), ikon: <Box /> },
          ...(birja ? [{ id: 'birja' as const, nom: t('Ta’minot va birja'), ikon: <ShoppingCart /> }] : []),
          ...(alias ? [{ id: 'alias' as const, nom: t('Material nomlari (AI)'), ikon: <Layers /> }] : []),
        ]} oxirida={<Link className="fz-btn fz-btn--ghost" to="/admin/yuk-birjasi?chaqirish=1"><Truck /> {t('Yuk buyurtma qilish')}</Link>} />
      </div>
      <div className="relative flex-1 overflow-hidden">
        {activeTab === 'zayavka' && <TestZayavka />}
        {activeTab === 'sklad' && <TestSklad />}
        {activeTab === 'birja' && <TestBirja />}
        {activeTab === 'alias' && <TestMaterialAlias />}
      </div>
    </div>
  );
}
