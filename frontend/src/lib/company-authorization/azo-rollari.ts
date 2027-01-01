/**
 * A'zoga lavozim berish: ro'yxat va daraja (server: t2_membership_command_v3, _t2_rol_daraja_v1). Hech kim o'z darajasidagi yoki undan yuqori
 * lavozimni bermaydi va o'zgartirmaydi; superadmin istisno. Tanlovda faqat server qabul qiladigani ko'rsatiladi.
 */
import { TAKLIF_ROLLARI } from '../../api/t2-ish-joyi';

/** Boshqaruv lavozimlarining darajasi; taklif qilinadigan hamma lavozim admin dan past. */
const DARAJA: Readonly<Record<string, number>> = { superadmin: 100, boss: 90, admin: 80 };
const daraja = (rol: string | null | undefined): number => (rol ? DARAJA[rol] ?? 0 : 0);

/** Shu aktor bera oladigan lavozimlar, tanlov tartibida. */
export function beriladiganRollar(aktorRoli: string | null | undefined): string[] {
  const d = daraja(aktorRoli);
  return d < DARAJA.admin ? [] : [...['boss', 'admin'].filter((r) => d > DARAJA[r]), ...TAKLIF_ROLLARI];
}
/** Shu a'zoning lavozimini aktor o'zgartira oladimi (o'zinikini ham — yo'q). */
export const azoOzgaradimi = (aktorRoli: string | null | undefined, azoRoli: string): boolean =>
  daraja(aktorRoli) >= DARAJA.admin && azoRoli !== 'superadmin' && daraja(aktorRoli) > daraja(azoRoli);
