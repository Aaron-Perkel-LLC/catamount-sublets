import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import {
  emailDeliveries,
  emails,
  digestSends,
  digestSubscriptions,
  listingEvents,
  listingOutcomes,
  listings,
  noticeEvents,
  savedListings,
  savedSearches,
  session,
  siteNotices,
  user,
} from "@/db/schema";
import { bucketKeys, type Period, type ResolvedRange } from "@/lib/admin-range";
import { easternDayStart, SITE_TIME_ZONE } from "@/lib/dates";
import { FINAL_OUTCOMES } from "@/lib/listing-outcome";
import { CONTACT_EVENT_TYPES } from "@/lib/options";
import { type BySegment, emptySegments, type ViewerSegment } from "@/lib/viewer-segment";
import { publicAudienceWhere, publicListingWhere } from "./visibility";
import { segmentSql } from "./viewer-segment";

/**
 * The admin's numbers for a date range (src/lib/admin-range.ts). Admin pages
 * only: every caller has passed the admin check, and nothing here returns an
 * email or a person's id. Counts follow the activity log's own rules: a view
 * is a person-listing-day (deduplicated per Eastern day, src/server/data/events.ts),
 * a contact is a person who got in touch about a listing (however many taps),
 * and a signed-out person is a new code every day.
 *
 * Every number comes with the previous equal period (null when the range has
 * none), counted in the same query with FILTER so a page is a few round trips.
 */

export interface Pair {
  cur: number;
  prev: number | null;
}

const TZ = sql.raw(`'${SITE_TIME_ZONE}'`);
const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;
const within = (col: unknown, p: Period | null): SQL => (p ? sql`(${col} >= ${ts(p.start)} and ${col} < ${ts(p.end)})` : sql`false`);
/** Rows from the earliest instant either period needs, so one scan serves both. */
const since = (r: ResolvedRange) => ts(r.prev ? r.prev.start : r.start);
const contactIn = sql.join(
  CONTACT_EVENT_TYPES.map((t) => sql`${t}`),
  sql`, `,
);
const finalIn = sql.join(
  FINAL_OUTCOMES.map((t) => sql`${t}`),
  sql`, `,
);
const pair = (r: ResolvedRange, cur: unknown, prev: unknown): Pair => ({ cur: Number(cur ?? 0), prev: r.prev ? Number(prev ?? 0) : null });

/** The Eastern day or week (its Monday) a timestamp falls in, as a date. */
export function easternBucketSql(col: unknown, bucket: "day" | "week"): SQL<string> {
  return bucket === "day" ? sql<string>`((${col} at time zone ${TZ})::date)::text` : sql<string>`(date_trunc('week', ${col} at time zone ${TZ})::date)::text`;
}

/** db.execute() returns rows differently per driver; this reads either shape. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return (result as { rows?: T[] }).rows ?? [];
}
async function all<T>(db: DbOrTx, q: SQL): Promise<T[]> {
  return rowsOf<T>(await db.execute(q));
}
async function one<T>(db: DbOrTx, q: SQL): Promise<T> {
  return (await all<T>(db, q))[0];
}

/* -------------------------------------------------------------- overview */

export interface Overview {
  board: { open: number; public: number; studentsOnly: number };
  newListings: Pair;
  newAccounts: Pair;
  views: Record<ViewerSegment, Pair>;
  /** People who got in touch about a listing (a person counts once per listing per range). */
  contacts: Pair;
  /** Contact taps, raw (copy, open mail app, dial, text…). */
  taps: Pair;
  /** Signed-in people who viewed a listing, per listing: what the contact rate divides by (signed-out visitors can't get in touch). */
  studentViewers: Pair;
  shareArrivals: Record<ViewerSegment, Pair>;
  savedSearches: { total: number; added: Pair };
  /**
   * Hearts, as counts only: who saved what is never shown (saved-listings.ts).
   * A save that was taken back is gone, so `added` is saves made in the range
   * and still held.
   */
  saves: { total: number; listings: number; people: number; added: Pair };
  digest: { subscribed: number; joined: Pair; left: Pair };
  outcomes: { answered: Pair; throughSite: Pair };
}

