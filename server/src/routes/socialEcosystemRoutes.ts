import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import {
  auditLogs,
  bookings,
  communityMembers,
  contentReports,
  expenses,
  expenseSettlements,
  expenseSplits,
  groupInvitations,
  groupMessages,
  groupPollOptions,
  groupPolls,
  groupPollVotes,
  referralCodes,
  referralEvents,
  socialComments,
  socialConnections,
  socialFollowers,
  socialProfiles,
  socialReactions,
  travelCommunities,
  travelJournalEntries,
  travelPosts,
  travelReviews,
  travelRewardsLedger,
  tripMembers,
  trips,
} from '../../../src/db/schema.ts';
import { requireAdmin, requireAuth, optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  awardRewardPointsIdempotent,
  calculateExpenseSplits,
  computeEarnedBadges,
  emitGroupUpdate,
  ensureDefaultCommunitiesSeeded,
  evaluateGroupRolePermission,
  generateReferralCode,
  getAdminModerationOverview,
  getGroupWorkspaceSnapshot,
  getUserGroupMembership,
  socialEventBus,
  validateReferralEligibility,
} from '../services/socialEcosystemService.ts';

export const socialEcosystemRouter = express.Router();

const asyncHandler =
  (fn: (req: AuthRequest, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthRequest, res).catch(next);
  };

const uuidSchema = z.string().uuid();

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function makeSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

// ===========================================================================
// 1. Public Social Discovery (Strictly privacy-safe: NO emails, phones, docs)
// ===========================================================================

socialEcosystemRouter.get(
  '/social/feed',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const destination = typeof req.query['destination'] === 'string' ? req.query['destination'].trim() : '';

    const conditions = [
      eq(travelPosts.visibility, 'PUBLIC'),
      eq(travelPosts.moderationStatus, 'APPROVED'),
      isNull(travelPosts.deletedAt),
    ];
    if (destination) {
      conditions.push(ilike(travelPosts.destinationName, `%${destination}%`));
    }
    if (q) {
      conditions.push(
        or(
          ilike(travelPosts.title, `%${q}%`),
          ilike(travelPosts.body, `%${q}%`),
          ilike(travelPosts.destinationName, `%${q}%`)
        )!
      );
    }

    const posts = await db
      .select({
        id: travelPosts.id,
        authorUserId: travelPosts.authorUserId,
        destinationName: travelPosts.destinationName,
        title: travelPosts.title,
        body: travelPosts.body,
        visibility: travelPosts.visibility,
        createdAt: travelPosts.createdAt,
      })
      .from(travelPosts)
      .where(and(...conditions))
      .orderBy(desc(travelPosts.createdAt))
      .limit(40);

    const postIds = posts.map((p) => p.id);
    const authorIds = Array.from(new Set(posts.map((p) => p.authorUserId)));

    const [profiles, reactions, comments] = await Promise.all([
      authorIds.length > 0
        ? db
            .select({
              userId: socialProfiles.userId,
              username: socialProfiles.username,
              displayName: socialProfiles.displayName,
              homeCity: socialProfiles.homeCity,
              homeCountry: socialProfiles.homeCountry,
            })
            .from(socialProfiles)
            .where(inArray(socialProfiles.userId, authorIds))
        : [],
      postIds.length > 0
        ? db
            .select({
              postId: socialReactions.postId,
              kind: socialReactions.kind,
              userId: socialReactions.userId,
            })
            .from(socialReactions)
            .where(inArray(socialReactions.postId, postIds))
        : [],
      postIds.length > 0
        ? db
            .select({
              postId: socialComments.postId,
              count: sql<number>`count(*)::int`,
            })
            .from(socialComments)
            .where(and(inArray(socialComments.postId, postIds), isNull(socialComments.deletedAt)))
            .groupBy(socialComments.postId)
        : [],
    ]);

    const profileMap = new Map(profiles.map((pr) => [pr.userId, pr]));
    const commentCountMap = new Map(comments.map((c) => [c.postId, c.count]));
    const viewerId = req.dbUser?.id ?? null;

    res.json({
      posts: posts.map((p) => {
        const postReactions = reactions.filter((r) => r.postId === p.id);
        const likes = postReactions.filter((r) => r.kind === 'LIKE');
        const saves = postReactions.filter((r) => r.kind === 'SAVE');
        const prof = profileMap.get(p.authorUserId);
        return {
          ...p,
          author: {
            userId: p.authorUserId,
            username: prof?.username ?? 'traveller',
            displayName: prof?.displayName ?? 'TripMate Traveller',
            location: [prof?.homeCity, prof?.homeCountry].filter(Boolean).join(', '),
          },
          likesCount: likes.length,
          savesCount: saves.length,
          commentsCount: commentCountMap.get(p.id) ?? 0,
          likedByMe: viewerId ? likes.some((l) => l.userId === viewerId) : false,
          savedByMe: viewerId ? saves.some((s) => s.userId === viewerId) : false,
        };
      }),
      sourceNote: 'User-generated community stories (separate from official RAG travel guides).',
    });
  })
);

socialEcosystemRouter.get(
  '/social/communities',
  optionalAuth,
  asyncHandler(async (req, res) => {
    await ensureDefaultCommunitiesSeeded();
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    const conditions = [];
    if (category && category !== 'All') {
      conditions.push(eq(travelCommunities.category, category));
    }
    if (q) {
      conditions.push(
        or(
          ilike(travelCommunities.name, `%${q}%`),
          ilike(travelCommunities.description, `%${q}%`)
        )!
      );
    }

    const rows =
      conditions.length > 0
        ? await db.select().from(travelCommunities).where(and(...conditions)).orderBy(travelCommunities.name)
        : await db.select().from(travelCommunities).orderBy(travelCommunities.name);

    const viewerId = req.dbUser?.id ?? null;
    const myMemberships =
      viewerId
        ? await db
            .select({ communityId: communityMembers.communityId, role: communityMembers.role })
            .from(communityMembers)
            .where(eq(communityMembers.userId, viewerId))
        : [];
    const membershipMap = new Map(myMemberships.map((m) => [m.communityId, m.role]));

    res.json({
      communities: rows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        category: c.category,
        description: c.description,
        rules: c.rules,
        isPrivate: c.isPrivate,
        memberCount: c.memberCount,
        joined: membershipMap.has(c.id),
        myRole: membershipMap.get(c.id) ?? null,
      })),
    });
  })
);

