import { describe, expect, it } from 'vitest';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import { emptyDoc } from '../smeta-studio/model';
import { applyCommand } from '../smeta-studio/commands';
import { sourceMeasureBasis } from '../smeta-studio/source-measure-basis';
import { calcDoc } from '../smeta-studio/calc';
import { avtoTanlov, aytilmaganShart, birlashtir, masofaOraligi, tasdiqKerak, katalogSahifasi, nomzodlarTop, smetagaQoshish, tanlovDalili, tanlovSorovi, tanlovZidmi, tizimTanlovi, type AiKatalog } from './worker';
import { suhbatJavobiniTekshir, tanlovlarniTekshir } from './protokol';

const W = (id: string, code: string, name: string, unitCode: string): NormWork =>
  ({ id, code, name, unitCode, collection: null, section: null, subsection: null, tableCode: null });
const works = [W('1', 'E6-1-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ', 'u100m3'), W('2', 'E6-1-2', 'УСТРОЙСТВО ЖЕЛЕЗОБЕТОННЫХ ФУНДАМЕНТОВ ОБЩЕГО НАЗНАЧЕНИЯ', 'u100m3'),
  W('3', 'E6-9-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ ПОД ПОЛЫ', 'u100m2'), W('4', 'E1-1-1', 'РАЗРАБОТКА ГРУНТА В ОТВАЛ ЭКСКАВАТОРАМИ', 'u1000m3')];
const units: Record<string, { text: string; scale: string; base: string }> = { u100m3: { text: '100 М3', scale: '100', base: 'м3' }, u100m2: { text: '100 М2', scale: '100', base: 'м2' }, u1000m3: { text: '1000 М3', scale: '1000', base: 'м3' } };
const k: AiKatalog = {
  manifest: { revision: 'rev' },
  search: (q: string) => ({ rows: works.filter(w => q.toLowerCase().split(/\s+/).every((x: string) => (w.name ?? '').toLowerCase().includes(x))), total: 0 }),
  unit: (c: string | null) => (c && units[c] ? { ...units[c], observations: 10, status: 'OBSERVED', variants: [] } : null),
  load: async () => {}, tableLabel: () => null,
  detail: (id: string) => ({ work: works.find(w => w.id === id)!, workCodeAmbiguous: false, recipeCount: 1,
    recipes: [{ id: 'r' + id, workCode: 'x', resourceCode: null, resourceIdCode: '000001', norm: '2', resourceStatus: 'EXACT', candidates: [{ id: 'res', code: null, resourceIdCode: '000001', name: 'ЗАТРАТЫ ТРУДА', unitCode: '001', type: 'R' }], candidateCount: 1, prices: [], priceCount: 0 }] }),
} as unknown as AiKatalog;

const niyat = (over: Record<string, unknown> = {}) => suhbatJavobiniTekshir({ javob: 'ok', savollar: [], ishlar: [{
  id: 'w1', bolim: 'Fundament', tavsif: 'Beton tayyorlov B7,5 100 mm', qidiruv: ['Устройство бетонной подготовки'], birlik: 'м3',
  hajmIfoda: '12*0,6*0,1', hajmIzoh: '12×0,6×0,1', material: 'Бетон B7,5', holat: 'TAYYOR', ...over }] }).ishlar;

