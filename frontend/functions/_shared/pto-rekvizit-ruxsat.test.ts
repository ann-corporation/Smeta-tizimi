/** Akt rekviziti darvozada: PTO o'tadi (torini baza hal qiladi, 20270220210000), o'qish-faqat rollar o'tmaydi. */
import { expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';

it('akt_rekvizit_yoz_v1: pto va bugalter — ha; kuzatuvchi va omborchi — yo‘q', () => {
  const p = requestPermission('sb-yoz', 'POST', { amal: 'akt_rekvizit_yoz_v1' }, new URLSearchParams()) as string;
  const otadi = (r: keyof typeof ROLE_PERMISSIONS) => ruxsatBormi(ROLE_PERMISSIONS[r] as readonly string[], p);
  expect([otadi('pto'), otadi('bugalter'), otadi('kuzatuvchi'), otadi('omborchi')]).toEqual([true, true, false, false]);
});
