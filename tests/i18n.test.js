import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, TRANSLATIONS, t } from '../src/i18n.js';

test('all languages define every English translation key with non-empty strings', () => {
  const baseKeys = Object.keys(TRANSLATIONS.en);
  assert.ok(baseKeys.length >= 60, `Expected >= 60 keys, got ${baseKeys.length}`);

  for (const lang of LANGUAGES) {
    const dict = TRANSLATIONS[lang.id];
    assert.ok(dict, `Missing dictionary for ${lang.id}`);
    for (const key of baseKeys) {
      assert.equal(typeof dict[key], 'string', `Missing key "${key}" in locale "${lang.id}"`);
      assert.ok(dict[key].trim().length > 0, `Empty key "${key}" in locale "${lang.id}"`);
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
