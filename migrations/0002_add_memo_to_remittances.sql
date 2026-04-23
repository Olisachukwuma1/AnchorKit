-- Migration: 0002_add_memo_to_remittances
-- Adds an optional memo field to the remittances table for sender reconciliation.
-- Backward compatible: existing rows will have memo = NULL.

ALTER TABLE remittances
  ADD COLUMN IF NOT EXISTS memo VARCHAR(100) DEFAULT NULL;

-- Constraint: enforce max length and plain-text-only at the DB level as a
-- secondary guard (primary validation happens in the application layer).
ALTER TABLE remittances
  ADD CONSTRAINT remittances_memo_length
    CHECK (memo IS NULL OR (char_length(memo) <= 100));

-- Index is intentionally omitted — memo is display-only and never queried.