socialEcosystemRouter.get(
  '/social/travellers',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const style = typeof req.query['style'] === 'string' ? req.query['style'].trim() : '';

    const conditions = [eq(socialProfiles.visibility, 'PUBLIC')];
    if (style && style !== 'All') {
      conditions.push(eq(socialProfiles.travelStyle, style));
    }
    if (q) {
      conditions.push(
        or(
          ilike(socialProfiles.displayName, `%${q}%`),
          ilike(socialProfiles.username, `%${q}%`),
          ilike(socialProfiles.homeCountry, `%${q}%`),
          ilike(socialProfiles.homeCity, `%${q}%`),
          ilike(socialProfiles.bio, `%${q}%`)
        )!
      );
    }

    const rows = await db
      .select({
        userId: socialProfiles.userId,
        username: socialProfiles.username,
        displayName: socialProfiles.displayName,
        bio: socialProfiles.bio,
        homeCountry: socialProfiles.homeCountry,
        homeCity: socialProfiles.homeCity,
        preferredLanguages: socialProfiles.preferredLanguages,
        travelStyle: socialProfiles.travelStyle,
        interests: socialProfiles.interests,
        favoriteDestinations: socialProfiles.favoriteDestinations,
        allowConnections: socialProfiles.allowConnections,
        allowGroupInvites: socialProfiles.allowGroupInvites,
      })
      .from(socialProfiles)
      .where(and(...conditions))
      .orderBy(desc(socialProfiles.updatedAt))
      .limit(40);

    const viewerId = req.dbUser?.id ?? null;
    const followingIds =
      viewerId
        ? new Set(
            (
              await db
                .select({ followingId: socialFollowers.followingId })
                .from(socialFollowers)
                .where(eq(socialFollowers.followerId, viewerId))
            ).map((f) => f.followingId)
          )
        : new Set<string>();

    res.json({
      travellers: rows.map((r) => ({
        ...r,
        isFollowing: followingIds.has(r.userId),
        isMe: viewerId === r.userId,
      })),
      privacyNotice: 'Only travellers who explicitly set their profile visibility to PUBLIC appear here. Emails, phone numbers, and private itineraries are never shared.',
    });
  })
);

socialEcosystemRouter.get(
  '/social/reviews',
  asyncHandler(async (req, res) => {
    const entityType = typeof req.query['entityType'] === 'string' ? req.query['entityType'].trim() : '';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    const conditions = [eq(travelReviews.moderationStatus, 'APPROVED')];
    if (entityType && entityType !== 'all') {
      conditions.push(eq(travelReviews.entityType, entityType));
    }
    if (q) {
      conditions.push(
        or(
          ilike(travelReviews.entityName, `%${q}%`),
          ilike(travelReviews.title, `%${q}%`),
          ilike(travelReviews.body, `%${q}%`)
        )!
      );
    }

    const rows = await db
      .select({
        id: travelReviews.id,
        authorUserId: travelReviews.authorUserId,
        entityType: travelReviews.entityType,
        entityName: travelReviews.entityName,
        countryCode: travelReviews.countryCode,
        rating: travelReviews.rating,
        title: travelReviews.title,
        body: travelReviews.body,
        visitDate: travelReviews.visitDate,
        helpfulCount: travelReviews.helpfulCount,
        verifiedBookingId: travelReviews.verifiedBookingId,
        createdAt: travelReviews.createdAt,
      })
      .from(travelReviews)
      .where(and(...conditions))
      .orderBy(desc(travelReviews.createdAt))
      .limit(40);

    const authorIds = Array.from(new Set(rows.map((r) => r.authorUserId)));
    const authors =
      authorIds.length > 0
        ? await db
            .select({ userId: socialProfiles.userId, displayName: socialProfiles.displayName, username: socialProfiles.username })
            .from(socialProfiles)
            .where(inArray(socialProfiles.userId, authorIds))
        : [];
    const authorMap = new Map(authors.map((a) => [a.userId, a]));

    res.json({
      reviews: rows.map((r) => ({
        id: r.id,
        entityType: r.entityType,
        entityName: r.entityName,
        countryCode: r.countryCode,
        rating: r.rating,
        title: r.title,
        body: r.body,
        visitDate: r.visitDate,
        helpfulCount: r.helpfulCount,
        isVerifiedBooking: Boolean(r.verifiedBookingId),
        createdAt: r.createdAt,
        author: authorMap.get(r.authorUserId) ?? { displayName: 'TripMate Traveller', username: 'traveller' },
      })),
    });
  })
);

socialEcosystemRouter.get(
  '/social/posts/:id/comments',
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid post ID.' });
      return;
    }

    const rows = await db
      .select({
        id: socialComments.id,
        postId: socialComments.postId,
        authorUserId: socialComments.authorUserId,
        parentCommentId: socialComments.parentCommentId,
        body: socialComments.body,
        createdAt: socialComments.createdAt,
      })
      .from(socialComments)
      .where(and(eq(socialComments.postId, parsedId.data), isNull(socialComments.deletedAt)))
      .orderBy(socialComments.createdAt)
      .limit(100);

    const authorIds = Array.from(new Set(rows.map((r) => r.authorUserId)));
    const profiles =
      authorIds.length > 0
        ? await db
            .select({ userId: socialProfiles.userId, displayName: socialProfiles.displayName, username: socialProfiles.username })
            .from(socialProfiles)
            .where(inArray(socialProfiles.userId, authorIds))
        : [];
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    res.json({
      comments: rows.map((r) => ({
        ...r,
        author: profileMap.get(r.authorUserId) ?? { displayName: 'TripMate Traveller', username: 'traveller' },
      })),
    });
  })
);

// ===========================================================================
// 2. Social Profiles, Follows & Consent-Based Connections (requireAuth)
// ===========================================================================

const updateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  displayName: z.string().trim().min(2).max(60),
  bio: z.string().trim().max(300).optional(),
  homeCountry: z.string().trim().max(60).optional(),
  homeCity: z.string().trim().max(60).optional(),
  preferredLanguages: z.array(z.string().trim().min(2).max(10)).max(8).optional(),
  travelStyle: z.string().trim().max(40).optional(),
  interests: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  favoriteDestinations: z.array(z.string().trim().min(1).max(50)).max(12).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PRIVATE'),
  allowConnections: z.boolean().optional(),
  allowMessages: z.boolean().optional(),
  allowGroupInvites: z.boolean().optional(),
  showHistory: z.boolean().optional(),
  showJournal: z.boolean().optional(),
});

socialEcosystemRouter.get(
  '/social/profile/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const [existing] = await db.select().from(socialProfiles).where(eq(socialProfiles.userId, userId)).limit(1);
    res.json({ profile: existing ?? null });
  })
);

