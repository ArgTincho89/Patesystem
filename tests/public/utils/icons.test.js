const { icon, categoryIconName, normalizeText, ICON_PATHS } = require('../../../public/js/utils/icons.js');

describe('icons utility', () => {
  test('renders an svg for a known icon name', () => {
    const svg = icon('home', 24);
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="24"');
    expect(svg).toContain(ICON_PATHS.home);
  });

  test('falls back to the tag icon for unknown names', () => {
    const svg = icon('does-not-exist');
    expect(svg).toContain(ICON_PATHS.tag);
  });

  test('adds extra class when provided', () => {
    const svg = icon('plus', 18, 'is-big');
    expect(svg).toContain('class="ico is-big"');
  });

  test('normalizeText lowercases and strips accents', () => {
    expect(normalizeText('Alquiler')).toBe('alquiler');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
  });

  test('categoryIconName matches known category keywords', () => {
    expect(categoryIconName({ nombre: 'Alquiler' })).toBe('home');
    expect(categoryIconName({ nombre: 'Super Mercado' })).toBe('basket');
    expect(categoryIconName({ nombre: 'Gimnasio' })).toBe('dumbbell');
  });

  test('categoryIconName falls back to parent name, then to tag', () => {
    expect(categoryIconName({ nombre: 'Otros' }, { nombre: 'Salud' })).toBe('heart');
    expect(categoryIconName({ nombre: 'Algo raro' })).toBe('tag');
    expect(categoryIconName({}, {})).toBe('tag');
  });
});
