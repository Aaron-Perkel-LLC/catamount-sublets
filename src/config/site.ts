/**
 * Everything that names the product or decides who may use it, in one place.
 * Code and email templates read these; they never spell a name, domain, handle
 * or address out. (A CI grep in Phase 8 enforces that for the old brand.)
 */

export const SITE = {
  name: "Burlington Sublets",
  /** Short form for places like the share text and the og:site_name. */
  shortName: "Burlington Sublets",
  domain: "burlingtonsublets.com",
  url: "https://burlingtonsublets.com",
  description:
    "Find and post sublets near campus in Burlington. Browse by price, semester and distance; every listing comes from a verified student.",
  /** The only support route the site advertises. */
  supportEmail: "aaron@burlingtonsublets.com",
  /** Transactional sender. Resend is verified on the root domain; iCloud keeps the inbound MX. */
  mailDomain: "burlingtonsublets.com",
  mailFrom: "Burlington Sublets <login@burlingtonsublets.com>",
  /** Sender for the admin's own mail (listing notices, access requests), so it filters apart from codes. */
  mailFromNotices: "Burlington Sublets <notices@burlingtonsublets.com>",
  /** Sender for the notes signed by the author (the welcome, an email the admin writes to one person): they are not about signing in. */
  mailFromPersonal: "Aaron at Burlington Sublets <aaron@burlingtonsublets.com>",
  mailReplyTo: "aaron@burlingtonsublets.com",
  /**
   * The weekly digest's own sending subdomain, verified in Resend separately
   * (records in docs/vercel-setup.md §5), so complaints about bulk mail can't
   * touch the root domain's reputation, which sign-in codes depend on.
   */
  mailDigestDomain: "updates.burlingtonsublets.com",
  mailFromDigest: "Burlington Sublets <digest@updates.burlingtonsublets.com>",
  /**
   * Sender for an email the admin writes to a group (src/server/services/email.ts):
   * signed by the author like his notes to one person, but from the bulk
   * subdomain, so a complaint about an announcement can't touch the root
   * domain either. Replies go to mailReplyTo.
   */
  mailFromGroup: "Aaron at Burlington Sublets <aaron@updates.burlingtonsublets.com>",
  /**
   * Messages people send a poster through the site (the relay). On their own
   * subdomain, verified in Resend separately and sent with its own key
   * (docs/vercel-setup.md §5b): a spam report on a relayed message can't
   * touch the address that sends sign-in codes, and one on a group email or
   * the digest can't keep a seeker's message out of a poster's inbox.
   */
  mailMessagesDomain: "messages.burlingtonsublets.com",
  mailFromMessages: "Burlington Sublets <relay@messages.burlingtonsublets.com>",
  /*
   * The digest footer's postal address is not here: it is the MAILING_ADDRESS
   * env var, read only by src/server/digest-config.ts (server-only), because
   * this file reaches the browser and the repo is public.
   */
  instagramHandle: "@burlingtonsublets",
  instagramUrl: "https://www.instagram.com/burlingtonsublets/",
  /** Shown in the footer and on the share page. Keep it. */
  disclaimer:
    "An independent student project, not affiliated with or endorsed by the University of Vermont or Champlain College.",
  /** Author credit (page metadata, the sign-off on the admin's email); no university wording. */
  author: "Aaron Perkel",
  authorUrl: "https://aaronperkel.com",
  /** The legal entity that runs the site: the copyright line and the privacy page. */
  operator: "Aaron Perkel LLC",
  operatorUrl: "https://aaronperkel.com",
  operatorLocation: "Burlington, Vermont",
  /** What the operator is, for the privacy page's "Who runs this site". */
  operatorKind: "a Vermont limited liability company",
} as const;

