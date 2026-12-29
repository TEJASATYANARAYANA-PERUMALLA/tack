import { eq, isNull, sql } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import { ragKnowledgeChunks } from '../src/db/schema.ts';
import { createEmbeddingProvider } from '../server/src/services/mapRagService.ts';

const BATCH_SIZE = 12;
const MAX_CHUNKS_ARG = Number(process.argv[2] ?? 120);
const MAX_CHUNKS = Number.isFinite(MAX_CHUNKS_ARG) && MAX_CHUNKS_ARG > 0 ? Math.min(1000, MAX_CHUNKS_ARG) : 120;

async function main() {
  const provider = createEmbeddingProvider();
  if (!provider.available) {
    console.log(JSON.stringify({ ok: false, reason: 'GEMINI_API_KEY not configured' }));
    return;
  }

  // Prioritize curated Smart Planner Indian city knowledge chunks first, then remaining catalog chunks
  const pending = await db
    .select({
      id: ragKnowledgeChunks.id,
      chunkKey: ragKnowledgeChunks.chunkKey,
      title: ragKnowledgeChunks.title,
      city: ragKnowledgeChunks.city,
      country: ragKnowledgeChunks.country,
      content: ragKnowledgeChunks.content,
    })
    .from(ragKnowledgeChunks)
    .where(isNull(ragKnowledgeChunks.embeddingJson))
    .orderBy(
      sql`CASE WHEN ${ragKnowledgeChunks.chunkKey} LIKE 'yatra-city:%' THEN 0 ELSE 1 END`,
      ragKnowledgeChunks.chunkKey
    )
    .limit(MAX_CHUNKS);

  if (pending.length === 0) {
    console.log(JSON.stringify({ ok: true, embedded: 0, message: 'All RAG chunks already have embeddings.' }));
    return;
  }

  let embedded = 0;
  let failedBatches = 0;

  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const batch = pending.slice(i, i + BATCH_SIZE);
    const texts = batch.map((row) =>
      `${row.title} (${[row.city, row.country].filter(Boolean).join(', ')}): ${row.content}`.slice(0, 1200)
    );
    const vectors = await provider.embed(texts);
    if (!vectors || vectors.length !== batch.length) {
      failedBatches += 1;
      continue;
    }

    for (let j = 0; j < batch.length; j += 1) {
      const vec = vectors[j];
      if (!Array.isArray(vec) || vec.length !== 768) continue;
      await db
        .update(ragKnowledgeChunks)
        .set({
          embeddingModel: provider.code,
          embeddingJson: vec,
          updatedAt: new Date(),
        })
        .where(eq(ragKnowledgeChunks.id, batch[j].id));
      embedded += 1;
    }
  }

  const [totals] = await db
    .select({
      total: sql<number>`count(*)::int`,
      withEmbedding: sql<number>`count(*) filter (where ${ragKnowledgeChunks.embeddingJson} is not null)::int`,
    })
    .from(ragKnowledgeChunks);

  console.log(
    JSON.stringify(
      {
        ok: true,
        model: provider.code,
        dimensions: 768,
        embeddedNow: embedded,
        failedBatches,
        totals,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('Backfill failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