export async function overviewMetrics(db: DbOrTx, r: ResolvedRange): Promise<Overview> {
  const cur = (col: unknown) => within(col, r);
  const prev = (col: unknown) => within(col, r.prev);
  const at = listingEvents.createdAt;

  const [board, posted, accounts, events, segments, searches, digest, saves, outcomes] = await Promise.all([
    one<{ open: number; public: number; students: number }>(
      db,
      sql`select count(*)::int as open, count(*) filter (where ${publicAudienceWhere()})::int as public, count(*) filter (where ${listings.signedInOnly})::int as students
          from ${listings} where ${publicListingWhere()}`,
    ),
    one<{ c: number; p: number }>(db, sql`select count(*) filter (where ${cur(listings.postedAt)})::int as c, count(*) filter (where ${prev(listings.postedAt)})::int as p from ${listings} where not ${listings.legacyImport}`),
    one<{ c: number; p: number }>(
      db,
      sql`select count(*) filter (where ${cur(user.createdAt)})::int as c, count(*) filter (where ${prev(user.createdAt)})::int as p
          from ${user} where ${user.legacyNetid} is null and ${user.role} is distinct from 'admin'`,
    ),
    one<{ cc: number; cp: number; tc: number; tp: number; vc: number; vp: number }>(
      db,
      sql`select
            count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} in (${contactIn}) and ${cur(at)})::int as cc,
            count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} in (${contactIn}) and ${prev(at)})::int as cp,
            count(*) filter (where ${listingEvents.type} in (${contactIn}) and ${cur(at)})::int as tc,
            count(*) filter (where ${listingEvents.type} in (${contactIn}) and ${prev(at)})::int as tp,
            count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} = 'listing_open' and ${segmentSql()} = 'student' and ${cur(at)})::int as vc,
            count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} = 'listing_open' and ${segmentSql()} = 'student' and ${prev(at)})::int as vp
          from ${listingEvents} where ${at} >= ${since(r)} and ${at} < ${ts(r.end)}`,
    ),
    all<{ seg: ViewerSegment; type: string; c: number; p: number }>(
      db,
      sql`select ${segmentSql()} as seg, ${listingEvents.type} as type, count(*) filter (where ${cur(at)})::int as c, count(*) filter (where ${prev(at)})::int as p
          from ${listingEvents}
          where ${listingEvents.type} in ('listing_open', 'share_arrival') and ${at} >= ${since(r)} and ${at} < ${ts(r.end)}
          group by 1, 2`,
    ),
    one<{ total: number; c: number; p: number }>(
      db,
      sql`select count(*)::int as total, count(*) filter (where ${cur(savedSearches.createdAt)})::int as c, count(*) filter (where ${prev(savedSearches.createdAt)})::int as p from ${savedSearches}`,
    ),
    one<{ on: number; jc: number; jp: number; lc: number; lp: number }>(
      db,
      sql`select count(*) filter (where ${digestSubscriptions.enabled})::int as on,
            count(*) filter (where ${digestSubscriptions.enabled} and ${cur(digestSubscriptions.enabledAt)})::int as jc,
            count(*) filter (where ${digestSubscriptions.enabled} and ${prev(digestSubscriptions.enabledAt)})::int as jp,
            count(*) filter (where not ${digestSubscriptions.enabled} and ${cur(digestSubscriptions.updatedAt)})::int as lc,
            count(*) filter (where not ${digestSubscriptions.enabled} and ${prev(digestSubscriptions.updatedAt)})::int as lp
          from ${digestSubscriptions}`,
    ),
    one<{ total: number; listings: number; people: number; c: number; p: number }>(
      db,
      sql`select count(*)::int as total, count(distinct ${savedListings.listingId})::int as listings, count(distinct ${savedListings.userId})::int as people,
            count(*) filter (where ${cur(savedListings.createdAt)})::int as c, count(*) filter (where ${prev(savedListings.createdAt)})::int as p
          from ${savedListings}`,
    ),
    one<{ ac: number; ap: number; sc: number; sp: number }>(
      db,
      sql`select count(*) filter (where ${listingOutcomes.outcome} in (${finalIn}) and ${cur(listingOutcomes.updatedAt)})::int as ac,
            count(*) filter (where ${listingOutcomes.outcome} in (${finalIn}) and ${prev(listingOutcomes.updatedAt)})::int as ap,
            count(*) filter (where ${listingOutcomes.outcome} = 'through_site' and ${cur(listingOutcomes.updatedAt)})::int as sc,
            count(*) filter (where ${listingOutcomes.outcome} = 'through_site' and ${prev(listingOutcomes.updatedAt)})::int as sp
          from ${listingOutcomes}`,
    ),
  ]);

  const bySeg = (type: string): Record<ViewerSegment, Pair> => {
    const out = Object.fromEntries(Object.keys(emptySegments()).map((k) => [k, pair(r, 0, 0)])) as Record<ViewerSegment, Pair>;
    for (const row of segments) if (row.type === type && row.seg in out) out[row.seg] = pair(r, row.c, row.p);
    return out;
  };

  return {
    board: { open: Number(board.open), public: Number(board.public), studentsOnly: Number(board.students) },
    newListings: pair(r, posted.c, posted.p),
    newAccounts: pair(r, accounts.c, accounts.p),
    views: bySeg("listing_open"),
    contacts: pair(r, events.cc, events.cp),
    taps: pair(r, events.tc, events.tp),
    studentViewers: pair(r, events.vc, events.vp),
    shareArrivals: bySeg("share_arrival"),
    savedSearches: { total: Number(searches.total), added: pair(r, searches.c, searches.p) },
    saves: { total: Number(saves.total), listings: Number(saves.listings), people: Number(saves.people), added: pair(r, saves.c, saves.p) },
    digest: { subscribed: Number(digest.on), joined: pair(r, digest.jc, digest.jp), left: pair(r, digest.lc, digest.lp) },
    outcomes: { answered: pair(r, outcomes.ac, outcomes.ap), throughSite: pair(r, outcomes.sc, outcomes.sp) },
  };
}