socialEcosystemRouter.put(
  '/social/profile/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.', details: parsed.error.flatten() });
      return;
    }
    const user = req.dbUser!;
    const data = parsed.data;
    const [existing] = await db.select().from(socialProfiles).where(eq(socialProfiles.userId, user.id)).limit(1);

    const desiredUsername =
      data.username?.toLowerCase() ??
      existing?.username ??
      `${makeSlug(data.displayName).slice(0, 14) || 'traveller'}-${user.id.slice(0, 6)}`;

    if (existing) {
      const [updated] = await db
        .update(socialProfiles)
        .set({
          username: desiredUsername,
          displayName: data.displayName,
          bio: data.bio ?? existing.bio,
          homeCountry: data.homeCountry ?? existing.homeCountry,
          homeCity: data.homeCity ?? existing.homeCity,
          preferredLanguages: data.preferredLanguages ?? existing.preferredLanguages,
          travelStyle: data.travelStyle ?? existing.travelStyle,
          interests: data.interests ?? existing.interests,
          favoriteDestinations: data.favoriteDestinations ?? existing.favoriteDestinations,
          visibility: data.visibility,
          allowConnections: data.allowConnections ?? existing.allowConnections,
          allowMessages: data.allowMessages ?? existing.allowMessages,
          allowGroupInvites: data.allowGroupInvites ?? existing.allowGroupInvites,
          showHistory: data.showHistory ?? existing.showHistory,
          showJournal: data.showJournal ?? existing.showJournal,
          updatedAt: new Date(),
        })
        .where(eq(socialProfiles.userId, user.id))
        .returning();
      res.json({ profile: updated });
      return;
    }

    const [created] = await db
      .insert(socialProfiles)
      .values({
        userId: user.id,
        username: desiredUsername,
        displayName: data.displayName,
        bio: data.bio ?? '',
        homeCountry: data.homeCountry ?? '',
        homeCity: data.homeCity ?? '',
        preferredLanguages: data.preferredLanguages ?? ['en'],
        travelStyle: data.travelStyle ?? 'cultural',
        interests: data.interests ?? [],
        favoriteDestinations: data.favoriteDestinations ?? [],
        visibility: data.visibility,
        allowConnections: data.allowConnections ?? true,
        allowMessages: data.allowMessages ?? false,
        allowGroupInvites: data.allowGroupInvites ?? true,
        showHistory: data.showHistory ?? false,
        showJournal: data.showJournal ?? false,
      })
      .returning();

    res.status(201).json({ profile: created });
  })
);

socialEcosystemRouter.post(
  '/social/follow/:targetUserId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['targetUserId']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid target user ID.' });
      return;
    }
    const viewerId = req.dbUser!.id;
    const targetId = parsedId.data;
    if (viewerId === targetId) {
      res.status(400).json({ error: 'You cannot follow yourself.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(socialFollowers)
      .where(and(eq(socialFollowers.followerId, viewerId), eq(socialFollowers.followingId, targetId)))
      .limit(1);

    if (existing) {
      await db.delete(socialFollowers).where(eq(socialFollowers.id, existing.id));
      res.json({ following: false });
      return;
    }

    await db.insert(socialFollowers).values({ followerId: viewerId, followingId: targetId }).onConflictDoNothing();
    res.json({ following: true });
  })
);

socialEcosystemRouter.get(
  '/social/connections',
  requireAuth,
  asyncHandler(async (req, res) => {
    const viewerId = req.dbUser!.id;
    const rows = await db
      .select()
      .from(socialConnections)
      .where(or(eq(socialConnections.requesterId, viewerId), eq(socialConnections.targetId, viewerId)))
      .orderBy(desc(socialConnections.updatedAt));

    const peerIds = Array.from(
      new Set(rows.map((r) => (r.requesterId === viewerId ? r.targetId : r.requesterId)))
    );
    const profiles =
      peerIds.length > 0
        ? await db
            .select({
              userId: socialProfiles.userId,
              username: socialProfiles.username,
              displayName: socialProfiles.displayName,
              homeCity: socialProfiles.homeCity,
              homeCountry: socialProfiles.homeCountry,
            })
            .from(socialProfiles)
            .where(inArray(socialProfiles.userId, peerIds))
        : [];
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    res.json({
      connections: rows.map((r) => {
        const peerId = r.requesterId === viewerId ? r.targetId : r.requesterId;
        return {
          id: r.id,
          direction: r.requesterId === viewerId ? 'OUTGOING' : 'INCOMING',
          status: r.status,
          peer: profileMap.get(peerId) ?? { userId: peerId, username: 'traveller', displayName: 'TripMate Traveller', homeCity: '', homeCountry: '' },
          updatedAt: r.updatedAt,
        };
      }),
    });
  })
);

const connectionActionSchema = z.object({
  targetUserId: z.string().uuid(),
  action: z.enum(['request', 'accept', 'decline', 'block']),
});

socialEcosystemRouter.post(
  '/social/connections',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = connectionActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid connection action.' });
      return;
    }
    const viewerId = req.dbUser!.id;
    const { targetUserId, action } = parsed.data;
    if (viewerId === targetUserId) {
      res.status(400).json({ error: 'Cannot connect with yourself.' });
      return;
    }

    if (action === 'request') {
      const [targetProfile] = await db
        .select({ allowConnections: socialProfiles.allowConnections })
        .from(socialProfiles)
        .where(eq(socialProfiles.userId, targetUserId))
        .limit(1);
      if (targetProfile && !targetProfile.allowConnections) {
        res.status(403).json({ error: 'This traveller is not accepting connection requests.' });
        return;
      }
      await db
        .insert(socialConnections)
        .values({ requesterId: viewerId, targetId: targetUserId, status: 'PENDING' })
        .onConflictDoNothing();
      res.status(201).json({ status: 'PENDING' });
      return;
    }

    if (action === 'block') {
      await db
        .insert(socialConnections)
        .values({ requesterId: viewerId, targetId: targetUserId, status: 'BLOCKED' })
        .onConflictDoUpdate({
          target: [socialConnections.requesterId, socialConnections.targetId],
          set: { status: 'BLOCKED', updatedAt: new Date() },
        });
      res.json({ status: 'BLOCKED' });
      return;
    }

    const nextStatus = action === 'accept' ? 'ACCEPTED' : 'DECLINED';
    const [updated] = await db
      .update(socialConnections)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(and(eq(socialConnections.requesterId, targetUserId), eq(socialConnections.targetId, viewerId)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Connection request not found.' });
      return;
    }
    res.json({ status: updated.status });
  })
);

// ===========================================================================
// 3. Posts, Journal Conversion, Reactions, Comments & Reports (requireAuth)
// ===========================================================================

const createPostSchema = z.object({
  destinationName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(4000),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  fromJournalId: z.string().uuid().optional(),
});

socialEcosystemRouter.post(
  '/social/posts',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = createPostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid post content.', details: parsed.error.flatten() });
      return;
    }
    const userId = req.dbUser!.id;
    let title = parsed.data.title;
    let body = parsed.data.body;
    let destinationName = parsed.data.destinationName;

    if (parsed.data.fromJournalId) {
      const [journal] = await db
        .select()
        .from(travelJournalEntries)
        .where(
          and(
            eq(travelJournalEntries.id, parsed.data.fromJournalId),
            eq(travelJournalEntries.userId, userId),
            isNull(travelJournalEntries.deletedAt)
          )
        )
        .limit(1);
      if (!journal) {
        res.status(404).json({ error: 'Journal entry not found.' });
        return;
      }
      title = journal.title;
      body = journal.story || body;
      destinationName = journal.destinationName;
    }

    const [created] = await db
      .insert(travelPosts)
      .values({
        authorUserId: userId,
        destinationName,
        title,
        body,
        visibility: parsed.data.visibility,
        moderationStatus: 'APPROVED',
      })
      .returning();

    if (parsed.data.visibility === 'PUBLIC') {
      await awardRewardPointsIdempotent({
        userId,
        eventKey: `post_created:${created.id}`,
        points: 20,
        reason: `Published travel story: ${created.title.slice(0, 60)}`,
        badgeCode: 'storyteller',
      });
    }

    res.status(201).json({ post: created });
  })
);

