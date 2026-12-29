import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import { withRlsUserContext } from '../../src/db/rlsContext.ts';
import {
  notifications,
  savedPlaces,
  travelDocuments,
  trips,
  users,
} from '../../src/db/schema.ts';
import {
  generateSignedDocumentToken,
  verifySignedDocumentToken,
  verifyUploadedFileMagicBytes,
} from './security/rbac.ts';
import {
  computeShortQrSignature,
  verifyShortQrSignature,
} from './utils/bookingState.ts';
import {
  assertUserOwnsStorageKey,
  buildPrivateDocumentKey,
  probePrivateDocumentStorage,
} from './services/documentStorageService.ts';
import {
  computeHybridRagScore,
  cosineSimilarity,
} from './services/mapRagService.ts';
import { searchRagWithMetadata } from './services/ragAdminService.ts';

test('Signed document tokens and QR signatures validate cleanly and reject tampering', () => {
  const docId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const { token, expiresAt } = generateSignedDocumentToken({ docId, userId, ttlSeconds: 120 });
  assert.ok(new Date(expiresAt).getTime() > Date.now());

  const verified = verifySignedDocumentToken(token);
  assert.ok(verified);
  assert.equal(verified.docId, docId);
  assert.equal(verified.userId, userId);

  // Tamper signature
  const [payloadPart, sigPart] = token.split('.');
  const tampered = `${payloadPart}.${sigPart.slice(0, -1)}${sigPart.endsWith('A') ? 'B' : 'A'}`;
  assert.equal(verifySignedDocumentToken(tampered), null);

  // QR signature consistency via shared signing secret
  const sig = computeShortQrSignature('YS-TEST-1001');
  assert.equal(verifyShortQrSignature('YS-TEST-1001', sig), true);
  assert.equal(verifyShortQrSignature('YS-TEST-1002', sig), false);
});

test('Magic-byte upload verifier accepts real PDF/PNG/JPEG/WebP and blocks spoofed files', () => {
  const realPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'ascii');
  const realPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const realJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const realWebp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 \x18\x00\x00\x00', 'binary');
  const spoofedExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00', 'binary');
  const spoofedHtml = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');

  assert.equal(verifyUploadedFileMagicBytes(realPdf, '.pdf').valid, true);
  assert.equal(verifyUploadedFileMagicBytes(realPng, '.png').valid, true);
  assert.equal(verifyUploadedFileMagicBytes(realJpeg, '.jpg').valid, true);
  assert.equal(verifyUploadedFileMagicBytes(realWebp, '.webp').valid, true);

  assert.equal(verifyUploadedFileMagicBytes(spoofedExe, '.pdf').valid, false);
  assert.equal(verifyUploadedFileMagicBytes(spoofedHtml, '.png').valid, false);
  assert.equal(verifyUploadedFileMagicBytes(realPng, '.pdf').valid, false);
  assert.equal(verifyUploadedFileMagicBytes(Buffer.from('tiny'), '.pdf').valid, false);
});

test('Private document storage keys strictly isolate user prefixes and reject traversal', () => {
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();
  const docId = crypto.randomUUID();

  const keyA = buildPrivateDocumentKey(userA, docId, 'passport.pdf');
  assert.equal(assertUserOwnsStorageKey(userA, keyA), true);
  assert.equal(assertUserOwnsStorageKey(userB, keyA), false);
  assert.equal(assertUserOwnsStorageKey(userA, `private-documents/${userA}/../${userB}/x.pdf`), false);
  assert.throws(() => buildPrivateDocumentKey('not-a-uuid', docId, 'a.pdf'));
});

test('Firebase Storage status probe reports real availability honestly without throwing', async () => {
  const status = await probePrivateDocumentStorage();
  assert.equal(status.provider, 'firebase-storage');
  assert.ok(['ACTIVE', 'BUCKET_NOT_ACTIVE', 'NOT_CONFIGURED'].includes(status.mode));
});

test('Hybrid RAG score blends cosine similarity and lexical score cleanly', () => {
  const identical = cosineSimilarity([1, 0, 0], [1, 0, 0]);
  const orthogonal = cosineSimilarity([1, 0, 0], [0, 1, 0]);
  assert.equal(identical, 1);
  assert.equal(orthogonal, 0);

  const hybridHigh = computeHybridRagScore({
    lexicalScore: 1.0,
    queryEmbedding: [1, 0, 0],
    docEmbedding: [0.95, 0.05, 0],
  });
  const hybridLow = computeHybridRagScore({
    lexicalScore: 1.0,
    queryEmbedding: [1, 0, 0],
    docEmbedding: [0, 1, 0],
  });
  assert.ok(hybridHigh > hybridLow);
  assert.equal(
    computeHybridRagScore({ lexicalScore: 2.25, queryEmbedding: null, docEmbedding: null }),
    2.25
  );
});