/* ---------------------------------------------------------------- series */

export interface SeriesPoint {
  /** The Eastern day, or the Monday of the week. */
  day: string;
  views: BySegment;
  contacts: number;
  /**
   * People who got in touch about a listing in the `window` Eastern days
   * ending this day, each counted once per listing however many of those
   * days they did. The same as `contacts` when the window is one day or the
   * buckets are weeks.
   */
  contactsWindow: number;
}

/**
 * Views by segment and contacts per bucket, from the chart's first day (never before cutover), empty buckets filled.
 * With daily buckets and a `window` of more than a day, each day also carries the contacts over the window ending on it,
 * counted across the window (a sum of the daily counts would count someone twice who got in touch about one listing on
 * two of its days). Windows only see events from the chart's first day on, so ask for a window's worth of days before
 * the first one that matters (trendRange() in src/lib/admin-trend.ts does).
 */
export async function activitySeries(db: DbOrTx, r: ResolvedRange, window = 1): Promise<SeriesPoint[]> {
  const b = easternBucketSql(listingEvents.createdAt, r.bucket);
  const inChart = sql`${listingEvents.createdAt} >= ${ts(easternDayStart(r.chartFrom))} and ${listingEvents.createdAt} < ${ts(r.end)}`;
  const windowed = r.bucket === "day" && window > 1;
  const [rows, trailing] = await Promise.all([
    all<{ b: string; seg: ViewerSegment; views: number; contacts: number }>(
      db,
      sql`select ${b} as b, ${segmentSql()} as seg,
            count(*) filter (where ${listingEvents.type} = 'listing_open')::int as views,
            count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} in (${contactIn}))::int as contacts
          from ${listingEvents}
          where ${inChart}
          group by 1, 2`,
    ),
    windowed
      ? all<{ b: string; n: number }>(
          db,
          sql`with c as (
                select distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey} as who, (${listingEvents.createdAt} at time zone ${TZ})::date as day
                from ${listingEvents}
                where ${listingEvents.type} in (${contactIn}) and ${inChart}
              )
              select d.day::text as b, count(distinct c.who)::int as n
              from (select generate_series(${r.chartFrom}::date, ${r.to}::date, interval '1 day')::date as day) d
              join c on c.day > d.day - ${window}::int and c.day <= d.day
              group by 1`,
        )
      : [],
  ]);
  const map = new Map(bucketKeys(r.chartFrom, r.to, r.bucket).map((day) => [day, { day, views: emptySegments(), contacts: 0, contactsWindow: 0 } as SeriesPoint]));
  for (const row of rows) {
    const p = map.get(row.b);
    if (!p) continue;
    if (row.seg in p.views) p.views[row.seg] += Number(row.views);
    p.contacts += Number(row.contacts);
  }
  if (windowed) {
    for (const row of trailing) {
      const p = map.get(row.b);
      if (p) p.contactsWindow = Number(row.n);
    }
  } else for (const p of map.values()) p.contactsWindow = p.contacts;
  return [...map.values()];
}

