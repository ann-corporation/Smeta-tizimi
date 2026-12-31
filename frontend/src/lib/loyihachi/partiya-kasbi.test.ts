import { expect, it } from 'vitest';
import { javobKasbNomi, partiyaKasbi } from './partiya-kasbi';

const SERVER = { nom: 'Direktor yordamchisi', profil: 'direktor', rol: 'boss' };
it('loyiha tashkiloti rahbariga AI javobi ustida ham «Loyihachi yordamchisi» (server «Direktor yordamchisi» desa ham)', () => {
  expect(javobKasbNomi(SERVER, { profil: 'direktor', ...partiyaKasbi('loyihachi') })).toBe('Loyihachi yordamchisi');
  expect(javobKasbNomi(SERVER, { profil: 'direktor', ...partiyaKasbi('texnadzor') })).toBe('Texnik nazorat yordamchisi');
});
it('pudratchi rahbari va boshqa lavozimlarda server nomi o‘zgarmaydi; ma’lumot yo‘q — null', () => {
  expect(javobKasbNomi(SERVER, { profil: 'direktor', nom: 'Direktor yordamchisi' })).toBe('Direktor yordamchisi');
  expect(javobKasbNomi({ nom: 'Bugalter yordamchisi', profil: 'bugalter' }, { profil: 'direktor', nom: 'Loyihachi yordamchisi' })).toBe('Bugalter yordamchisi');
  expect(javobKasbNomi(SERVER, null)).toBe('Direktor yordamchisi');
  expect(javobKasbNomi(undefined, { profil: 'direktor', nom: 'X' })).toBeNull();
});
