import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, TRANSLATIONS, t } from '../src/i18n.js';
import { PIECE_LABELS, BOARD_LABELS, BG_LABELS } from '../src/themeI18n.js';
import { PIECE_SETS, BOARD_THEMES, BACKGROUND_THEMES } from '../src/themes.js';

test('all languages define every English translation key with non-empty strings', () => {
  const baseKeys = Object.keys(TRANSLATIONS.en);
  assert.ok(baseKeys.length >= 100, `Expected >= 100 keys, got ${baseKeys.length}`);

  for (const lang of LANGUAGES) {
    const dict = TRANSLATIONS[lang.id];
    assert.ok(dict, `Missing dictionary for ${lang.id}`);
    for (const key of baseKeys) {
      assert.equal(typeof dict[key], 'string', `Missing key "${key}" in locale "${lang.id}"`);
      assert.ok(dict[key].trim().length > 0, `Empty key "${key}" in locale "${lang.id}"`);
    }
  }
});

test('all piece sets, board themes, and wallpapers have translations in all 4 languages', () => {
  for (const s of PIECE_SETS) {
    for (const l of LANGUAGES) {
      assert.ok(PIECE_LABELS[s.id]?.[l.id]?.trim(), `Missing piece label ${s.id} (${l.id})`);
    }
  }
  for (const b of BOARD_THEMES) {
    for (const l of LANGUAGES) {
      assert.ok(BOARD_LABELS[b.id]?.[l.id]?.trim(), `Missing board label ${b.id} (${l.id})`);
    }
  }
  for (const bg of BACKGROUND_THEMES) {
    for (const l of LANGUAGES) {
      assert.ok(BG_LABELS[bg.id]?.[l.id]?.trim(), `Missing background label ${bg.id} (${l.id})`);
    }
  }
});

test('t() falls back gracefully to English and key name', () => {
  assert.equal(t('hi', 'nav_games'), 'खेल');
  assert.equal(t('sa', 'nav_settings'), 'विन्यासः');
  assert.equal(t('sat', 'nav_games'), 'ᱠᱷᱮᱞᱠᱚ');
  assert.equal(t('unknown', 'nav_games'), 'Games');
  assert.equal(t('en', 'nonexistent_key', 'Fallback'), 'Fallback');
});
