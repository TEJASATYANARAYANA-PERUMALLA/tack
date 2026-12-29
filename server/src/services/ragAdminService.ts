import crypto from 'node:crypto';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { ragKnowledgeChunks } from '../../../src/db/schema.ts';
import { assessPromptInjectionRisk } from '../security/aiSecurity.ts';
import {
  computeHybridRagScore,
  computeLexicalScore,
  createEmbeddingProvider,
  ensureRagKnowledgeSeeded,
  tokenizeForRag,
} from './mapRagService.ts';

export const MAX_RAG_DOC_BYTES = 40_000;
const CHUNK_TARGET_CHARS = 750;
const CHUNK_OVERLAP_CHARS = 120;

export function normalizeRagText(raw: string): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Pure paragraph/sentence-aware overlapping chunker for RAG document ingestion.
 */
export function chunkDocumentText(
  rawText: string,
  targetChars = CHUNK_TARGET_CHARS,
  overlapChars = CHUNK_OVERLAP_CHARS
): string[] {
  const cleaned = normalizeRagText(rawText);
  if (!cleaned) return [];
  if (cleaned.length <= targetChars) return [cleaned];

  const paragraphs = cleaned.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (para.length > targetChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      // Split long paragraph cleanly on sentence boundaries
      const sentences = para.split(/(?<=[.!?])\s+/);
      let buf = '';
      for (const s of sentences) {
        if ((buf + ' ' + s).trim().length > targetChars && buf) {
          chunks.push(buf.trim());
          const tail = buf.slice(Math.max(0, buf.length - overlapChars)).trim();
          buf = (tail ? `${tail} ` : '') + s;
        } else {
          buf = (buf ? `${buf} ` : '') + s;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
      continue;
    }

    if ((current + '\n\n' + para).trim().length > targetChars && current) {
      chunks.push(current.trim());
      const tail = current.slice(Math.max(0, current.length - overlapChars)).trim();
      current = (tail ? `${tail}\n\n` : '') + para;
    } else {
      current = (current ? `${current}\n\n` : '') + para;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks.slice(0, 40);
}

export function slugifyDocTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'doc';
}

export function computeContentHash(text: string): string {
  return crypto.createHash('sha256').update(normalizeRagText(text)).digest('hex').slice(0, 32);
}

export async function listRagDocuments(params: {
  q?: string;
  country?: string;
  city?: string;
  entityType?: string;
  limit?: number;
  offset?: number;
}) {
  await ensureRagKnowledgeSeeded();
  const limit = Math.min(100, Math.max(5, params.limit ?? 30));
  const offset = Math.max(0, params.offset ?? 0);

  const conditions = [];
  if (params.country?.trim()) {
    conditions.push(ilike(ragKnowledgeChunks.country, `%${params.country.trim()}%`));
  }
  if (params.city?.trim()) {
    conditions.push(ilike(ragKnowledgeChunks.city, `%${params.city.trim()}%`));
  }
  if (params.entityType?.trim()) {
    conditions.push(eq(ragKnowledgeChunks.entityType, params.entityType.trim()));
  }
  if (params.q?.trim()) {
    const term = `%${params.q.trim()}%`;
    conditions.push(
      or(
        ilike(ragKnowledgeChunks.title, term),
        ilike(ragKnowledgeChunks.content, term),
        ilike(ragKnowledgeChunks.sourceName, term)
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, statsRows, countriesRows] = await Promise.all([
    db
      .select({
        id: ragKnowledgeChunks.id,
        chunkKey: ragKnowledgeChunks.chunkKey,
        entityType: ragKnowledgeChunks.entityType,
        entityKey: ragKnowledgeChunks.entityKey,
        title: ragKnowledgeChunks.title,
        content: ragKnowledgeChunks.content,
        city: ragKnowledgeChunks.city,
        region: ragKnowledgeChunks.region,
        country: ragKnowledgeChunks.country,
        sourceName: ragKnowledgeChunks.sourceName,
        sourceUrl: ragKnowledgeChunks.sourceUrl,
        contentHash: ragKnowledgeChunks.contentHash,
        hasEmbedding: sql<boolean>`${ragKnowledgeChunks.embeddingJson} is not null`,
        updatedAt: ragKnowledgeChunks.updatedAt,
      })
      .from(ragKnowledgeChunks)
      .where(whereClause)
      .orderBy(desc(ragKnowledgeChunks.updatedAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        totalChunks: sql<number>`count(*)::int`,
        embeddedChunks: sql<number>`count(*) filter (where ${ragKnowledgeChunks.embeddingJson} is not null)::int`,
        customDocs: sql<number>`count(*) filter (where ${ragKnowledgeChunks.chunkKey} like 'doc:%')::int`,
        countriesCount: sql<number>`count(distinct nullif(${ragKnowledgeChunks.country}, ''))::int`,
      })
      .from(ragKnowledgeChunks),
    db
      .select({
        country: ragKnowledgeChunks.country,
        count: sql<number>`count(*)::int`,
      })
      .from(ragKnowledgeChunks)
      .where(sql`nullif(${ragKnowledgeChunks.country}, '') is not null`)
      .groupBy(ragKnowledgeChunks.country)
      .orderBy(desc(sql`count(*)`))
      .limit(30),
  ]);

  return {
    items: rows,
    stats: {
      ...(statsRows[0] ?? { totalChunks: 0, embeddedChunks: 0, customDocs: 0, countriesCount: 0 }),
      retrieverMode: 'postgresql-hybrid-lexical+optional-gemini-embedding',
      vectorExtensionNote:
        'pgvector is not required; embeddings are stored cleanly in PostgreSQL JSONB with lexical fallback.',
    },
    countries: countriesRows,
  };
}

export async function ingestRagDocument(input: {
  title: string;
  content: string;
  country?: string;
  city?: string;
  region?: string;
  entityType?: string;
  sourceName: string;
  sourceUrl?: string;
  createdByEmail?: string;
}): Promise<{
  ok: boolean;
  duplicate?: boolean;
  blockedReason?: string;
  entityKey?: string;
  chunksCreated: number;
  embeddedCount: number;
}> {
  const cleanedContent = normalizeRagText(input.content);
  if (Buffer.byteLength(cleanedContent, 'utf8') > MAX_RAG_DOC_BYTES) {
    return {
      ok: false,
      blockedReason: `Document exceeds maximum allowed size (${MAX_RAG_DOC_BYTES / 1000} KB).`,
      chunksCreated: 0,
      embeddedCount: 0,
    };
  }
  if (cleanedContent.length < 20) {
    return {
      ok: false,
      blockedReason: 'Document content must contain at least 20 meaningful characters.',
      chunksCreated: 0,
      embeddedCount: 0,
    };
  }

  // Prompt-injection guard on ingested knowledge
  const safety = assessPromptInjectionRisk(`${input.title}\n${cleanedContent}`);
  if (!safety.allowed) {
    return {
      ok: false,
      blockedReason: 'Document rejected because it contains disallowed instruction-override patterns.',
      chunksCreated: 0,
      embeddedCount: 0,
    };
  }

  const fullHash = computeContentHash(`${input.title}|${cleanedContent}`);
  const existingDup = await db
    .select({ id: ragKnowledgeChunks.id, chunkKey: ragKnowledgeChunks.chunkKey })
    .from(ragKnowledgeChunks)
    .where(eq(ragKnowledgeChunks.contentHash, fullHash))
    .limit(1);

  if (existingDup.length > 0) {
    return {
      ok: true,
      duplicate: true,
      entityKey: existingDup[0].chunkKey,
      chunksCreated: 0,
      embeddedCount: 0,
    };
  }

  const chunks = chunkDocumentText(cleanedContent);
  const slug = `${slugifyDocTitle(input.title)}-${fullHash.slice(0, 8)}`;
  const entityKey = `doc:${slug}`;

  // Attempt optional embeddings using existing Gemini embedding provider (fails soft)
  const embedProvider = createEmbeddingProvider();
  const vectors = embedProvider.available ? await embedProvider.embed(chunks.slice(0, 8)) : null;
  let embeddedCount = 0;

  const values: Array<typeof ragKnowledgeChunks.$inferInsert> = chunks.map((chunkText, idx) => {
    const vec = vectors && vectors[idx]?.length ? vectors[idx] : null;
    if (vec) embeddedCount += 1;
    return {
      chunkKey: `${entityKey}:${idx + 1}`,
      entityType: input.entityType?.trim() || 'guide',
      entityKey,
      title: chunks.length > 1 ? `${input.title.trim()} (${idx + 1}/${chunks.length})` : input.title.trim(),
      content: chunkText,
      city: input.city?.trim() ?? '',
      region: input.region?.trim() ?? '',
      country: input.country?.trim() ?? '',
      sourceName: input.sourceName.trim(),
      sourceUrl: input.sourceUrl?.trim() ?? '',
      contentHash: idx === 0 ? fullHash : computeContentHash(`${slug}:${idx}:${chunkText}`),
      embeddingJson: vec,
      metadataJson: {
        uploadedBy: input.createdByEmail ?? 'admin',
        chunkIndex: idx + 1,
        totalChunks: chunks.length,
        verifiedSource: Boolean(input.sourceUrl?.trim()),
      },
    };
  });

  await db.insert(ragKnowledgeChunks).values(values);

  return {
    ok: true,
    duplicate: false,
    entityKey,
    chunksCreated: values.length,
    embeddedCount,
  };
}

export async function updateRagDocumentChunk(
  id: string,
  patch: {
    title?: string;
    content?: string;
    city?: string;
    country?: string;
    sourceName?: string;
    sourceUrl?: string;
  }
) {
  if (patch.content) {
    const safety = assessPromptInjectionRisk(`${patch.title ?? ''}\n${patch.content}`);
    if (!safety.allowed) {
      throw new Error('Updated content rejected by prompt-safety filter.');
    }
  }

  const updateFields: Partial<typeof ragKnowledgeChunks.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (patch.title !== undefined) updateFields.title = patch.title.trim();
  if (patch.city !== undefined) updateFields.city = patch.city.trim();
  if (patch.country !== undefined) updateFields.country = patch.country.trim();
  if (patch.sourceName !== undefined) updateFields.sourceName = patch.sourceName.trim();
  if (patch.sourceUrl !== undefined) updateFields.sourceUrl = patch.sourceUrl.trim();
  if (patch.content !== undefined) {
    const norm = normalizeRagText(patch.content);
    updateFields.content = norm;
    updateFields.contentHash = computeContentHash(norm);
  }

  const [updated] = await db
    .update(ragKnowledgeChunks)
    .set(updateFields)
    .where(eq(ragKnowledgeChunks.id, id))
    .returning();

  return updated ?? null;
}

export async function deleteRagDocumentChunk(id: string): Promise<boolean> {
  const deleted = await db
    .delete(ragKnowledgeChunks)
    .where(eq(ragKnowledgeChunks.id, id))
    .returning({ id: ragKnowledgeChunks.id });
  return deleted.length > 0;
}

/**
 * Metadata-filtered RAG retrieval (country + city + lexical ranking + honest empty fallback).
 */
export async function searchRagWithMetadata(params: {
  q: string;
  country?: string;
  city?: string;
  limit?: number;
}) {
  await ensureRagKnowledgeSeeded();
  const limit = Math.min(12, Math.max(1, params.limit ?? 6));
  const tokens = tokenizeForRag(params.q);
  if (tokens.length === 0) {
    return { results: [], sourceCount: 0, fallbackNotice: 'Enter a more specific travel query.' };
  }

  const conditions = [];
  if (params.country?.trim()) {
    conditions.push(ilike(ragKnowledgeChunks.country, `%${params.country.trim()}%`));
  }
  if (params.city?.trim()) {
    conditions.push(ilike(ragKnowledgeChunks.city, `%${params.city.trim()}%`));
  }

  const candidates = await db
    .select({
      chunkKey: ragKnowledgeChunks.chunkKey,
      entityType: ragKnowledgeChunks.entityType,
      title: ragKnowledgeChunks.title,
      content: ragKnowledgeChunks.content,
      city: ragKnowledgeChunks.city,
      country: ragKnowledgeChunks.country,
      sourceName: ragKnowledgeChunks.sourceName,
      sourceUrl: ragKnowledgeChunks.sourceUrl,
      embeddingJson: ragKnowledgeChunks.embeddingJson,
      updatedAt: ragKnowledgeChunks.updatedAt,
    })
    .from(ragKnowledgeChunks)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .limit(750);

  const hasEmbeddings = candidates.some(
    (r) => Array.isArray(r.embeddingJson) && r.embeddingJson.length > 0
  );
  let queryEmbedding: number[] | null = null;
  if (hasEmbeddings) {
    const provider = createEmbeddingProvider();
    if (provider.available) {
      const vecs = await provider.embed([params.q]);
      queryEmbedding = vecs?.[0] ?? null;
    }
  }

  const scored = candidates
    .map(({ embeddingJson, ...row }) => {
      const lexical = computeLexicalScore(tokens, `${row.content} ${row.city} ${row.country}`, row.title);
      const score = computeHybridRagScore({
        lexicalScore: lexical,
        queryEmbedding,
        docEmbedding: Array.isArray(embeddingJson) ? embeddingJson : null,
      });
      return {
        ...row,
        score: Number(score.toFixed(3)),
      };
    })
    .filter((r) => r.score >= (queryEmbedding ? 1.5 : 0.45))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    results: scored,
    sourceCount: scored.length,
    retrieverMode: queryEmbedding ? 'hybrid-lexical+vector' : 'lexical-only',
    fallbackNotice:
      scored.length === 0
        ? 'No matching grounded knowledge documents found for this query and filter.'
        : null,
  };
}
