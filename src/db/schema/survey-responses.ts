import { sql } from "drizzle-orm";
import { boolean, check, pgTable, serial, smallint, text, unique, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, inList, inListOrNull, subsetOf, updatedAt } from "./helpers";

/**
 * Answers to the November 2026 feedback survey, one row per account; goes
 * with the account. The survey itself has been removed and nothing reads or
 * writes this table: it stays only until a migration drops it, which deletes
 * the answers, so that waits for the admin's go-ahead. The vocabularies are
 * inlined so the CHECKs match migration 0005.
 */
const USED = ["posted", "looked", "both", "browsed", "not_yet"] as const;
const OUTCOME = ["found", "filled", "still_looking", "no_longer_needed", "too_early"] as const;
const USEFUL = ["grid", "map", "filters", "photos", "share_link", "email_code", "contact_poster", "mobile"] as const;
const SIGNIN = ["easy", "fine", "annoying", "could_not"] as const;
const VS_LEGACY = ["better", "same", "worse", "never_used"] as const;
const LEJER = ["would_try", "not_for_me", "already_use"] as const;
export const surveyResponses = pgTable(
  "survey_responses",
  {
    id: serial().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    used: text().notNull(),
    outcome: text(),
    overall: smallint().notNull(),
    useful: text().array().notNull().default([]),
    signin: text(),
    vsLegacy: text(),
    problems: text().notNull().default(""),
    missing: text().notNull().default(""),
    recommend: smallint(),
    lejer: text(),
    followup: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("survey_responses_user_id_key").on(t.userId),
    check("survey_responses_used_check", inList(t.used, USED)),
    check("survey_responses_outcome_check", inListOrNull(t.outcome, OUTCOME)),
    check("survey_responses_overall_check", sql`${t.overall} between 1 and 5`),
    check("survey_responses_useful_check", subsetOf(t.useful, USEFUL)),
    check("survey_responses_signin_check", inListOrNull(t.signin, SIGNIN)),
    check("survey_responses_vs_legacy_check", inListOrNull(t.vsLegacy, VS_LEGACY)),
    check("survey_responses_recommend_check", sql`${t.recommend} is null or ${t.recommend} between 1 and 5`),
    check("survey_responses_lejer_check", inListOrNull(t.lejer, LEJER)),
  ],
);