socialEcosystemRouter.delete(
  '/social/posts/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid post ID.' });
      return;
    }
    const [deleted] = await db
      .update(travelPosts)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(travelPosts.id, parsedId.data), eq(travelPosts.authorUserId, req.dbUser!.id)))
      .returning({ id: travelPosts.id });
    if (!deleted) {
      res.status(404).json({ error: 'Post not found or not owned by you.' });
      return;
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

socialEcosystemRouter.post(
  '/social/posts/:id/react',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    const kindParsed = z.enum(['LIKE', 'SAVE']).safeParse(req.body?.kind);
    if (!parsedId.success || !kindParsed.success) {
      res.status(400).json({ error: 'Invalid post ID or reaction kind.' });
      return;
    }
    const userId = req.dbUser!.id;
    const postId = parsedId.data;
    const kind = kindParsed.data;

    const [existing] = await db
      .select()
      .from(socialReactions)
      .where(and(eq(socialReactions.postId, postId), eq(socialReactions.userId, userId), eq(socialReactions.kind, kind)))
      .limit(1);

    if (existing) {
      await db.delete(socialReactions).where(eq(socialReactions.id, existing.id));
      res.json({ active: false, kind });
      return;
    }
    await db.insert(socialReactions).values({ postId, userId, kind }).onConflictDoNothing();
    res.json({ active: true, kind });
  })
);

socialEcosystemRouter.post(
  '/social/posts/:id/comments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    const bodyParsed = z
      .object({
        body: z.string().trim().min(1).max(1200),
        parentCommentId: z.string().uuid().optional(),
      })
      .safeParse(req.body);
    if (!parsedId.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Valid post ID and comment text are required.' });
      return;
    }

    const [post] = await db
      .select({ id: travelPosts.id })
      .from(travelPosts)
      .where(and(eq(travelPosts.id, parsedId.data), isNull(travelPosts.deletedAt)))
      .limit(1);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    const [created] = await db
      .insert(socialComments)
      .values({
        postId: post.id,
        authorUserId: req.dbUser!.id,
        parentCommentId: bodyParsed.data.parentCommentId ?? null,
        body: bodyParsed.data.body,
      })
      .returning();

    res.status(201).json({ comment: created });
  })
);

socialEcosystemRouter.post(
  '/social/reports',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        targetType: z.enum(['POST', 'JOURNAL', 'REVIEW', 'USER']),
        targetId: z.string().trim().min(1).max(120),
        reason: z.string().trim().min(5).max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid target and reason (5+ characters).' });
      return;
    }

    const [report] = await db
      .insert(contentReports)
      .values({
        reporterUserId: req.dbUser!.id,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        reason: parsed.data.reason,
        status: 'OPEN',
      })
      .returning();

    res.status(201).json({ report });
  })
);

// ===========================================================================
// 4. Communities (requireAuth for create/join/leave)
// ===========================================================================