describe('smetachi AI — contract validation', () => {
  it('unknown unit is dropped; a bad id gets a generated one (model differences); no formula → HAJM_KERAK', () => {
    const r = suhbatJavobiniTekshir({ javob: 'x', savollar: ['a', 'b'], ishlar: [
      { id: 'bad id!', bolim: '', tavsif: 'x', qidiruv: ['abc'], birlik: 'м3', holat: 'TAYYOR' },
      { id: 'w2', tavsif: 'y', qidiruv: ['Бетонирование'], birlik: 'литр', holat: 'TAYYOR' },
      { id: 'w3', tavsif: 'z', qidiruv: ['Армирование'], birlik: 'т', hajmIfoda: null, holat: 'TAYYOR' }] });
    expect(r.ishlar.map(i => i.holat)).toEqual(['HAJM_KERAK', 'HAJM_KERAK']);
    expect(r.ishlar.map(i => i.tavsif)).toEqual(['x', 'z']);
    expect(r.ishlar[0].id).not.toBe('bad id!');
  });
  it('a catalogue choice the model was not given is discarded', () => {
    const s = [{ id: 'w1', tavsif: 't', birlik: 'м3' as const, material: null, nomzodlar: [{ id: '1', kod: 'E6', nom: 'n', birlik: null }] }];
    expect(tanlovlarniTekshir({ tanlovlar: [{ id: 'w1', ishId: '999', sabab: '' }] }, s)[0].ishId).toBeNull();
    expect(tanlovlarniTekshir({ tanlovlar: [{ id: 'w1', ishId: '1', sabab: 'mos' }] }, s)[0].ishId).toBe('1');
  });
});

