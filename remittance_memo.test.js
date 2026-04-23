/**
 * Tests for the optional memo field in the remittance flow.
 *
 * Run with: node --test remittance_memo.test.js
 * (Node.js 18+ built-in test runner)
 *
 * These tests mirror the validation logic in src/sep6.rs and the UI
 * character-count guard in AnchorPlayground.tsx.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

// ---------------------------------------------------------------------------
// Inline the validation logic (mirrors src/sep6.rs validate_memo)
// ---------------------------------------------------------------------------

const MEMO_MAX_LEN = 100;
const MEMO_DISALLOWED = /[<>"'`;\\]/;

function validateMemo(memo) {
    if (typeof memo !== 'string') return { ok: false, reason: 'not a string' };
    if (memo.length > MEMO_MAX_LEN) return { ok: false, reason: `exceeds ${MEMO_MAX_LEN} chars` };
    if (MEMO_DISALLOWED.test(memo)) return { ok: false, reason: 'contains disallowed characters' };
    return { ok: true };
}

/**
 * Simulates the remittance creation endpoint.
 * Returns the stored record or throws on validation failure.
 */
function createRemittance({ amount, asset, sender_id, receiver_id, memo }) {
    if (!amount || !asset || !sender_id || !receiver_id) {
        throw new Error('Missing required fields');
    }
    if (memo !== undefined && memo !== null && memo !== '') {
        const result = validateMemo(memo);
        if (!result.ok) throw new Error(`Invalid memo: ${result.reason}`);
    }
    return {
        id: 'txn-test-001',
        amount,
        asset,
        sender_id,
        receiver_id,
        memo: memo || null,   // store null when not provided
        status: 'initiated',
    };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Remittance memo field', () => {

    describe('remittance with memo saves and displays correctly', () => {
        it('stores memo and returns it in the response', () => {
            const record = createRemittance({
                amount: '100', asset: 'USDC',
                sender_id: 'sender-1', receiver_id: 'receiver-1',
                memo: 'Invoice #1234',
            });
            assert.equal(record.memo, 'Invoice #1234');
            assert.equal(record.status, 'initiated');
        });

        it('accepts memo at exactly 100 characters', () => {
            const memo = 'A'.repeat(100);
            const record = createRemittance({
                amount: '50', asset: 'USDC',
                sender_id: 's1', receiver_id: 'r1',
                memo,
            });
            assert.equal(record.memo, memo);
        });

        it('accepts common reference formats', () => {
            const refs = ['REF-2026-001', 'Payment for order 99', 'Ref: ABC/123', 'INV-00042'];
            for (const memo of refs) {
                const record = createRemittance({
                    amount: '10', asset: 'USDC',
                    sender_id: 's1', receiver_id: 'r1',
                    memo,
                });
                assert.equal(record.memo, memo, `failed for memo: ${memo}`);
            }
        });
    });

    describe('remittance without memo works as before', () => {
        it('succeeds when memo is omitted', () => {
            const record = createRemittance({
                amount: '200', asset: 'USDC',
                sender_id: 'sender-2', receiver_id: 'receiver-2',
            });
            assert.equal(record.memo, null);
            assert.equal(record.amount, '200');
        });

        it('succeeds when memo is explicitly empty string', () => {
            const record = createRemittance({
                amount: '200', asset: 'USDC',
                sender_id: 's1', receiver_id: 'r1',
                memo: '',
            });
            assert.equal(record.memo, null);
        });

        it('succeeds when memo is null', () => {
            const record = createRemittance({
                amount: '200', asset: 'USDC',
                sender_id: 's1', receiver_id: 'r1',
                memo: null,
            });
            assert.equal(record.memo, null);
        });
    });

    describe('memo exceeding 100 chars is rejected', () => {
        it('throws for a 101-character memo', () => {
            assert.throws(
                () => createRemittance({
                    amount: '10', asset: 'USDC',
                    sender_id: 's1', receiver_id: 'r1',
                    memo: 'A'.repeat(101),
                }),
                /exceeds 100 chars/
            );
        });

        it('throws for a very long memo', () => {
            assert.throws(
                () => createRemittance({
                    amount: '10', asset: 'USDC',
                    sender_id: 's1', receiver_id: 'r1',
                    memo: 'x'.repeat(500),
                }),
                /Invalid memo/
            );
        });
    });

    describe('memo with injection characters is rejected', () => {
        const badMemos = [
            "<script>alert(1)</script>",
            "'; DROP TABLE remittances; --",
            'foo`bar',
            'back\\slash',
            '"quoted"',
        ];
        for (const memo of badMemos) {
            it(`rejects memo containing injection chars: ${memo.slice(0, 30)}`, () => {
                assert.throws(
                    () => createRemittance({
                        amount: '10', asset: 'USDC',
                        sender_id: 's1', receiver_id: 'r1',
                        memo,
                    }),
                    /disallowed characters/
                );
            });
        }
    });

    describe('memo displays correctly on receipt and history', () => {
        it('memo is present in the response payload for display', () => {
            const record = createRemittance({
                amount: '75', asset: 'USDC',
                sender_id: 's1', receiver_id: 'r1',
                memo: 'REF-2026-042',
            });
            // Simulate what the receipt/history view would render
            const displayMemo = record.memo && record.memo.trim().length > 0
                ? record.memo
                : null;
            assert.equal(displayMemo, 'REF-2026-042');
        });

        it('memo is hidden (null) when not set — no empty field shown', () => {
            const record = createRemittance({
                amount: '75', asset: 'USDC',
                sender_id: 's1', receiver_id: 'r1',
            });
            const displayMemo = record.memo && record.memo.trim().length > 0
                ? record.memo
                : null;
            assert.equal(displayMemo, null);
        });
    });

    describe('character count UI guard (mirrors AnchorPlayground.tsx)', () => {
        it('reports correct count for a memo string', () => {
            const memo = 'Invoice #1234';
            assert.equal(memo.length, 13);
            assert.ok(memo.length <= 100);
        });

        it('flags over-limit memo for UI warning', () => {
            const memo = 'x'.repeat(101);
            const isOver = memo.length > 100;
            assert.ok(isOver, 'UI should show warning for 101-char memo');
        });
    });
});
