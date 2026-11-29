-- Sequence step timing: delayDays now means "days after the previous step was actually
-- sent" (step 0 runs on activation) instead of "days from enrollment start".
-- See src/server/outreach/sequence-timing.ts.

-- AlterTable
ALTER TABLE "SequenceEnrollment" ADD COLUMN "lastStepAt" TIMESTAMP(3);

-- Convert existing cumulative offsets (0, 3, 7, 14) to gaps (0, 3, 4, 7).
-- Only sequences whose offsets never decrease are converted; anything else is left as-is.
WITH ordered AS (
  SELECT
    id,
    "sequenceId",
    "delayDays",
    LAG("delayDays") OVER (PARTITION BY "sequenceId" ORDER BY "order") AS prev,
    ROW_NUMBER() OVER (PARTITION BY "sequenceId" ORDER BY "order") AS rn
  FROM "SequenceStep"
),
cumulative AS (
  SELECT "sequenceId" FROM ordered
  GROUP BY "sequenceId"
  HAVING bool_and(prev IS NULL OR "delayDays" >= prev)
)
UPDATE "SequenceStep" s
SET "delayDays" = CASE WHEN o.rn = 1 THEN 0 ELSE o."delayDays" - o.prev END
FROM ordered o
JOIN cumulative c ON c."sequenceId" = o."sequenceId"
WHERE s.id = o.id;

-- Enrollments created before the scheduler existed: make step 0 due on activation and
-- never "overdue" by weeks of offsets (the runner sends one step per run regardless).
UPDATE "SequenceEnrollment"
SET "nextRunAt" = now()
WHERE status = 'ACTIVE' AND "currentStep" = 0 AND "lastStepAt" IS NULL AND ("nextRunAt" IS NULL OR "nextRunAt" > now());
