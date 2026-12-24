import { useKompaniya } from './KompaniyaKontekst';

/** Tashqi tomon bilan aloqa/ulashishni boshqaradigan rollar — bazadagi `_t2_tomon_rol_ok(rol, 'boshqarish')` bilan bir xil. */
const BOSHQARADI = ['superadmin', 'admin', 'boss', 'rahbar', 'director'];

/** Faqat tugmani ko‘rsatish uchun; yakuniy to‘siq bazada. */
export function useTomonBoshqaradi(): boolean {
  const { joriy, superadmin } = useKompaniya();
  return !!superadmin || !joriy?.rol || BOSHQARADI.includes(joriy.rol);
}
