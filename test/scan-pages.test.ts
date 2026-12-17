/**
 * A PDF sent to the AI as pictures of its pages (lib/scan-pages.ts), December 2026: so the backup AI
 * services can read a PDF bill when Google is busy.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_SCAN_PAGES, SCAN_BODY_BUDGET, cleanScanPages, pagesNote, pagesThatFit } from '../lib/scan-pages';

test('the leading pages that fit beside the PDF are sent, at most four', () => {
  assert.equal(pagesThatFit([300, 300, 300], 1000), 3);
  assert.equal(pagesThatFit([600, 500, 100], 1000), 1, 'stops at the first page that does not fit, so pages stay in order');
  assert.equal(pagesThatFit([1200], 1000), 0);
  assert.equal(pagesThatFit([], 1000), 0);
  assert.equal(pagesThatFit([1, 1, 1, 1, 1, 1], 1000), MAX_SCAN_PAGES);
});

test('only page pictures are accepted from the browser, and never more than the request can carry', () => {
  const page = { base64: '/9j/4AAQSkZJRgABAQ', mimeType: 'image/jpeg' };
  assert.deepEqual(cleanScanPages([page, { ...page, mimeType: 'image/png' }]), [page, { ...page, mimeType: 'image/png' }]);
  assert.deepEqual(cleanScanPages([{ ...page, mimeType: 'application/pdf' }, { base64: '', mimeType: 'image/jpeg' }, null, 'x', { ...page, base64: '<script>' }]), []);
  assert.equal(cleanScanPages(Array.from({ length: 9 }, () => page)).length, MAX_SCAN_PAGES);
  assert.deepEqual(cleanScanPages([{ base64: 'A'.repeat(SCAN_BODY_BUDGET + 1), mimeType: 'image/jpeg' }]), [], 'too large together: none');
  assert.deepEqual(cleanScanPages(undefined), []);
  assert.deepEqual(cleanScanPages({ base64: 'x' }), []);
});

test('the AI is told when a document comes as several pages', () => {
  assert.equal(pagesNote(0), '');
  assert.equal(pagesNote(1), '');
  assert.match(pagesNote(3), /3 pictures, one per page, in order/);
});