/**
 * The schools whose addresses make a **student** account: full listings
 * (address, poster, contact) and posting. Any other address that passes
 * assertEmailAllowed() (src/server/auth/allow.ts) makes a **community**
 * account, which sees what a signed-out visitor sees and can message posters
 * through the site. Add a school by adding it here.
 *
 * `localPart: "netid"` refuses a dot in the part before the @: UVM mailboxes
 * answer to netid@ and First.Last@, and accounts are keyed on the NetID form.
 * Champlain has no NetIDs, so any local part is fine there.
 */
/**
 * The addresses the site used to live at. Pages there answer with a permanent
 * redirect to the same path on SITE.url (next.config.ts); /api/ stays
 * reachable, because the one-click unsubscribe in mail that already went out
 * POSTs to the old host and mail providers don't follow a redirect. This is
 * the only place the old name may appear (scripts/check-brand.sh).
 */
export const FORMER_DOMAINS = ["catamountsublets.com", "www.catamountsublets.com"] as const;

export const SCHOOLS = [
  { key: "uvm", name: "UVM", domains: ["uvm.edu"], localPart: "netid" },
  { key: "champlain", name: "Champlain", domains: ["mymail.champlain.edu", "champlain.edu"], localPart: "any" },
] as const satisfies readonly { key: string; name: string; domains: readonly string[]; localPart: "netid" | "any" }[];

export type SchoolKey = (typeof SCHOOLS)[number]["key"];

/** Every school domain, for the allow rule. */
export const ALLOWED_EMAIL_DOMAINS: readonly string[] = SCHOOLS.flatMap((s) => s.domains);

/** Who the site is for, in words. Change with SCHOOLS. */
export const ACCESS = {
  /** Who may post and see everything. */
  audience: "UVM and Champlain students",
  /** The schools in a short run of words: "only show to UVM and Champlain students". */
  schools: "UVM and Champlain",
  /** How a message from a community account is labelled to the poster. */
  outside: "outside UVM/Champlain",
  /** The sign-in field's placeholder. */
  emailPlaceholder: "netid@uvm.edu",
  /** The sign-in hint, one line per kind of address. */
  emailHint: [
    "UVM: use your NetID email (netid@uvm.edu), not your first.last alias.",
    "Champlain: use your school email.",
    "Anyone else: any email works to browse, save searches and message posters.",
  ],
  /** The refusal for a UVM First.Last alias. */
  dottedRefusal: "Use your NetID email (netid@uvm.edu), not your first.last alias.",
} as const;

/**
 * Exact-address exceptions to the domain rule: the admin's own address(es), from
 * NEXT_PUBLIC_ADMIN_EMAILS (comma-separated, .env.example) rather than the repo. Public
 * because the sign-in form runs the same allow check in the browser.
 */