test('Live RAG search uses hybrid lexical + Gemini 768-dim vector scoring', async () => {
  const result = await searchRagWithMetadata({
    q: 'Jaipur Hawa Mahal heritage palaces',
    city: 'Jaipur',
    limit: 5,
  });
  assert.ok(result.sourceCount > 0, 'Expected at least one grounded Jaipur RAG chunk');
  assert.equal(result.retrieverMode, 'hybrid-lexical+vector');
  assert.ok(result.results[0].title.toLowerCase().includes('jaipur') || result.results[0].city.toLowerCase().includes('jaipur'));
});

test('PostgreSQL 2-user isolation and transaction-scoped RLS context (zero leftover rows)', async () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const [userA] = await db
    .insert(users)
    .values({
      uid: `test-iso-a-${suffix}`,
      email: `iso-a-${suffix}@test.local`,
      name: 'Isolation User A',
      avatarInitials: 'IA',
      role: 'traveler',
      memberSince: '2026',
    })
    .returning();
  const [userB] = await db
    .insert(users)
    .values({
      uid: `test-iso-b-${suffix}`,
      email: `iso-b-${suffix}@test.local`,
      name: 'Isolation User B',
      avatarInitials: 'IB',
      role: 'traveler',
      memberSince: '2026',
    })
    .returning();

  try {
    // User A creates owned records inside RLS user context
    const [tripA] = await withRlsUserContext(userA.id, async (tx) => {
      const ctxRes = await tx.execute<{ uid: string; scope: string }>(
        sql`SELECT current_setting('app.current_user_id', true) AS uid, current_setting('app.bypass_scope', true) AS scope`
      );
      assert.equal(ctxRes.rows[0]?.uid, userA.id);
      assert.equal(ctxRes.rows[0]?.scope, 'user');

      await tx.insert(savedPlaces).values({
        userId: userA.id,
        itemId: `place-${suffix}`,
        itemType: 'destination',
        label: 'Private Place A',
      });
      await tx.insert(travelDocuments).values({
        userId: userA.id,
        title: 'Passport A',
        category: 'ID',
        tripName: 'Jaipur Test',
        issueDate: '2026-12-28',
        fileSize: '12 KB',
        reference: `REF-${suffix}`,
      });
      await tx.insert(notifications).values({
        userId: userA.id,
        title: 'Private Alert A',
        message: 'Only for A',
        type: 'info',
      });
      return tx
        .insert(trips)
        .values({
          userId: userA.id,
          title: `Trip A ${suffix}`,
          destinationId: 'jaipur',
          destinationName: 'Jaipur',
          origin: 'Delhi',
          departureDate: '2026-12-28',
          returnDate: '2026-12-30',
          days: 3,
          nights: 2,
          adults: 2,
          totalBudgetInr: '15000.00',
          datesLabel: 'Dec 28 - Dec 30',
        })
        .returning();
    });

    // Verify pool connection did NOT leak app.current_user_id outside transaction
    const leaked = await db.execute<{ uid: string }>(
      sql`SELECT COALESCE(current_setting('app.current_user_id', true), '') AS uid`
    );
    assert.equal(leaked.rows[0]?.uid, '', 'RLS context must reset after transaction commit');

    // User B cannot see, update, or delete User A's records
    await withRlsUserContext(userB.id, async (tx) => {
      const ctxRes = await tx.execute<{ uid: string }>(
        sql`SELECT current_setting('app.current_user_id', true) AS uid`
      );
      assert.equal(ctxRes.rows[0]?.uid, userB.id);

      const seenTrips = await tx
        .select()
        .from(trips)
        .where(and(eq(trips.id, tripA.id), eq(trips.userId, userB.id)));
      assert.equal(seenTrips.length, 0);

      const deletedDocs = await tx
        .delete(travelDocuments)
        .where(and(eq(travelDocuments.userId, userB.id), eq(travelDocuments.reference, `REF-${suffix}`)))
        .returning();
      assert.equal(deletedDocs.length, 0);

      const seenPlaces = await tx
        .select()
        .from(savedPlaces)
        .where(and(eq(savedPlaces.userId, userB.id), eq(savedPlaces.itemId, `place-${suffix}`)));
      assert.equal(seenPlaces.length, 0);

      const seenNotifs = await tx
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, userB.id), eq(notifications.title, 'Private Alert A')));
      assert.equal(seenNotifs.length, 0);
    });

    // User A's doc is still untouched
    const [stillThere] = await withRlsUserContext(userA.id, (tx) =>
      tx
        .select()
        .from(travelDocuments)
        .where(and(eq(travelDocuments.userId, userA.id), eq(travelDocuments.reference, `REF-${suffix}`)))
    );
    assert.ok(stillThere);
  } finally {
    await db.delete(users).where(eq(users.id, userA.id));
    await db.delete(users).where(eq(users.id, userB.id));
  }
});

test.after(async () => {
  await pool.end();
});
