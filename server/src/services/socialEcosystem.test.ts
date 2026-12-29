import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateExpenseSplits,
  computeEarnedBadges,
  computeGroupBalancesAndSettlements,
  DEFAULT_TRAVEL_COMMUNITIES,
  evaluateGroupRolePermission,
  generateReferralCode,
  validateReferralEligibility,
} from './socialEcosystemService.ts';

describe('Phase 5 Social Travel Ecosystem pure logic', () => {
  it('seeds 10 unique default travel communities', () => {
    assert.equal(DEFAULT_TRAVEL_COMMUNITIES.length, 10);
    const slugs = new Set(DEFAULT_TRAVEL_COMMUNITIES.map((c) => c.slug));
    assert.equal(slugs.size, 10);
  });

  it('enforces group role RBAC matrix strictly', () => {
    assert.equal(evaluateGroupRolePermission('Owner', 'manage_roles'), true);
    assert.equal(evaluateGroupRolePermission('Organizer', 'manage_roles'), false);
    assert.equal(evaluateGroupRolePermission('Organizer', 'manage_invites'), true);
    assert.equal(evaluateGroupRolePermission('Organizer', 'close_poll'), true);
    assert.equal(evaluateGroupRolePermission('Editor', 'edit_itinerary'), true);
    assert.equal(evaluateGroupRolePermission('Editor', 'manage_invites'), false);
    assert.equal(evaluateGroupRolePermission('Member', 'chat'), true);
    assert.equal(evaluateGroupRolePermission('Member', 'vote'), true);
    assert.equal(evaluateGroupRolePermission('Member', 'edit_itinerary'), false);
    assert.equal(evaluateGroupRolePermission('Viewer', 'view'), true);
    assert.equal(evaluateGroupRolePermission('Viewer', 'chat'), false);
    assert.equal(evaluateGroupRolePermission('Viewer', 'vote'), false);
    assert.equal(evaluateGroupRolePermission('Unknown', 'view'), false);
  });

  it('reconciles equal expense splits to exact cent/paisa total (₹100 / 3)', () => {
    const res = calculateExpenseSplits({
      totalAmount: 100,
      mode: 'equal',
      memberIds: ['a', 'b', 'c'],
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.splits.length, 3);
      const sum = Math.round(res.splits.reduce((acc, s) => acc + s.amount * 100, 0));
      assert.equal(sum, 10000);
      assert.equal(res.splits[0].amount, 33.33);
      assert.equal(res.splits[2].amount, 33.34);
    }
  });

  it('validates percentage splits and rejects sums != 100%', () => {
    const bad = calculateExpenseSplits({
      totalAmount: 1000,
      mode: 'percentage',
      memberIds: ['a', 'b'],
      percentages: { a: 40, b: 50 },
    });
    assert.equal(bad.ok, false);

    const good = calculateExpenseSplits({
      totalAmount: 1000,
      mode: 'percentage',
      memberIds: ['a', 'b'],
      percentages: { a: 60, b: 40 },
    });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.splits[0].amount, 600);
      assert.equal(good.splits[1].amount, 400);
    }
  });

  it('validates exact splits and rejects total mismatch', () => {
    const bad = calculateExpenseSplits({
      totalAmount: 500,
      mode: 'exact',
      memberIds: ['a', 'b'],
      exactAmounts: { a: 200, b: 250 },
    });
    assert.equal(bad.ok, false);

    const good = calculateExpenseSplits({
      totalAmount: 500,
      mode: 'exact',
      memberIds: ['a', 'b'],
      exactAmounts: { a: 325.5, b: 174.5 },
    });
    assert.equal(good.ok, true);
    if (good.ok) {
      assert.equal(good.splits[0].amount, 325.5);
      assert.equal(good.splits[1].amount, 174.5);
    }
  });

  it('computes net balances summing to zero and minimizes settlement transfers', () => {
    const result = computeGroupBalancesAndSettlements({
      members: [
        { id: 'a', name: 'Asha' },
        { id: 'b', name: 'Vikram' },
        { id: 'c', name: 'Meera' },
      ],
      expenses: [
        { id: 'e1', paidByMemberId: 'a', amountInr: 3000 },
        { id: 'e2', paidByMemberId: 'b', amountInr: 600 },
      ],
      splits: [
        { expenseId: 'e1', memberId: 'a', shareAmountInr: 1000 },
        { expenseId: 'e1', memberId: 'b', shareAmountInr: 1000 },
        { expenseId: 'e1', memberId: 'c', shareAmountInr: 1000 },
        { expenseId: 'e2', memberId: 'a', shareAmountInr: 200 },
        { expenseId: 'e2', memberId: 'b', shareAmountInr: 200 },
        { expenseId: 'e2', memberId: 'c', shareAmountInr: 200 },
      ],
    });
    assert.equal(result.totalGroupSpend, 3600);
    const netSum = Math.round(result.balances.reduce((acc, b) => acc + b.netBalance * 100, 0));
    assert.equal(netSum, 0);
    // Asha net +1800, Vikram net -600, Meera net -1200 => exactly 2 transfers
    assert.equal(result.transfers.length, 2);
    assert.equal(result.transfers[0].fromName, 'Meera');
    assert.equal(result.transfers[0].toName, 'Asha');
    assert.equal(result.transfers[0].amount, 1200);
    assert.equal(result.transfers[1].fromName, 'Vikram');
    assert.equal(result.transfers[1].toName, 'Asha');
    assert.equal(result.transfers[1].amount, 600);
  });

  it('blocks self-referrals and duplicate referral claims', () => {
    const selfRes = validateReferralEligibility({
      referrerUserId: 'u1',
      referredUserId: 'u1',
      alreadyReferred: false,
    });
    assert.equal(selfRes.ok, false);
    if (!selfRes.ok) assert.equal(selfRes.status, 'REJECTED_SELF');

    const dupRes = validateReferralEligibility({
      referrerUserId: 'u1',
      referredUserId: 'u2',
      alreadyReferred: true,
    });
    assert.equal(dupRes.ok, false);
    if (!dupRes.ok) assert.equal(dupRes.status, 'REJECTED_DUPLICATE');

    const okRes = validateReferralEligibility({
      referrerUserId: 'u1',
      referredUserId: 'u2',
      alreadyReferred: false,
    });
    assert.equal(okRes.ok, true);

    assert.match(generateReferralCode('u1'), /^TM-[A-F0-9]{6}$/);
  });

  it('evaluates earned badges honestly from real counts', () => {
    const badges = computeEarnedBadges({
      completedTrips: 1,
      publicPosts: 0,
      reviewsCount: 2,
      groupsOrganized: 1,
      communitiesJoined: 1,
      totalPoints: 65,
    });
    const earnedCodes = badges.filter((b) => b.earned).map((b) => b.code);
    assert.deepEqual(earnedCodes, ['first-journey', 'helpful-reviewer', 'group-organizer']);
  });
});