/** Where views start (source) and where shares go (target), in the range. */
export async function sourcesAndTargets(db: DbOrTx, r: ResolvedRange): Promise<{ sources: { key: string; n: number }[]; targets: { key: string; n: number }[] }> {
  const rows = await all<{ kind: string; key: string | null; n: number }>(
    db,
    sql`select 'source' as kind, ${listingEvents.source} as key, count(*)::int as n from ${listingEvents}
          where ${listingEvents.type} = 'listing_open' and ${within(listingEvents.createdAt, r)} group by 2
        union all
        select 'target', ${listingEvents.target}, count(*)::int from ${listingEvents}
          where ${listingEvents.type} = 'share_target' and ${within(listingEvents.createdAt, r)} group by 2`,
  );
  const pick = (kind: string) =>
    rows
      .filter((x) => x.kind === kind)
      .map((x) => ({ key: x.key ?? "unknown", n: Number(x.n) }))
      .sort((a, b) => b.n - a.n);
  return { sources: pick("source"), targets: pick("target") };
}

/* -------------------------------------------------------------- listings */

export interface ListingNumbers {
  views: number;
  /** People who got in touch in the range. */
  contacts: number;
  /** People who viewed and got in touch in the range. */
  converted: number;
  shares: number;
  arrivals: number;
  /** Views in the last 14 days, whatever the range. */
  views14: number;
}

/**
 * Per listing id, including deleted listings that still have events (their
 * events outlive them). Reads only the range and the last 14 days; who
 * converted is worked out once per (listing, person), then joined. With
 * `listingId`, that one listing only.
 */
export async function listingNumbers(db: DbOrTx, r: ResolvedRange, listingId?: number): Promise<Map<number, ListingNumbers>> {
  const rows = await all<{ id: number; views: number; contacts: number; shares: number; arrivals: number; views14: number; converted: number | null }>(
    db,
    sql`with e as (
          select ${listingEvents.listingId} as id, ${listingEvents.actorKey} as actor, ${listingEvents.type} as type, ${listingEvents.createdAt} as at,
                 ${within(listingEvents.createdAt, r)} as cur
          from ${listingEvents}
          where ${listingEvents.createdAt} >= least(${ts(r.start)}, now() - interval '14 days')
            ${listingId === undefined ? sql`` : sql`and ${listingEvents.listingId} = ${listingId}`}
        ), conv as (
          select id, count(*)::int as n from (
            select id, actor from e where cur group by id, actor
            having bool_or(type = 'listing_open') and bool_or(type in (${contactIn}))
          ) x group by id
        ), agg as (
          select id,
            count(*) filter (where cur and type = 'listing_open')::int as views,
            count(distinct actor) filter (where cur and type in (${contactIn}))::int as contacts,
            count(*) filter (where cur and type = 'share_target')::int as shares,
            count(distinct actor) filter (where cur and type = 'share_arrival')::int as arrivals,
            count(*) filter (where type = 'listing_open' and at >= now() - interval '14 days')::int as views14
          from e group by id
        )
        select agg.*, conv.n as converted from agg left join conv on conv.id = agg.id`,
  );
  return new Map(
    rows.map((x) => [
      Number(x.id),
      { views: Number(x.views), contacts: Number(x.contacts), converted: Number(x.converted ?? 0), shares: Number(x.shares), arrivals: Number(x.arrivals), views14: Number(x.views14) },
    ]),
  );
}

/**
 * How many people have each listing saved right now, whatever the range (a
 * save is a standing state, not an event). Counts only, never who: the admin
 * is not shown who saved what. Listings nobody saved are absent.
 */
export async function savesByListing(db: DbOrTx): Promise<Map<number, number>> {
  const rows = await all<{ id: number; n: number }>(db, sql`select ${savedListings.listingId} as id, count(*)::int as n from ${savedListings} group by 1`);
  return new Map(rows.map((x) => [Number(x.id), Number(x.n)]));
}

export interface SemesterDemand {
  code: string;
  views: number;
  contacts: number;
  /** Distinct listings with at least one contact in the range. */
  listingsContacted: number;
}

/** Views and contacts in the range by the listing's first semester at the time (listing_events.semester_code). */
export async function demandBySemester(db: DbOrTx, r: ResolvedRange): Promise<SemesterDemand[]> {
  const rows = await all<{ code: string | null; views: number; contacts: number; contacted: number }>(
    db,
    sql`select ${listingEvents.semesterCode} as code,
          count(*) filter (where ${listingEvents.type} = 'listing_open')::int as views,
          count(distinct ${listingEvents.listingId} || ':' || ${listingEvents.actorKey}) filter (where ${listingEvents.type} in (${contactIn}))::int as contacts,
          count(distinct ${listingEvents.listingId}) filter (where ${listingEvents.type} in (${contactIn}))::int as contacted
        from ${listingEvents} where ${within(listingEvents.createdAt, r)} group by 1`,
  );
  return rows.filter((x) => x.code).map((x) => ({ code: x.code!, views: Number(x.views), contacts: Number(x.contacts), listingsContacted: Number(x.contacted) }));
}