describe('smetachi AI — catalogue grounding and batch', () => {
  it('matches the whole shifr, unifies Latin/Cyrillic spelling, and leaves incompatible or ambiguous codes for review', () => {
    const variant = W('variant', 'Е6-1-1-12', 'ДРУГОЙ ВАРИАНТ', 'u100m3');
    const exact = W('exact', 'Е6-1-1', 'БЕТОННАЯ ПОДГОТОВКА', 'u100m3');
    const source = (rows: NormWork[]): AiKatalog => ({ ...k, allWorks: () => rows, search: () => ({ rows, total: rows.length }) });
    const intent = { qidiruv: ['E6-1-1'], birlik: 'м3' as const };

    expect(avtoTanlov(source([variant, exact]), intent)).toMatchObject({ holat: 'KOD', avto: { workId: 'exact' } });
    expect(avtoTanlov(source([variant]), intent)).toMatchObject({ holat: 'TOPILMADI', avto: null, nomzodlar: [], kodTekshirish: true });
    expect(avtoTanlov(source([exact]), { ...intent, birlik: 'м2' })).toMatchObject({ avto: null, nomzodlar: [], kodTekshirish: true });
    expect(avtoTanlov(source([exact, { ...exact, id: 'edition' }]), intent)).toMatchObject({ holat: 'TEKSHIRISH', avto: null,
      nomzodlar: [{ id: 'exact' }, { id: 'edition' }], kodTekshirish: true });
  });
  it('matches abbreviated shifrs with leading zeros and dashes without hiding ambiguous catalog revisions', () => {
    const work = W('exact', 'Е06-01-001-1', 'БЕТОННАЯ ПОДГОТОВКА', 'u100m3');
    const edition = { ...work, id: 'edition', code: 'E6-1-1-1' };
    const intent = { qidiruv: ['E6–1–1–1'], birlik: 'м3' as const };
    expect(avtoTanlov({ ...k, allWorks: () => [work] }, intent)).toMatchObject({ holat: 'KOD', avto: { workId: work.id } });
    expect(avtoTanlov({ ...k, allWorks: () => [work, edition] }, intent)).toMatchObject({
      holat: 'TEKSHIRISH', avto: null, nomzodlar: [{ id: work.id }, { id: edition.id }], kodTekshirish: true,
    });
  });
  it('uses the same explicit source basis and snapshot for AI addition; absent recipes are blocked', async () => {
    const revision = '66bb1a23bd18c63006d447b5';
    const workId = `norm-library:${revision}:Е06-01-001-1`;
    const work = { ...works[0], id: workId, code: 'Е06-01-001-1', unitCode: '100 м3' };
    const source: AiKatalog = { ...k, manifest: { revision }, unit: () => null,
      sourceBasis: code => sourceMeasureBasis(code, revision),
      detail: () => ({ ...k.detail('1'), work }) };
    const [intent] = birlashtir([], niyat());
    const ready = { ...intent, tanlangan: { workId, kod: work.code, nom: work.name!, birlik: '100 м3', sabab: 'mos' } };
    let id = 0;
    const result = await smetagaQoshish(emptyDoc('source'), [ready], source, () => `id${++id}`);
    expect(result.qoshildi).toEqual(['w1']);
    const doc = applyCommand(emptyDoc('source'), { type:'BATCH', label:'AI', commands:result.commands });
    const occurrence = Object.values(doc.occurrences)[0];
    expect(occurrence.basis).toMatchObject({scale:'100',unitLabel:'м3',origin:'OPERATOR'});
    expect(occurrence.source).toMatchObject({catalogRevision:revision,workId});
    expect(calcDoc(doc).occurrences[occurrence.id].lines[0]).toMatchObject({quantity:'0.014400',price:null,amount:null});
    const emptySource = { ...source, detail: () => ({...source.detail(workId),recipeCount:0,recipes:[]}) };
    expect((await smetagaQoshish(emptyDoc('source'),[ready],emptySource,()=> 'unused')).commands).toEqual([]);
  });
  it('ADD cannot bypass included-work review with a manual selection or reordered proposals', async () => {
    const [foundation] = birlashtir([], niyat({ tavsif: 'Lentali fundament', material: 'Бетон B20' }));
    foundation.tanlangan = { workId: '1', kod: 'E6-1-1-22', nom: 'ФУНДАМЕНТ', birlik: '100 М3', sabab: 'manual', qolda: true };
    const [armature] = birlashtir([], niyat({ id: 'a', tavsif: 'Armatura o‘rnatish', material: 'Арматура A3', birlik: 'т', hajmIfoda: '1.2' }));
    armature.tanlangan = { workId: '2', kod: 'ARM', nom: 'УСТАНОВКА АРМАТУРЫ', birlik: 'Т', sabab: 'manual', qolda: true };
    for (const rows of [[foundation, armature], [armature, foundation]]) {
      const result = await smetagaQoshish(emptyDoc('d'), rows, k, () => 'unused');
      expect(result.commands).toEqual([]);
      expect(result.otkazildi).toHaveLength(2);
      expect(result.otkazildi.every(x => x.sabab.includes('takrorlanish'))).toBe(true);
    }
  });
  it('manual catalogue search reaches later pages beyond the twelve AI proposals', () => {
    const many = Array.from({ length: 60 }, (_, i) => W(String(i), `E6-${i}`, 'БЕТОН', 'u100m3'));
    const paged = { ...k, search: (_q: string, page: number) => ({ rows: many.slice(page * 25, (page + 1) * 25), total: many.length }) };
    const page = katalogSahifasi(paged, 'БЕТОН', 2);
    expect(page.total).toBe(60);
    expect(page.rows.map(n => n.id)).toEqual(many.slice(50).map(w => w.id));
    expect(page.rows[0].birlik).toBe('100 М3');
    expect(page.hasNext).toBe(false);
    expect(katalogSahifasi(paged, 'БЕТОН', 0).hasNext).toBe(true);
  });
  it('passes reinforcement context and rejects plain-concrete foundation selection', () => {
    const [foundation] = birlashtir([], niyat({ tavsif: 'Lentali fundament betonlash', material: 'Бетон B20' }));
    const [armature] = birlashtir([], niyat({ id: 'w2', tavsif: 'Armatura A3', material: 'Арматура A3 Ø12', birlik: 'т', hajmIfoda: '1.2' }));
    expect(tanlovSorovi(foundation, [foundation, armature]).tavsif).toContain('Armatura A3');
    expect(tanlovZidmi(foundation, { id: 'x', kod: 'E6', nom: 'УСТРОЙСТВО ЛЕНТОЧНЫХ ФУНДАМЕНТОВ БЕТОННЫХ', birlik: '100М3' }, [armature])).toBe(true);
    expect(tanlovZidmi(foundation, { id: 'y', kod: 'E6', nom: 'УСТРОЙСТВО ЛЕНТОЧНЫХ ФУНДАМЕНТОВ ЖЕЛЕЗОБЕТОННЫХ', birlik: '100М3' }, [armature])).toBe(false);
    const previous = { ...foundation, tanlangan: { workId: 'x', kod: 'E6', nom: 'УСТРОЙСТВО ЛЕНТОЧНЫХ ФУНДАМЕНТОВ БЕТОННЫХ', birlik: '100М3', sabab: 'old' } };
    expect(birlashtir([previous, armature], [foundation, armature])[0].tanlangan).toBeNull();
    const bridge = { id: 'b', kod: 'E30-1-11-1', nom: 'УСТАНОВКА АРМАТУРНЫХ СЕТОК В МОНОЛИТНЫХ ФУНДАМЕНТАХ ТРУБ И ОПОР МОСТОВ', birlik: 'Т' };
    expect(tanlovZidmi(armature, bridge, [foundation])).toBe(true);
    expect(tanlovZidmi(armature, bridge, [{ ...foundation, tavsif: 'Ko‘prik tayanchi fundamenti' }])).toBe(false);
    expect(tanlovZidmi(armature, { ...bridge, nom: 'ТРУБОПРОВОДЫ В ПРЕДЕЛАХ КОТЛОВ' }, [foundation])).toBe(true);
    expect(tanlovZidmi(armature, { ...bridge, nom: 'РАЗРАБОТКА ГРУНТА В КОТЛОВАНАХ' }, [foundation])).toBe(false);
  });
  it('material changes invalidate even manual choices; quantity-only edits preserve them', () => {
    const [a] = birlashtir([], niyat());
    const old = { ...a, tanlangan: { workId: '1', kod: 'E6', nom: 'n', birlik: '100 М3', sabab: 'mos', qolda: true } };
    expect(birlashtir([old], niyat({ material: 'Бетон B25' }))[0].tanlangan).toBeNull();
    expect(birlashtir([old], niyat({ hajmIfoda: '2' }))[0].tanlangan?.workId).toBe('1');
    expect(tanlovDalili(old, k)).toContain('Katalog: rev');
  });
  it('does not pick an ambiguous normative code', () => {
    const req = [{ id: 'w1', tavsif: 'x', birlik: 'м3' as const, material: null, nomzodlar: [
      { id: 'a', kod: 'E6', nom: 'n', birlik: '100 М3' }, { id: 'b', kod: 'E6', nom: 'n2', birlik: '100 М3' }] }];
    expect(tanlovlarniTekshir({ tanlovlar: [{ id: 'w1', ishId: 'E6' }] }, req)[0].ishId).toBeNull();
  });
  it('conflicting catalogue units still block; an open question does not', async () => {
    const [a] = birlashtir([], niyat());
    const ready = { ...a, tanlangan: { workId: '1', kod: 'E6', nom: 'n', birlik: '100 М3', sabab: 'mos' } };
    const conflict = { ...k, unit: () => ({ ...k.unit('u100m3')!, status: 'CONFLICT' as const }) };
    expect((await smetagaQoshish(emptyDoc('d'), [ready], conflict, () => 'x')).commands).toEqual([]);
    expect((await smetagaQoshish(emptyDoc('d'), [{ ...ready, holat: 'ANIQLASH_KERAK' }], k, () => 'x')).commands.length).toBeGreaterThan(0);
  });
  it('finds candidates by phrase or stems; a different known unit is never offered', () => {
    const c = nomzodlarTop(k, { qidiruv: ['Устройство бетонная подготовка'], birlik: 'м3' });
    expect(c[0].id).toBe('1');                         // best stem coverage first
    expect(c.map(x => x.id)).not.toContain('3');       // м2 floor variant never offered for an м3 work
  });
  it('quantity is computed by code from the formula; merge keeps the user’s manual choice', () => {
    const [a] = birlashtir([], niyat());
    expect(a.hajm).toEqual({ qiymat: '0.72', ifoda: '12 × 0,6 × 0,1' });
    const chosen = { ...a, tanlangan: { workId: '1', kod: 'E6-1-1', nom: 'n', birlik: '100 М3', sabab: '', qolda: true } };
    const [b] = birlashtir([chosen], niyat({ hajmIfoda: '12*0,6*0,12' }));
    expect(b.tanlangan?.workId).toBe('1'); expect(b.hajm?.qiymat).toBe('0.864');
  });
  it('one batch: creates the section once, adds works with frozen snapshot; skips unready ones with a reason', async () => {
    const [a] = birlashtir([], niyat());
    const ready = { ...a, tanlangan: { workId: '1', kod: 'E6-1-1', nom: 'n', birlik: '100 М3', sabab: '' } };
    const [noQty] = birlashtir([], niyat({ id: 'w2', hajmIfoda: null }));
    const wrongUnit = { ...ready, id: 'w3', birlik: 'т' as const };
    let n = 0;
    const r = await smetagaQoshish(emptyDoc('d'), [ready, { ...noQty, tanlangan: ready.tanlangan }, wrongUnit], k, () => 'id' + ++n);
    expect(r.qoshildi).toEqual(['w1']);
    expect(r.otkazildi.map(x => x.id)).toEqual(['w2', 'w3']);
    const d = applyCommand(emptyDoc('d'), { type: 'BATCH', label: 'AI', commands: r.commands });
    const occ = Object.values(d.occurrences)[0];
    expect(d.sections[d.rootOrder[0]].name).toBe('Fundament');
    expect([occ.quantity, occ.basis.scale, occ.basis.unitLabel, occ.source.code]).toEqual(['0.72', '100', 'м3', 'E6-1-1']);
  });
  it('an AI assumption waits for the user: not added until confirmed (owner 2026-10-16)', async () => {
    const [a] = birlashtir([], niyat({ taxmin: 'grunt 2-guruh' }));
    const ready = { ...a, tanlangan: { workId: '1', kod: 'E6-1-1', nom: 'n', birlik: '100 М3', sabab: '' } };
    expect(tasdiqKerak(ready)).toBe(true);
    const r1 = await smetagaQoshish(emptyDoc('d'), [ready], k, () => 'x');
    expect(r1.qoshildi).toEqual([]);
    expect(r1.otkazildi[0].sabab).toContain('taxmini');
    expect((await smetagaQoshish(emptyDoc('d'), [{ ...ready, tasdiqlandi: true }], k, () => 'y')).qoshildi).toEqual(['w1']);
    // An assumed norm variant also waits; the user's own pick does not.
    const variant = { ...birlashtir([], niyat())[0], tanlangan: { workId: '1', kod: 'E6-1-1', nom: 'n', birlik: '100 М3', sabab: 'TAXMIN: guruh 2', taxmin: true } };
    expect(tasdiqKerak(variant)).toBe(true);
    expect(tasdiqKerak({ ...variant, tanlangan: { ...variant.tanlangan, qolda: true } })).toBe(false);
    // A confirmation survives a re-merge only while the assumption is unchanged.
    expect(birlashtir([{ ...ready, tasdiqlandi: true }], niyat({ taxmin: 'grunt 2-guruh' }))[0].tasdiqlandi).toBe(true);
    expect(birlashtir([{ ...ready, tasdiqlandi: true }], niyat({ taxmin: 'grunt 3-guruh' }))[0].tasdiqlandi).toBeUndefined();
  });
});

