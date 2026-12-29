import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkDocumentText,
  computeContentHash,
  normalizeRagText,
  slugifyDocTitle,
} from './ragAdminService.ts';

test('normalizeRagText trims whitespace and collapses excess blank lines', () => {
  const out = normalizeRagText('  Goa   guide\r\n\r\n\r\nBest season: Nov-Feb\t\t');
  assert.equal(out, 'Goa guide\n\nBest season: Nov-Feb');
});

test('chunkDocumentText keeps short documents intact and splits long documents with overlap', () => {
  const shortText = 'Charminar is a historic monument in Hyderabad built in 1591.';
  assert.deepEqual(chunkDocumentText(shortText, 500, 50), [shortText]);

  const sentence = 'Goa beaches are busiest between November and February with mild tropical weather. ';
  const longText = sentence.repeat(20);
  const chunks = chunkDocumentText(longText, 300, 60);
  assert.ok(chunks.length >= 4);
  for (const c of chunks) {
    assert.ok(c.length <= 380);
  }
});

test('computeContentHash is deterministic and ignores extra whitespace', () => {
  const h1 = computeContentHash('Visit   Marina Bay\r\n\r\nin Singapore');
  const h2 = computeContentHash('Visit Marina Bay\n\nin Singapore');
  assert.equal(h1, h2);
  assert.equal(h1.length, 32);
});

test('slugifyDocTitle creates clean URL-safe keys', () => {
  assert.equal(slugifyDocTitle('Goa Monsoon Safety & Tips! (2026)'), 'goa-monsoon-safety-tips-2026');
});