export const ALLOWED_EMAILS: readonly string[] = (process.env.NEXT_PUBLIC_ADMIN_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

/** Where admin notices (listing changes) and "Request your school" / "Request access" submissions go. */
export const ADMIN_INBOX: string | undefined = ALLOWED_EMAILS[0];

/**
 * Campus, for the distance filter and the 50-mile posting guard.
 * Waterman Building; the same point the legacy app used.
 */
export const CAMPUS = { lat: 44.477435, lon: -73.195323 } as const;

/**
 * The points Browse and Map can measure distance from ("0.4 mi from
 * Champlain"). The first is the default, the one every saved search stored
 * before the picker means, and the one share cards and listing pages use.
 * `school` is the SCHOOLS key whose students start on it. The medical center
 * is left out: it is about 0.2 mi from Waterman, so it would change nothing.
 */
export const CAMPUSES = [
  { key: "uvm", name: "UVM", lat: CAMPUS.lat, lon: CAMPUS.lon, school: "uvm" },
  // Champlain's hilltop campus off South Willard Street.
  { key: "champlain", name: "Champlain", lat: 44.474, lon: -73.2048, school: "champlain" },
] as const satisfies readonly { key: string; name: string; lat: number; lon: number; school: SchoolKey }[];

export type CampusKey = (typeof CAMPUSES)[number]["key"];

/**
 * What a signed-out visitor sees instead of the address (src/server/data/public-listings.ts).
 * The circle is keyed by the gridM-square cell the true point falls in (so
 * listings in one house share a circle) and centered minOffsetM–maxOffsetM
 * from the cell's center. A point in the cell is at most half its diagonal
 * (35.4 m) from that center, so the true point is always 60 − 35.4 = 24.6 m
 * to 110 + 35.4 = 145.4 m from the circle's center: never near the middle,
 * always inside radiusM (src/lib/geo-fuzz.test.ts checks both, corners
 * included). With fewer than `landingMinThumbs` public listings the front
 * page shows the count and the sign-in line instead of covers.
 */
export const PUBLIC_AREA = { radiusM: 150, gridM: 50, minOffsetM: 60, maxOffsetM: 110, landingMinThumbs: 4 } as const;

/** The named areas the approximate circle is labelled with (polygons in ./neighborhoods.ts, generated from docs/neighborhoods/). */
export { NEIGHBORHOOD_FALLBACK, NEIGHBORHOODS } from "./neighborhoods";

/** Posting limits. */
export const LIMITS = {
  photosPerListing: 25,
  uploadMaxBytes: 30 * 1024 * 1024,
  maxDistanceFromCampusMiles: 50,
  descriptionMaxChars: 4000,
  addressMaxChars: 255,
  displayNameMaxChars: 60,
  priceMax: 20000,
  /** Rooms one listing may cover; the same ceiling as bedrooms. */
  roomsMax: 20,
  /** Listings one account may keep on its Saved page. */
  savedListingsMax: 100,
} as const;

/**
 * The weekly saved-search digest. The cron runs hourly (vercel.json) and acts
 * on `weekday` from `hour` Eastern, then for `catchUpHours` more hours to
 * finish what a timed-out or crashed run left (src/server/services/digest.ts).
 */
export const DIGEST = {
  /** 0 = Sunday … 6 = Saturday, Eastern. */
  weekday: 1,
  /** Eastern hour, 24-hour clock. */
  hour: 8,
  catchUpHours: 3,
  maxSavedSearches: 10,
  /** The first digest after opting in covers listings since then, at most this far back. */
  firstWindowDays: 7,
  /**
   * Later digests start where the last one that went (or found nothing)
   * ended, at most this far back: a failed week rolls into the next, but a
   * long pause never produces a month-old pile.
   */
  maxWindowDays: 14,
  /** Listings written out in one email; the rest are "N more on the site". */
  maxListingsShown: 10,
  /** One small photo for the first listing only. Off: start text-only, turn on once inbox placement looks good. */
  firstListingThumbnail: false,
  savedSearchNameMaxChars: 60,
} as const;

/** One-time code settings; mirrored in the better-auth config. */
export const OTP = {
  length: 6,
  expiresInSeconds: 600,
  allowedAttempts: 3,
  /** No new code for the same address within this many seconds. */
  resendCooldownSeconds: 60,
  /** At most this many codes per address per hour. */
  perAddressPerHour: 5,
} as const;

/**
 * The holiday dressing (string lights under the header, snow on the front
 * page, a snowbank on the footer): shown on these Eastern days, both
 * inclusive, and gone by itself after `through` (src/lib/season.ts): up
 * through New Year's Day, off on 2 January. The years are written out, so it
 * does not return until these two dates are changed.
 */
export const HOLIDAY = { from: "2026-12-01", through: "2027-01-01" } as const;

/** The site this one replaces. */
export const LEGACY = {
  /** Named only in the one welcome message and the About page's history, so people recognise what moved. */
  name: "UVM Sublets",
  /** The About page's history: when the old site started (the author's recollection; no exact day is recorded), the day this site took over (Eastern), and the days it opened up. */
  started: "early 2025",
  movedOn: "2026-10-09",
  /** The day the site took its current name and address (Eastern). PLACEHOLDER: set to the real day at cutover; What's new hides its entry until then. */
  renamedOn: "2027-01-04",
  publicBrowsingOn: "2026-11-17",
  openedUpOn: "2026-12-02",
} as const;