describe('smetachi AI — tolerant to real model output', () => {
  it('accepts Latin units, a single search string, numeric formula and lower-case status', () => {
    const r = suhbatJavobiniTekshir({ javob: 'x', savollar: [], ishlar: [
      { id: 'w1', bolim: 'Plita', tavsif: 'Beton', qidiruv: 'Бетонирование плит', birlik: 'm3', hajmIfoda: 19.2, holat: 'tayyor' },
      { id: 'w2', bolim: 'Plita', tavsif: 'Armatura', qidiruv: ['Армирование'], birlik: 't', hajmIfoda: '1,8', holat: 'TAYYOR' },
      { id: 'w3', bolim: 'Plita', tavsif: 'Opalubka', qidiruv: ['Устройство опалубки'], birlik: 'кв.м', hajmIfoda: '2*(12+8)*0,2', holat: 'TAYYOR' }] });
    expect(r.ishlar.map(i => [i.id, i.birlik, i.hajmIfoda, i.holat])).toEqual([['w1', 'м3', '19.2', 'TAYYOR'], ['w2', 'т', '1,8', 'TAYYOR'], ['w3', 'м2', '2*(12+8)*0,2', 'TAYYOR']]);
  });
});

describe('smetachi AI — nested model reply shape', () => {
  it('unwraps { javob: { matn, ishlar } }, accepts nom for tavsif and collects per-work questions', () => {
    const r = suhbatJavobiniTekshir({ javob: { matn: 'Ishlar aniqlandi', ishlar: [
      { id: 'w1', nom: 'Разработка грунта в отвал', qidiruv: ['разработка грунта'], birlik: 'м3', hajmIfoda: null, holat: 'HAJM_KERAK', savollar: ['Kotlovan chuqurligi?'] }] } });
    expect(r.javob).toBe('Ishlar aniqlandi');
    expect(r.ishlar.map(i => [i.id, i.tavsif, i.holat])).toEqual([['w1', 'Разработка грунта в отвал', 'HAJM_KERAK']]);
    expect(r.savollar).toEqual(['Kotlovan chuqurligi?']);
  });
});

