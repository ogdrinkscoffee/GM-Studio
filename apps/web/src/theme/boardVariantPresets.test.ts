import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARVED_WOOD_PRESETS,
  ELECTRIC_VARIANTS,
  HAIRLINE_VARIANTS,
  getCarvedWoodLabel,
  getElectricVariantLabel,
  getHairlineVariantLabel,
  normalizeCarvedWoodId,
  normalizeElectricVariantId,
  normalizeHairlineVariantId
} from './boardVariantPresets';

test('HAIRLINE_VARIANTS exposes Standard and Inverted polarity options', () => {
  assert.deepEqual(
    HAIRLINE_VARIANTS.map(v => v.id),
    ['standard', 'inverted']
  );
  assert.deepEqual(
    HAIRLINE_VARIANTS.map(v => v.label),
    ['Standard', 'Inverted']
  );
  assert.equal(getHairlineVariantLabel('standard'), 'Standard');
  assert.equal(getHairlineVariantLabel('inverted'), 'Inverted');
});

test('ELECTRIC_VARIANTS exposes Blue & Yellow and Yellow & Blue polarity options', () => {
  assert.deepEqual(
    ELECTRIC_VARIANTS.map(v => v.id),
    ['standard', 'inverted']
  );
  assert.deepEqual(
    ELECTRIC_VARIANTS.map(v => v.label),
    ['Blue & Yellow', 'Yellow & Blue']
  );
  assert.equal(getElectricVariantLabel('standard'), 'Blue & Yellow');
  assert.equal(getElectricVariantLabel('inverted'), 'Yellow & Blue');
});

test('CARVED_WOOD_PRESETS exposes Walnut (default), Oak, and Ebony', () => {
  assert.deepEqual(
    CARVED_WOOD_PRESETS.map(p => p.id),
    ['walnut', 'oak', 'ebony']
  );
  assert.deepEqual(
    CARVED_WOOD_PRESETS.map(p => p.label),
    ['Walnut', 'Oak', 'Ebony']
  );
  assert.equal(getCarvedWoodLabel('walnut'), 'Walnut');
  assert.equal(getCarvedWoodLabel('oak'), 'Oak');
  assert.equal(getCarvedWoodLabel('ebony'), 'Ebony');
});

test('variant normalizers handle valid, padded/uppercase, and invalid inputs safely', () => {
  assert.equal(normalizeHairlineVariantId('inverted'), 'inverted');
  assert.equal(normalizeHairlineVariantId(' INVERTED '), 'inverted');
  assert.equal(normalizeHairlineVariantId('unknown'), 'standard');
  assert.equal(normalizeHairlineVariantId(null), 'standard');

  assert.equal(normalizeElectricVariantId('inverted'), 'inverted');
  assert.equal(normalizeElectricVariantId(' INVERTED '), 'inverted');
  assert.equal(normalizeElectricVariantId('other'), 'standard');
  assert.equal(normalizeElectricVariantId(undefined), 'standard');

  assert.equal(normalizeCarvedWoodId('oak'), 'oak');
  assert.equal(normalizeCarvedWoodId(' EBONY '), 'ebony');
  assert.equal(normalizeCarvedWoodId('walnut'), 'walnut');
  assert.equal(normalizeCarvedWoodId('mahogany'), 'walnut');
  assert.equal(normalizeCarvedWoodId(123), 'walnut');
});