/* -------------------------------------------------------------- accounts */

export interface AccountMetrics {
  weekly: { day: string; posters: number; seekers: number }[];
  /** Everyone but the admin, and how many were seen (signed in or used a session) in the last 7 and 30 days. */
  active: { total: number; d7: number; d30: number };
  visibility: { listings: number; studentsOnly: number };
}

export async function accountMetrics(db: DbOrTx, r: ResolvedRange): Promise<AccountMetrics> {
  const b = easternBucketSql(user.createdAt, r.bucket);
  const [rows, active, vis] = await Promise.all([
    all<{ b: string; posters: number; seekers: number }>(
      db,
      sql`select ${b} as b,
            count(*) filter (where exists (select 1 from ${listings} l where l.user_id = ${user.id}))::int as posters,
            count(*) filter (where not exists (select 1 from ${listings} l where l.user_id = ${user.id}))::int as seekers
          from ${user}
          where ${user.legacyNetid} is null and ${user.role} is distinct from 'admin' and ${user.createdAt} >= ${ts(easternDayStart(r.chartFrom))} and ${user.createdAt} < ${ts(r.end)}
          group by 1`,
    ),
    // A session's updated_at moves at most daily while it is used (better-auth updateAge), so this is "seen" to within a day.
    one<{ total: number; d7: number; d30: number }>(
      db,
      sql`with seen as (
            select greatest(${user.lastLoginAt}, (select max(s.updated_at) from ${session} s where s.user_id = ${user.id})) as at
            from ${user} where ${user.role} is distinct from 'admin'
          )
          select count(*)::int as total,
            count(*) filter (where at >= now() - interval '7 days')::int as d7,
            count(*) filter (where at >= now() - interval '30 days')::int as d30
          from seen`,
    ),
    one<{ n: number; so: number }>(db, sql`select count(*)::int as n, count(*) filter (where ${listings.signedInOnly})::int as so from ${listings}`,
    ),
  ]);
  const map = new Map(bucketKeys(r.chartFrom, r.to, r.bucket).map((day) => [day, { day, posters: 0, seekers: 0 }]));
  for (const row of rows) {
    const p = map.get(row.b);
    if (p) {
      p.posters += Number(row.posters);
      p.seekers += Number(row.seekers);
    }
  }
  return {
    weekly: [...map.values()],
    active: { total: Number(active.total), d7: Number(active.d7), d30: Number(active.d30) },
    visibility: { listings: Number(vis.n), studentsOnly: Number(vis.so) },
  };
}

/* ----------------------------------------------------------------- comms */

export interface NoticeNumbers {
  id: number;
  title: string;
  active: boolean;
  views: number;
  dismissals: number;
  ctas: number;
}

/** Each popup's first views, dismissals and CTA clicks in the range (each person counts once per notice). */
export async function noticeNumbers(db: DbOrTx, r: ResolvedRange): Promise<NoticeNumbers[]> {
  const rows = await all<{ id: number; title: string; active: boolean; v: number; d: number; c: number }>(
    db,
    sql`select n.id, n.title, n.active,
          count(e.id) filter (where e.type = 'view')::int as v,
          count(e.id) filter (where e.type = 'dismiss')::int as d,
          count(e.id) filter (where e.type = 'cta')::int as c
        from ${siteNotices} n
        left join ${noticeEvents} e on e.notice_id = n.id and e.created_at >= ${ts(r.start)} and e.created_at < ${ts(r.end)}
        group by n.id, n.title, n.active
        order by n.id desc`,
  );
  return rows.map((x) => ({ id: Number(x.id), title: x.title, active: Boolean(x.active), views: Number(x.v), dismissals: Number(x.d), ctas: Number(x.c) }));
}

export interface DigestWeek {
  week: string;
  sent: number;
  empty: number;
  failed: number;
  pending: number;
  /** Turned off that week (by the email's link or from the account page); the subscription's current state, so a re-subscribe hides it. */
  leftByLink: number;
  leftFromAccount: number;
}