describe('smetachi AI — tolerant choice and system fallback', () => {
  const s = [{ id: 'w2', tavsif: 't', birlik: 'м3' as const, material: null, nomzodlar: [{ id: 'a1', kod: 'E6-1-1-1', nom: 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ', birlik: '100М3' }] }];
  it('accepts results/array shapes and a code instead of the id — still only within the candidates', () => {
    expect(tanlovlarniTekshir({ results: [{ id: 'w2', tanlov_id: 'E6-1-1-1' }] }, s)[0].ishId).toBe('a1');
    expect(tanlovlarniTekshir([{ id: 'w2', ishId: 'a1' }], s)[0].ishId).toBe('a1');
    expect(tanlovlarniTekshir({ javob: { tanlovlar: [{ id: 'w2', ishId: 'E9-9-9' }] } }, s)[0].ishId).toBeNull();
  });
  it('system pick only when the top candidate covers every stem of the first phrase', () => {
    expect(tizimTanlovi({ qidiruv: ['Устройство бетонной подготовки'], nomzodlar: s[0].nomzodlar })?.workId).toBe('a1');
    expect(tizimTanlovi({ qidiruv: ['Бетонирование ленточных фундаментов'], nomzodlar: s[0].nomzodlar })).toBeNull();
  });
});

describe('smetachi AI — stricter system pick and swapped keys', () => {
  it('rejects a candidate whose leading action differs (монтаж ... армирования, обетонирование)', () => {
    expect(tizimTanlovi({ qidiruv: ['Армирование колонн'], nomzodlar: [{ id: 'x', kod: 'E9', nom: 'МОНТАЖ АНКЕРНЫХ КОЛОНН С БАЛКАМИ АРМИРОВАНИЯ', birlik: 'Т' }] })).toBeNull();
    expect(tizimTanlovi({ qidiruv: ['Бетонирование колонн'], nomzodlar: [{ id: 'y', kod: 'E46', nom: 'ОБЕТОНИРОВАНИЕ КОЛОНН', birlik: '10 М3' }] })).toBeNull();
  });
  it('reads the swapped shape { ishId: "w1", tanlov: "<candidate>" }', () => {
    const s = [{ id: 'w1', tavsif: 't', birlik: 'м3' as const, material: null, nomzodlar: [{ id: '3236270', kod: 'E6-1-1-1', nom: 'n', birlik: '100М3' }] }];
    expect(tanlovlarniTekshir([{ ishId: 'w1', tanlov: '3236270', sabab: 'ok' }], s)[0].ishId).toBe('3236270');
  });
});

describe('aytilmaganShart — extra means only when the description names them (Amfiteatr 2026-10-16)', () => {
  it('hand excavation is not offered the conveyor norm, soil haulage not the embankment norm', () => {
    expect(aytilmaganShart('РАЗРАБОТКА ГРУНТА ВРУЧНУЮ В КОТЛОВАНАХ С ПЕРЕМЕЩЕНИЕМ ПЕРЕДВИЖНЫМИ ТРАНСПОРТЕРАМИ', 'доработка грунта вручную в котловане')).toBe(true);
    expect(aytilmaganShart('РАЗРАБОТКА ГРУНТА ВРУЧНУЮ В КОТЛОВАНАХ С ПЕРЕМЕЩЕНИЕМ ПЕРЕДВИЖНЫМИ ТРАНСПОРТЕРАМИ', 'вручную с ленточным транспортером')).toBe(false);
    expect(aytilmaganShart('ПЕРЕМЕЩЕНИЕ ГРУНТА АВТОМОБИЛЯМИ-САМОСВАЛАМИ ДЛЯ ОТСЫПКИ НАСЫПЕЙ', 'вывоз излишков грунта самосвалами')).toBe(true);
    expect(aytilmaganShart('РАЗРАБОТКА ГРУНТА ВРУЧНУЮ В ТРАНШЕЯХ ГЛУБИНОЙ ДО 2 М БЕЗ КРЕПЛЕНИЙ С ОТКОСАМИ', 'разработка грунта вручную')).toBe(false);
  });
});

describe('masofaOraligi — transport distance bands', () => {
  it('"5 км" is the 4,5–5,0 км band, not 9,5–10 км', () => {
    const n = (b: string) => `ПЕРЕВОЗКА ГРУЗОВ АВТОМОБИЛЯМИ-САМОСВАЛАМИ ИЗ КАРЬЕРОВ (ЩЕБЕНЬ, ПЕСОК, ГРАВИЙ И ДР.) ${b}`;
    expect(masofaOraligi(n('СВ. 4,5 ДО 5,0 КМ'), 'грунт вывозится на 5 км')).toBe(true);
    expect(masofaOraligi(n('СВ. 9,5 ДО 10 КМ'), 'грунт вывозится на 5 км')).toBe(false);
    expect(masofaOraligi(n('СВ. 5,0 ДО 5,5 КМ'), '5 km')).toBe(false);
    expect(masofaOraligi(n('ДО 0,1 КМ'), '0,05 км')).toBe(true);
    expect(masofaOraligi(n('СВ. 4,5 ДО 5,0 КМ'), 'tashish')).toBeNull();
    expect(masofaOraligi('РАЗРАБОТКА ГРУНТА', '5 км')).toBeNull();
  });
  it('keeps the matching band even when more than 200 closer named variants use the wrong distance', () => {
    const wrong = Array.from({ length: 210 }, (_, i) => W(`wrong-${i}`, `С310-${i + 1}`,
      'ПЕРЕВОЗКА ГРУНТА САМОСВАЛАМИ СВ. 9,5 ДО 10 КМ', 'Т'));
    const right = W('right', 'С310-900', 'ПЕРЕВОЗКА ГРУНТА СВ. 4,5 ДО 5,0 КМ', 'Т');
    const source = (rows: NormWork[]): AiKatalog => ({ ...k, allWorks: () => rows });
    const intent = { qidiruv: ['перевозка грунта самосвалами'], tavsif: 'перевозка грунта на 5 км', birlik: 'т' as const };

    expect(avtoTanlov(source([...wrong, right]), intent)?.nomzodlar.map(n => n.id)).toEqual(['right']);
    expect(avtoTanlov(source(wrong), intent)).toMatchObject({ nomzodlar: [], avto: null, holat: 'TOPILMADI' });
    expect(avtoTanlov(source(wrong), { ...intent, qidiruv: ['C310-1'] }))
      .toMatchObject({ nomzodlar: [], avto: null, kodTekshirish: true });
  });
});