socialEcosystemRouter.post(
  '/social/communities',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(3).max(80),
        category: z.string().trim().min(2).max(40),
        description: z.string().trim().min(10).max(500),
        rules: z.string().trim().max(500).optional(),
        isPrivate: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid community details.' });
      return;
    }
    const slug = `${makeSlug(parsed.data.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const userId = req.dbUser!.id;

    const created = await db.transaction(async (tx) => {
      const [comm] = await tx
        .insert(travelCommunities)
        .values({
          slug,
          name: parsed.data.name,
          category: parsed.data.category,
          description: parsed.data.description,
          rules: parsed.data.rules ?? 'Be respectful, share verified info, and avoid spam.',
          isPrivate: parsed.data.isPrivate ?? false,
          creatorUserId: userId,
          memberCount: 1,
        })
        .returning();
      await tx.insert(communityMembers).values({
        communityId: comm.id,
        userId,
        role: 'MODERATOR',
        status: 'ACTIVE',
      });
      return comm;
    });

    res.status(201).json({ community: created });
  })
);

socialEcosystemRouter.post(
  '/social/communities/:id/join',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid community ID.' });
      return;
    }
    const userId = req.dbUser!.id;
    const commId = parsedId.data;

    const [inserted] = await db
      .insert(communityMembers)
      .values({ communityId: commId, userId, role: 'MEMBER', status: 'ACTIVE' })
      .onConflictDoNothing()
      .returning({ id: communityMembers.id });

    if (inserted) {
      await db
        .update(travelCommunities)
        .set({ memberCount: sql`${travelCommunities.memberCount} + 1` })
        .where(eq(travelCommunities.id, commId));
    }

    res.json({ joined: true });
  })
);

socialEcosystemRouter.post(
  '/social/communities/:id/leave',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid community ID.' });
      return;
    }
    const userId = req.dbUser!.id;
    const commId = parsedId.data;

    const [removed] = await db
      .delete(communityMembers)
      .where(and(eq(communityMembers.communityId, commId), eq(communityMembers.userId, userId)))
      .returning({ id: communityMembers.id });

    if (removed) {
      await db
        .update(travelCommunities)
        .set({ memberCount: sql`GREATEST(${travelCommunities.memberCount} - 1, 0)` })
        .where(eq(travelCommunities.id, commId));
    }

    res.json({ joined: false });
  })
);

// ===========================================================================
// 5. Collaborative Group Trip Hub, Invites, Roles, Polls, SSE Chat,
//    Smart Expense Splitting & Honest Settlement Confirmation
// ===========================================================================

socialEcosystemRouter.get(
  '/social/groups',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const memberTripIds = (
      await db
        .select({ tripId: tripMembers.tripId })
        .from(tripMembers)
        .where(eq(tripMembers.userId, userId))
    ).map((m) => m.tripId);

    const ownedCondition = and(eq(trips.userId, userId), eq(trips.isGroupTrip, true));
    const whereClause =
      memberTripIds.length > 0
        ? or(ownedCondition, and(inArray(trips.id, memberTripIds), eq(trips.isGroupTrip, true)))
        : ownedCondition;

    const rows = await db.select().from(trips).where(whereClause).orderBy(desc(trips.updatedAt));
    res.json({
      groups: rows.map((t) => ({
        id: t.id,
        title: t.title,
        destinationName: t.destinationName,
        origin: t.origin,
        departureDate: t.departureDate,
        returnDate: t.returnDate,
        days: t.days,
        adults: t.adults,
        currency: t.currency,
        totalBudgetInr: Number(t.totalBudgetInr ?? 0),
        status: t.status,
        isOwner: t.userId === userId,
      })),
    });
  })
);

socialEcosystemRouter.post(
  '/social/groups',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        title: z.string().trim().min(3).max(120),
        destinationName: z.string().trim().min(2).max(100),
        origin: z.string().trim().max(80).optional(),
        departureDate: z.string().trim().min(4).max(40),
        returnDate: z.string().trim().min(4).max(40),
        days: z.number().int().min(1).max(60).default(3),
        totalBudgetInr: z.number().min(0).max(50000000).default(50000),
        currency: z.string().trim().min(3).max(5).default('INR'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid group trip details.', details: parsed.error.flatten() });
      return;
    }

    const user = req.dbUser!;
    const data = parsed.data;
    const created = await db.transaction(async (tx) => {
      const [trip] = await tx
        .insert(trips)
        .values({
          userId: user.id,
          title: data.title,
          destinationId: makeSlug(data.destinationName) || 'group-trip',
          destinationName: data.destinationName,
          origin: data.origin || user.city || 'India',
          departureDate: data.departureDate,
          returnDate: data.returnDate,
          datesLabel: `${data.departureDate} – ${data.returnDate}`,
          days: data.days,
          nights: Math.max(0, data.days - 1),
          adults: 2,
          children: 0,
          currency: data.currency,
          totalBudgetInr: data.totalBudgetInr.toFixed(2),
          isGroupTrip: true,
          status: 'Planned',
          isDemo: false,
        })
        .returning();

      await tx.insert(tripMembers).values({
        tripId: trip.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        role: 'Owner',
        avatarInitials: user.avatarInitials || 'OW',
        contributedInr: '0.00',
        currency: data.currency,
      });

      return trip;
    });

    await awardRewardPointsIdempotent({
      userId: user.id,
      eventKey: `group_created:${created.id}`,
      points: 25,
      reason: `Created collaborative group trip: ${created.title.slice(0, 60)}`,
      badgeCode: 'group-organizer',
    });

    res.status(201).json({ group: created });
  })
);

socialEcosystemRouter.get(
  '/social/groups/:tripId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['tripId']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const access = await getUserGroupMembership(parsedId.data, req.dbUser!.id);
    if (!access) {
      res.status(403).json({ error: 'You are not a member of this group trip.' });
      return;
    }
    const snapshot = await getGroupWorkspaceSnapshot(parsedId.data);
    const pendingInvites = evaluateGroupRolePermission(access.role, 'manage_invites')
      ? await db
          .select({
            id: groupInvitations.id,
            email: groupInvitations.email,
            role: groupInvitations.role,
            status: groupInvitations.status,
            expiresAt: groupInvitations.expiresAt,
          })
          .from(groupInvitations)
          .where(and(eq(groupInvitations.tripId, parsedId.data), eq(groupInvitations.status, 'pending')))
      : [];

    res.json({ ...snapshot, myRole: access.role, myMemberId: access.memberId, pendingInvites });
  })
);

// Real-time SSE stream for group chat, polls, expenses & settlements
socialEcosystemRouter.get(
  '/social/groups/:tripId/stream',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['tripId']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return;
    }
    const tripId = parsedId.data;
    const access = await getUserGroupMembership(tripId, req.dbUser!.id);
    if (!access) {
      res.status(403).json({ error: 'You are not a member of this group trip.' });
      return;
    }

    res.setTimeout(0);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    const sendSnapshot = async (eventType: string) => {
      if (closed || res.writableEnded || res.destroyed) return;
      try {
        const snapshot = await getGroupWorkspaceSnapshot(tripId);
        if (!snapshot || closed || res.writableEnded || res.destroyed) return;
        res.write(`event: group:snapshot\ndata: ${JSON.stringify({ eventType, ...snapshot })}\n\n`);
      } catch {
        // Ignore transient write failures after disconnect
      }
    };

    const channel = `group:${tripId}`;
    const listener = (payload: { eventType: string }) => {
      void sendSnapshot(payload.eventType);
    };
    socialEventBus.on(channel, listener);
    void sendSnapshot('connected');

    const heartbeat = setInterval(() => {
      if (closed || res.writableEnded || res.destroyed) return;
      res.write(': heartbeat\n\n');
    }, 25000);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      socialEventBus.off(channel, listener);
      if (!res.writableEnded) res.end();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  })
);

// Group Invitations (SHA-256 token hash only; raw token returned once to creator)
socialEcosystemRouter.post(
  '/social/groups/:tripId/invites',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['tripId']);
    const bodyParsed = z
      .object({
        email: z.string().trim().email(),
        role: z.enum(['Organizer', 'Editor', 'Member', 'Viewer']).default('Member'),
      })
      .safeParse(req.body);
    if (!parsedId.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Valid trip ID, email, and role are required.' });
      return;
    }
    const access = await getUserGroupMembership(parsedId.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'manage_invites')) {
      res.status(403).json({ error: 'Only Owners and Organizers can create group invitations.' });
      return;
    }

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [invite] = await db
      .insert(groupInvitations)
      .values({
        tripId: parsedId.data,
        invitedByUserId: req.dbUser!.id,
        email: bodyParsed.data.email.toLowerCase(),
        role: bodyParsed.data.role,
        tokenHash,
        status: 'pending',
        expiresAt,
      })
      .returning({ id: groupInvitations.id, email: groupInvitations.email, role: groupInvitations.role, expiresAt: groupInvitations.expiresAt });

    emitGroupUpdate(parsedId.data, 'invite_created');
    res.status(201).json({
      invite,
      inviteToken: rawToken,
      note: 'Share this token privately with the invitee. Only its SHA-256 hash is stored in the database; it expires in 7 days.',
    });
  })
);

socialEcosystemRouter.post(
  '/social/groups/invites/accept',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tokenParsed = z.object({ token: z.string().trim().min(12).max(128) }).safeParse(req.body);
    if (!tokenParsed.success) {
      res.status(400).json({ error: 'Valid invitation token is required.' });
      return;
    }
    const tokenHash = hashToken(tokenParsed.data.token);
    const [invite] = await db
      .select()
      .from(groupInvitations)
      .where(and(eq(groupInvitations.tokenHash, tokenHash), eq(groupInvitations.status, 'pending')))
      .limit(1);

    if (!invite) {
      res.status(404).json({ error: 'Invitation token is invalid or already used/revoked.' });
      return;
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      await db.update(groupInvitations).set({ status: 'expired' }).where(eq(groupInvitations.id, invite.id));
      res.status(410).json({ error: 'This invitation has expired.' });
      return;
    }

    const user = req.dbUser!;
    await db.transaction(async (tx) => {
      await tx.update(groupInvitations).set({ status: 'accepted' }).where(eq(groupInvitations.id, invite.id));
      const [existing] = await tx
        .select({ id: tripMembers.id })
        .from(tripMembers)
        .where(and(eq(tripMembers.tripId, invite.tripId), eq(tripMembers.userId, user.id)))
        .limit(1);
      if (!existing) {
        await tx.insert(tripMembers).values({
          tripId: invite.tripId,
          userId: user.id,
          name: user.name,
          email: user.email,
          role: invite.role,
          avatarInitials: user.avatarInitials || 'MB',
          contributedInr: '0.00',
        });
      }
    });

    emitGroupUpdate(invite.tripId, 'member_joined');
    res.json({ accepted: true, tripId: invite.tripId, role: invite.role });
  })
);

socialEcosystemRouter.delete(
  '/social/groups/:tripId/invites/:inviteId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const inviteParsed = uuidSchema.safeParse(req.params['inviteId']);
    if (!tripParsed.success || !inviteParsed.success) {
      res.status(400).json({ error: 'Invalid trip or invite ID.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'manage_invites')) {
      res.status(403).json({ error: 'Insufficient permission to revoke invitations.' });
      return;
    }

    await db
      .update(groupInvitations)
      .set({ status: 'revoked' })
      .where(and(eq(groupInvitations.id, inviteParsed.data), eq(groupInvitations.tripId, tripParsed.data)));

    emitGroupUpdate(tripParsed.data, 'invite_revoked');
    res.json({ revoked: true });
  })
);

// Role updates (Owner only)
socialEcosystemRouter.patch(
  '/social/groups/:tripId/members/:memberId/role',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const memberParsed = uuidSchema.safeParse(req.params['memberId']);
    const roleParsed = z.enum(['Organizer', 'Editor', 'Member', 'Viewer']).safeParse(req.body?.role);
    if (!tripParsed.success || !memberParsed.success || !roleParsed.success) {
      res.status(400).json({ error: 'Valid trip ID, member ID, and role are required.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'manage_roles')) {
      res.status(403).json({ error: 'Only the group Owner can change member roles.' });
      return;
    }

    const [updated] = await db
      .update(tripMembers)
      .set({ role: roleParsed.data })
      .where(and(eq(tripMembers.id, memberParsed.data), eq(tripMembers.tripId, tripParsed.data)))
      .returning({ id: tripMembers.id, role: tripMembers.role });

    if (!updated) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    emitGroupUpdate(tripParsed.data, 'role_updated');
    res.json({ member: updated });
  })
);

// Polls
socialEcosystemRouter.post(
  '/social/groups/:tripId/polls',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const bodyParsed = z
      .object({
        category: z.enum(['destination', 'hotel', 'transport', 'date', 'budget', 'activity']).default('destination'),
        question: z.string().trim().min(5).max(200),
        options: z.array(z.string().trim().min(1).max(100)).min(2).max(8),
        deadlineAt: z.string().optional(),
      })
      .safeParse(req.body);
    if (!tripParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Provide a poll question and 2-8 options.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'create_poll')) {
      res.status(403).json({ error: 'Insufficient permission to create polls.' });
      return;
    }

    const deadline = bodyParsed.data.deadlineAt ? new Date(bodyParsed.data.deadlineAt) : null;
    const poll = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(groupPolls)
        .values({
          tripId: tripParsed.data,
          creatorUserId: req.dbUser!.id,
          category: bodyParsed.data.category,
          question: bodyParsed.data.question,
          status: 'OPEN',
          deadlineAt: deadline && !Number.isNaN(deadline.getTime()) ? deadline : null,
        })
        .returning();
      await tx.insert(groupPollOptions).values(
        bodyParsed.data.options.map((label) => ({
          pollId: created.id,
          label,
          voteCount: 0,
        }))
      );
      return created;
    });

    emitGroupUpdate(tripParsed.data, 'poll_created');
    res.status(201).json({ poll });
  })
);

socialEcosystemRouter.post(
  '/social/groups/:tripId/polls/:pollId/vote',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const pollParsed = uuidSchema.safeParse(req.params['pollId']);
    const optParsed = z.object({ optionId: z.string().uuid() }).safeParse(req.body);
    if (!tripParsed.success || !pollParsed.success || !optParsed.success) {
      res.status(400).json({ error: 'Valid trip, poll, and option IDs are required.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'vote')) {
      res.status(403).json({ error: 'Viewers cannot vote in group polls.' });
      return;
    }

    const [poll] = await db
      .select()
      .from(groupPolls)
      .where(and(eq(groupPolls.id, pollParsed.data), eq(groupPolls.tripId, tripParsed.data)))
      .limit(1);
    if (!poll || poll.status !== 'OPEN') {
      res.status(409).json({ error: 'Poll is closed or unavailable.' });
      return;
    }

    const userId = req.dbUser!.id;
    await db.transaction(async (tx) => {
      const [prevVote] = await tx
        .select()
        .from(groupPollVotes)
        .where(and(eq(groupPollVotes.pollId, poll.id), eq(groupPollVotes.userId, userId)))
        .limit(1);

      if (prevVote) {
        if (prevVote.optionId === optParsed.data.optionId) return;
        await tx
          .update(groupPollOptions)
          .set({ voteCount: sql`GREATEST(${groupPollOptions.voteCount} - 1, 0)` })
          .where(eq(groupPollOptions.id, prevVote.optionId));
        await tx
          .update(groupPollVotes)
          .set({ optionId: optParsed.data.optionId })
          .where(eq(groupPollVotes.id, prevVote.id));
      } else {
        await tx.insert(groupPollVotes).values({
          pollId: poll.id,
          optionId: optParsed.data.optionId,
          userId,
        });
      }

      await tx
        .update(groupPollOptions)
        .set({ voteCount: sql`${groupPollOptions.voteCount} + 1` })
        .where(and(eq(groupPollOptions.id, optParsed.data.optionId), eq(groupPollOptions.pollId, poll.id)));
    });

    emitGroupUpdate(tripParsed.data, 'poll_voted');
    res.json({ voted: true });
  })
);

socialEcosystemRouter.patch(
  '/social/groups/:tripId/polls/:pollId/close',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const pollParsed = uuidSchema.safeParse(req.params['pollId']);
    if (!tripParsed.success || !pollParsed.success) {
      res.status(400).json({ error: 'Invalid IDs.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'close_poll')) {
      res.status(403).json({ error: 'Only Owners and Organizers can close polls.' });
      return;
    }
    await db
      .update(groupPolls)
      .set({ status: 'CLOSED' })
      .where(and(eq(groupPolls.id, pollParsed.data), eq(groupPolls.tripId, tripParsed.data)));

    emitGroupUpdate(tripParsed.data, 'poll_closed');
    res.json({ closed: true });
  })
);

// Group Chat Messages
socialEcosystemRouter.post(
  '/social/groups/:tripId/messages',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const bodyParsed = z
      .object({
        body: z.string().trim().min(1).max(2000),
        replyToId: z.string().uuid().optional(),
      })
      .safeParse(req.body);
    if (!tripParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Valid message text is required.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'chat')) {
      res.status(403).json({ error: 'You do not have permission to post in this group chat.' });
      return;
    }
    const [msg] = await db
      .insert(groupMessages)
      .values({
        tripId: tripParsed.data,
        senderUserId: req.dbUser!.id,
        replyToId: bodyParsed.data.replyToId ?? null,
        body: bodyParsed.data.body,
      })
      .returning();

    emitGroupUpdate(tripParsed.data, 'message_created');
    res.status(201).json({ message: msg });
  })
);

socialEcosystemRouter.delete(
  '/social/groups/:tripId/messages/:msgId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const msgParsed = uuidSchema.safeParse(req.params['msgId']);
    if (!tripParsed.success || !msgParsed.success) {
      res.status(400).json({ error: 'Invalid IDs.' });
      return;
    }
    const [deleted] = await db
      .update(groupMessages)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(groupMessages.id, msgParsed.data),
          eq(groupMessages.tripId, tripParsed.data),
          eq(groupMessages.senderUserId, req.dbUser!.id)
        )
      )
      .returning({ id: groupMessages.id });
    if (!deleted) {
      res.status(404).json({ error: 'Message not found or not owned by you.' });
      return;
    }
    emitGroupUpdate(tripParsed.data, 'message_deleted');
    res.json({ deleted: true });
  })
);

// Smart Shared Expense Splitter (equal | percentage | exact)
socialEcosystemRouter.post(
  '/social/groups/:tripId/expenses',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const bodyParsed = z
      .object({
        title: z.string().trim().min(2).max(120),
        category: z.string().trim().min(2).max(40).default('Other'),
        amountInr: z.number().positive().max(10000000),
        currency: z.string().trim().min(3).max(5).default('INR'),
        paidByMemberId: z.string().uuid(),
        expenseDate: z.string().trim().min(4).max(30),
        notes: z.string().trim().max(400).optional(),
        mode: z.enum(['equal', 'percentage', 'exact']).default('equal'),
        participantMemberIds: z.array(z.string().uuid()).min(1),
        percentages: z.record(z.string(), z.number()).optional(),
        exactAmounts: z.record(z.string(), z.number()).optional(),
      })
      .safeParse(req.body);
    if (!tripParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid expense payload.', details: bodyParsed.success ? undefined : bodyParsed.error.flatten() });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'add_expense')) {
      res.status(403).json({ error: 'You do not have permission to add expenses.' });
      return;
    }

    const splitResult = calculateExpenseSplits({
      totalAmount: bodyParsed.data.amountInr,
      mode: bodyParsed.data.mode,
      memberIds: bodyParsed.data.participantMemberIds,
      percentages: bodyParsed.data.percentages,
      exactAmounts: bodyParsed.data.exactAmounts,
    });
    if (!splitResult.ok) {
      res.status(400).json({ error: splitResult.error });
      return;
    }

    const members = await db.select({ id: tripMembers.id }).from(tripMembers).where(eq(tripMembers.tripId, tripParsed.data));
    const memberSet = new Set(members.map((m) => m.id));
    if (!memberSet.has(bodyParsed.data.paidByMemberId) || splitResult.splits.some((s) => !memberSet.has(s.memberId))) {
      res.status(400).json({ error: 'All payers and split participants must belong to this group.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [exp] = await tx
        .insert(expenses)
        .values({
          tripId: tripParsed.data,
          title: bodyParsed.data.title,
          category: bodyParsed.data.category,
          amountInr: bodyParsed.data.amountInr.toFixed(2),
          currency: bodyParsed.data.currency,
          paidByMemberId: bodyParsed.data.paidByMemberId,
          expenseDate: bodyParsed.data.expenseDate,
          notes: bodyParsed.data.notes ?? '',
        })
        .returning();

      await tx.insert(expenseSplits).values(
        splitResult.splits.map((s) => ({
          expenseId: exp.id,
          memberId: s.memberId,
          shareAmountInr: s.amount.toFixed(2),
          currency: bodyParsed.data.currency,
          settled: false,
        }))
      );
      return exp;
    });

    emitGroupUpdate(tripParsed.data, 'expense_added');
    res.status(201).json({ expense: created, splits: splitResult.splits });
  })
);

// Settlement confirmation (Strictly honest: manual confirmation only; NEVER fake provider verification)
socialEcosystemRouter.post(
  '/social/groups/:tripId/settlements',
  requireAuth,
  asyncHandler(async (req, res) => {
    const tripParsed = uuidSchema.safeParse(req.params['tripId']);
    const bodyParsed = z
      .object({
        fromMemberId: z.string().uuid(),
        toMemberId: z.string().uuid(),
        amountInr: z.number().positive().max(10000000),
        currency: z.string().trim().min(3).max(5).default('INR'),
        status: z.enum(['PAID_MANUAL_CONFIRMED', 'DISPUTED']).default('PAID_MANUAL_CONFIRMED'),
        notes: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!tripParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid settlement confirmation.' });
      return;
    }
    const access = await getUserGroupMembership(tripParsed.data, req.dbUser!.id);
    if (!access || !evaluateGroupRolePermission(access.role, 'confirm_settlement')) {
      res.status(403).json({ error: 'You do not have permission to record settlements.' });
      return;
    }
    if (bodyParsed.data.fromMemberId === bodyParsed.data.toMemberId) {
      res.status(400).json({ error: 'Sender and recipient must be different members.' });
      return;
    }

    const [created] = await db
      .insert(expenseSettlements)
      .values({
        tripId: tripParsed.data,
        fromMemberId: bodyParsed.data.fromMemberId,
        toMemberId: bodyParsed.data.toMemberId,
        amountInr: bodyParsed.data.amountInr.toFixed(2),
        currency: bodyParsed.data.currency,
        status: bodyParsed.data.status,
        confirmedByUserId: req.dbUser!.id,
        providerPaymentRef: '',
        notes: bodyParsed.data.notes ?? 'Manually confirmed outside payment gateway.',
      })
      .returning();

    emitGroupUpdate(tripParsed.data, 'settlement_recorded');
    res.status(201).json({
      settlement: created,
      verificationNotice: 'Recorded as manual confirmation only. Live payment payout verification requires configured Razorpay credentials.',
    });
  })
);

// ===========================================================================
// 6. Trusted Reviews (verifiedBookingId populated ONLY when ownership verified)
// ===========================================================================

socialEcosystemRouter.post(
  '/social/reviews',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({
        entityType: z.enum(['destination', 'attraction', 'hotel', 'restaurant', 'activity']),
        entityName: z.string().trim().min(2).max(120),
        countryCode: z.string().trim().max(5).optional(),
        rating: z.number().int().min(1).max(5),
        title: z.string().trim().min(3).max(140),
        body: z.string().trim().min(15).max(3000),
        visitDate: z.string().trim().max(30).optional(),
        bookingId: z.string().uuid().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all review fields (15+ characters in review body).' });
      return;
    }
    const userId = req.dbUser!.id;
    let verifiedBookingId: string | null = null;

    if (parsed.data.bookingId) {
      const [ownedBooking] = await db
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.id, parsed.data.bookingId), eq(bookings.userId, userId)))
        .limit(1);
      if (ownedBooking) {
        verifiedBookingId = ownedBooking.id;
      }
    }

    const [created] = await db
      .insert(travelReviews)
      .values({
        authorUserId: userId,
        entityType: parsed.data.entityType,
        entityName: parsed.data.entityName,
        countryCode: parsed.data.countryCode ?? '',
        rating: parsed.data.rating,
        title: parsed.data.title,
        body: parsed.data.body,
        visitDate: parsed.data.visitDate ?? '',
        verifiedBookingId,
        moderationStatus: 'APPROVED',
      })
      .returning();

    await awardRewardPointsIdempotent({
      userId,
      eventKey: `review_created:${created.id}`,
      points: verifiedBookingId ? 30 : 15,
      reason: `Submitted ${verifiedBookingId ? 'verified ' : ''}review for ${created.entityName}`,
      badgeCode: 'helpful-reviewer',
    });

    res.status(201).json({ review: created, isVerifiedBooking: Boolean(verifiedBookingId) });
  })
);

socialEcosystemRouter.post(
  '/social/reviews/:id/helpful',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsedId = uuidSchema.safeParse(req.params['id']);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    const [updated] = await db
      .update(travelReviews)
      .set({ helpfulCount: sql`${travelReviews.helpfulCount} + 1` })
      .where(eq(travelReviews.id, parsedId.data))
      .returning({ id: travelReviews.id, helpfulCount: travelReviews.helpfulCount });
    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json(updated);
  })
);

// ===========================================================================
// 7. Rewards Ledger, Badges & Anti-Abuse Referrals
// ===========================================================================

socialEcosystemRouter.get(
  '/social/rewards/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    const [ledger, completedTripsRes, postsRes, reviewsRes, groupsRes, commRes] = await Promise.all([
      db
        .select()
        .from(travelRewardsLedger)
        .where(eq(travelRewardsLedger.userId, userId))
        .orderBy(desc(travelRewardsLedger.createdAt))
        .limit(50),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(trips)
        .where(and(eq(trips.userId, userId), eq(trips.status, 'Completed'))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(travelPosts)
        .where(and(eq(travelPosts.authorUserId, userId), eq(travelPosts.visibility, 'PUBLIC'), isNull(travelPosts.deletedAt))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(travelReviews)
        .where(eq(travelReviews.authorUserId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(trips)
        .where(and(eq(trips.userId, userId), eq(trips.isGroupTrip, true))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityMembers)
        .where(eq(communityMembers.userId, userId)),
    ]);

    const totalPoints = ledger.reduce((sum, item) => sum + item.points, 0);
    const stats = {
      completedTrips: completedTripsRes[0]?.count ?? 0,
      publicPosts: postsRes[0]?.count ?? 0,
      reviewsCount: reviewsRes[0]?.count ?? 0,
      groupsOrganized: groupsRes[0]?.count ?? 0,
      communitiesJoined: commRes[0]?.count ?? 0,
      totalPoints,
    };

    res.json({
      totalPoints,
      stats,
      badges: computeEarnedBadges(stats),
      ledger,
      honestyNote: 'Points and badges are server-validated from real TripMate actions. Cash redemptions require active partner integrations.',
    });
  })
);

socialEcosystemRouter.get(
  '/social/referrals/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.dbUser!.id;
    let [codeRow] = await db.select().from(referralCodes).where(eq(referralCodes.userId, userId)).limit(1);
    if (!codeRow) {
      const generated = generateReferralCode(userId);
      const [inserted] = await db
        .insert(referralCodes)
        .values({ userId, code: generated, usesCount: 0, qualifiedCount: 0 })
        .onConflictDoNothing()
        .returning();
      codeRow = inserted ?? (await db.select().from(referralCodes).where(eq(referralCodes.userId, userId)).limit(1))[0];
    }

    const events = await db
      .select({
        id: referralEvents.id,
        status: referralEvents.status,
        createdAt: referralEvents.createdAt,
      })
      .from(referralEvents)
      .where(eq(referralEvents.referrerUserId, userId))
      .orderBy(desc(referralEvents.createdAt))
      .limit(30);

    res.json({ referralCode: codeRow, events });
  })
);

socialEcosystemRouter.post(
  '/social/referrals/claim',
  requireAuth,
  asyncHandler(async (req, res) => {
    const codeParsed = z.object({ code: z.string().trim().min(5).max(20) }).safeParse(req.body);
    if (!codeParsed.success) {
      res.status(400).json({ error: 'Enter a valid referral code.' });
      return;
    }
    const referredUserId = req.dbUser!.id;
    const normalizedCode = codeParsed.data.code.toUpperCase();

    const [codeRow] = await db
      .select()
      .from(referralCodes)
      .where(eq(referralCodes.code, normalizedCode))
      .limit(1);
    if (!codeRow) {
      res.status(404).json({ error: 'Referral code not found.' });
      return;
    }

    const [existingClaim] = await db
      .select({ id: referralEvents.id })
      .from(referralEvents)
      .where(eq(referralEvents.referredUserId, referredUserId))
      .limit(1);

    const check = validateReferralEligibility({
      referrerUserId: codeRow.userId,
      referredUserId,
      alreadyReferred: Boolean(existingClaim),
    });

    if (!check.ok) {
      res.status(check.status === 'REJECTED_SELF' ? 400 : 409).json({ error: check.reason, status: check.status });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.insert(referralEvents).values({
        referralCodeId: codeRow.id,
        referrerUserId: codeRow.userId,
        referredUserId,
        status: 'QUALIFIED',
      });
      await tx
        .update(referralCodes)
        .set({
          usesCount: sql`${referralCodes.usesCount} + 1`,
          qualifiedCount: sql`${referralCodes.qualifiedCount} + 1`,
        })
        .where(eq(referralCodes.id, codeRow.id));
    });

    await Promise.all([
      awardRewardPointsIdempotent({
        userId: codeRow.userId,
        eventKey: `referral_referrer:${referredUserId}`,
        points: 50,
        reason: 'Qualified traveller referral reward',
      }),
      awardRewardPointsIdempotent({
        userId: referredUserId,
        eventKey: `referral_referred:${codeRow.id}`,
        points: 25,
        reason: `Welcome bonus via referral ${normalizedCode}`,
      }),
    ]);

    res.status(201).json({ status: 'QUALIFIED', welcomePointsAwarded: 25 });
  })
);

// ===========================================================================
// 8. Admin Community & Moderation Panel (STRICTLY requireAuth + requireAdmin)
//    Never exposes private DMs or group chat bodies in aggregate overviews.
// ===========================================================================

socialEcosystemRouter.get(
  '/admin/social/moderation',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const overview = await getAdminModerationOverview();
    res.json(overview);
  })
);

socialEcosystemRouter.patch(
  '/admin/social/reports/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const reportIdParsed = uuidSchema.safeParse(req.params['id']);
    const bodyParsed = z
      .object({
        status: z.enum(['REVIEWED', 'DISMISSED', 'ACTION_TAKEN']),
        hideTargetContent: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!reportIdParsed.success || !bodyParsed.success) {
      res.status(400).json({ error: 'Invalid report ID or resolution status.' });
      return;
    }

    const [report] = await db
      .update(contentReports)
      .set({
        status: bodyParsed.data.status,
        resolvedBy: req.dbUser!.id,
        resolvedAt: new Date(),
      })
      .where(eq(contentReports.id, reportIdParsed.data))
      .returning();

    if (!report) {
      res.status(404).json({ error: 'Content report not found.' });
      return;
    }

    if (bodyParsed.data.hideTargetContent && uuidSchema.safeParse(report.targetId).success) {
      if (report.targetType === 'POST') {
        await db.update(travelPosts).set({ moderationStatus: 'HIDDEN' }).where(eq(travelPosts.id, report.targetId));
      } else if (report.targetType === 'REVIEW') {
        await db.update(travelReviews).set({ moderationStatus: 'HIDDEN' }).where(eq(travelReviews.id, report.targetId));
      }
    }

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: `Moderation Report ${bodyParsed.data.status}`,
      module: 'Social Moderation',
      entityType: report.targetType,
      entityId: report.targetId,
      details: `Resolved report ${report.id} (${bodyParsed.data.hideTargetContent ? 'target hidden' : 'no hide'}).`,
    });

    res.json({ report });
  })
);