export async function digestWeeks(db: DbOrTx, r: ResolvedRange): Promise<DigestWeek[]> {
  const [sends, left] = await Promise.all([
    all<{ week: string; status: string; n: number }>(
      db,
      sql`select ${digestSends.week}::text as week, ${digestSends.status} as status, count(*)::int as n from ${digestSends}
          where ${digestSends.week} >= ${r.from}::date and ${digestSends.week} <= ${r.to}::date group by 1, 2`,
    ),
    all<{ week: string; via: string | null; n: number }>(
      db,
      sql`select ${easternBucketSql(digestSubscriptions.updatedAt, "week")} as week, ${digestSubscriptions.disabledVia} as via, count(*)::int as n
          from ${digestSubscriptions} where not ${digestSubscriptions.enabled} and ${within(digestSubscriptions.updatedAt, r)} group by 1, 2`,
    ),
  ]);
  const weeks = new Map<string, DigestWeek>();
  const get = (week: string) => weeks.get(week) ?? weeks.set(week, { week, sent: 0, empty: 0, failed: 0, pending: 0, leftByLink: 0, leftFromAccount: 0 }).get(week)!;
  for (const s of sends) {
    const w = get(s.week);
    if (s.status === "sent" || s.status === "empty" || s.status === "failed" || s.status === "pending") w[s.status] += Number(s.n);
  }
  for (const l of left) {
    const w = get(l.week);
    if (l.via === "link") w.leftByLink += Number(l.n);
    else w.leftFromAccount += Number(l.n);
  }
  return [...weeks.values()].sort((a, b) => b.week.localeCompare(a.week));
}

export interface EmailNumbers {
  /** Emails sent from the console in the range (a group email is one). */
  emails: number;
  /** Recipients an email reached, tests aside. */
  reached: number;
  failed: number;
  /** People who used a group email's unsubscribe link in the range. */
  unsubscribed: number;
  accounts: number;
  stopEmail: number;
  banned: number;
}

/** The admin's own email in the range, and who can be emailed at all right now. */
export async function emailNumbers(db: DbOrTx, r: ResolvedRange): Promise<EmailNumbers> {
  const row = await one<Record<keyof EmailNumbers, number>>(
    db,
    sql`select
          (select count(*) from ${emails} where ${emails.status} <> 'draft' and ${within(emails.sentAt, r)})::int as emails,
          (select count(*) from ${emailDeliveries} d join ${emails} e on e.id = d.email_id where not d.test and d.status = 'sent' and ${within(sql`e.sent_at`, r)})::int as reached,
          (select count(*) from ${emailDeliveries} d join ${emails} e on e.id = d.email_id where not d.test and d.status = 'failed' and ${within(sql`e.sent_at`, r)})::int as failed,
          (select count(*) from ${user} where ${user.noEmail} and ${user.noEmailSource} = 'unsubscribe' and ${within(user.noEmailAt, r)})::int as unsubscribed,
          (select count(*) from ${user})::int as accounts,
          (select count(*) from ${user} where ${user.noEmail} and not coalesce(${user.banned}, false))::int as "stopEmail",
          (select count(*) from ${user} where coalesce(${user.banned}, false))::int as banned`,
  );
  return { emails: Number(row.emails), reached: Number(row.reached), failed: Number(row.failed), unsubscribed: Number(row.unsubscribed), accounts: Number(row.accounts), stopEmail: Number(row.stopEmail), banned: Number(row.banned) };
}

/* ---------------------------------------------------------------- system */

export interface TableCounts {
  databaseBytes: number;
  rows: { table: string; n: number }[];
}

/** Row counts of the tables that grow, and the database's size (Neon's free plan stops at 0.5 GB). */
export async function tableCounts(db: DbOrTx): Promise<TableCounts> {
  const row = await one<Record<string, number | string>>(
    db,
    sql`select pg_database_size(current_database())::bigint as bytes,
          (select count(*) from ${listings})::int as listings,
          (select count(*) from ${user})::int as accounts,
          (select count(*) from ${session})::int as sessions,
          (select count(*) from ${listingEvents})::int as listing_events,
          (select count(*) from ${noticeEvents})::int as notice_events,
          (select count(*) from ${savedSearches})::int as saved_searches,
          (select count(*) from ${savedListings})::int as saved_listings,
          (select count(*) from ${digestSends})::int as digest_sends,
          (select count(*) from ${emails})::int as emails,
          (select count(*) from ${emailDeliveries})::int as email_deliveries`,
  );
  const { bytes, ...rest } = row;
  return { databaseBytes: Number(bytes), rows: Object.entries(rest).map(([table, n]) => ({ table, n: Number(n) })) };
}
