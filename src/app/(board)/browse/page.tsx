import type { Metadata } from "next";
import { AllSignedInOnly, SignedInOnlyNote } from "@/components/listings/SignedInOnlyNote";
import { ACCESS, DIGEST, SITE } from "@/config/site";
import { getDb } from "@/db";
import { BoardBody, BoardViewProvider } from "@/components/filters/board-view";
import { FilterBar } from "@/components/filters/FilterBar";
import { SaveSearchButton } from "@/components/filters/SaveSearchButton";
import { SortBar, SortIconSelect } from "@/components/filters/SortBar";
import { ListingsGrid } from "@/components/listings/ListingsGrid";
import { CampusProvider } from "@/components/listings/campus-context";
import { ListingViewProvider } from "@/components/listings/listing-view";
import { SavedProvider } from "@/components/listings/saved";
import { MapViewLoader } from "@/components/map/MapViewLoader";
import { BOARD_PATH, type BoardView, boardSearchParams, boardView, canonicalFilterQuery, defaultSearchName, filterSearchParams, MAP_PATH, parseListingQuery, type SearchParams, withQuery } from "@/lib/listing-filters";
import type { SessionUser } from "@/server/auth";
import { anyListingExists, browseListings, filterBounds } from "@/server/data/listings";
import { getNames } from "@/server/data/names";
import { publicBoardCount, publicBoardListings, signedInOnlyCount } from "@/server/data/public-listings";
import { boardSemesters, emptyActiveSemesters } from "@/server/data/semesters";
import { digestSubscriptionFor, savedSearchesFor } from "@/server/data/digest";
import { savedListingIds } from "@/server/data/saved-listings";
import { viewerCampus } from "@/server/campus";
import { getViewer, type Viewer } from "@/server/viewer";
import type { CampusKey } from "@/lib/campus";
import { seesFullListings } from "@/lib/viewer";

/** Signed in (any account): a plain title. Signed out: a page for search engines, the map view under its own address. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const map = boardView(await searchParams) === "map";
  if ((await getViewer()).user) return { title: `${map ? "Map" : "Browse"} · ${SITE.name}` };
  if (map) {
    return {
      title: `Map of sublets · ${SITE.name}`,
      description: `Sublets near campus on a map, each shown as its approximate area. Exact addresses are for ${ACCESS.audience}.`,
      alternates: { canonical: MAP_PATH },
    };
  }
  return {
    title: `Browse sublets · ${SITE.name}`,
    description: `Sublets near campus by price, semester and distance, from verified ${ACCESS.audience}. Addresses and contact details are for ${ACCESS.audience}.`,
    alternates: { canonical: BOARD_PATH },
  };
}

/**
 * The board, as a grid of cards or (`?view=map`) the same listings on a map,
 * with a List/Map switch between the two (ViewSwitch). Filters live in the
 * query string and are the same in both views; a change re-renders this page
 * (FilterBar replaces the URL). `/map` is the map's old address and redirects
 * here (next.config.ts). `?id=` is a share link coming back from sign-in:
 * every filter is dropped so a stale price or semester in the URL cannot hide
 * the card the link was sent to open. The map has no sort and opens no deep
 * link.
 *
 * What it shows is the viewer level's call (getViewer()): students and the
 * admin get the full board; signed-out visitors and community accounts get
 * the public one (PublicListing only, CLAUDE.md rule 9).
 */
export default async function BrowsePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const viewer = await getViewer();
  const params = await searchParams;
  const view = boardView(params);
  const raw = parseListingQuery(params);
  // A share link (`?id=`) drops every filter but keeps the campus: it only changes the distances shown.
  const query = view === "map" ? { ...raw, id: undefined, via: undefined } : raw.id ? { ...parseListingQuery({}), sort: raw.sort, id: raw.id, via: raw.via, campus: raw.campus } : raw;
  const campus = await viewerCampus(viewer, query.campus);
  // `?id=N&save=1`: back from the heart's sign-in prompt, so the listing that opens is saved too.
  const saveOpened = view === "list" && params.save === "1";
  if (!viewer.user || !seesFullListings(viewer.level)) return <PublicBrowse query={{ ...query, openTo: undefined }} view={view} campus={campus} viewer={viewer} saveOpened={saveOpened} />;
  const user = viewer.user;

  const db = await getDb();
  const measured = { ...query, campus };
  const [result, bounds, semesters, empty, anyExists, saved, digest, hearts] = await Promise.all([
    browseListings(db, measured, user.id),
    filterBounds(db, "full", campus),
    boardSemesters(db, "full"),
    emptyActiveSemesters(db, "full"),
    anyListingExists(db),
    savedSearchesFor(db, user.id),
    digestSubscriptionFor(db, user.id),
    savedListingIds(db, user.id),
  ]);

  const self = {
    signature: user.name && user.name !== user.email.split("@")[0] ? user.name : null,
    isAdmin: user.role === "admin",
    email: user.email,
  };
  const semesterName = query.semester ? semesters.find((s) => s.code === query.semester)?.name : undefined;

  return (
    <CampusProvider campus={campus}>
    <SavedProvider ids={hearts}>
    <ListingViewProvider viewer={self}>
      <BoardViewProvider view={view} maxDistance={query.maxDistance}>
      <div className="flex flex-col gap-4">
        <FilterBar
          view={view}
          query={query}
          campus={campus}
          bounds={bounds}
          semesters={semesters}
          emptySemesters={empty}
          count={result.filterCount}
          resultCount={result.listings.length}
          phoneTools={view === "list" ? <SortIconSelect sort={query.sort} /> : undefined}
        />
        <SortBar count={result.listings.length} semesterName={semesterName} filtered={result.filterCount > 0} sort={query.sort}>
          <SaveSearch query={measured} semesterName={semesterName} saved={saved} digestOn={digest.enabled} />
        </SortBar>
        <BoardBody>
        {view === "map" ? (
          <MapViewLoader listings={result.listings} />
        ) : (
          <ListingsGrid
            listings={result.listings}
            openId={query.id}
            openSource={query.via === "share" ? "share-link" : "deeplink"}
            anyExists={anyExists}
            filtered={result.filterCount > 0}
            saveOpened={saveOpened || undefined}
          />
        )}
        </BoardBody>
      </div>
      </BoardViewProvider>
    </ListingViewProvider>
    </SavedProvider>
    </CampusProvider>
  );
}

/**
 * "Get alerts for this search": saves Browse's own query string, the filter
 * half only, with the campus the viewer is measuring from (so the alert
 * matches what they see). Any account, student or community.
 */
function SaveSearch({
  query,
  semesterName,
  saved,
  digestOn,
}: {
  query: ReturnType<typeof parseListingQuery>;
  semesterName: string | undefined;
  saved: { query: string }[];
  digestOn: boolean;
}) {
  const filterQuery = filterSearchParams(query).toString();
  const canonical = canonicalFilterQuery(filterQuery);
  return (
    <SaveSearchButton
      query={filterQuery}
      suggestedName={defaultSearchName(query, semesterName, DIGEST.savedSearchNameMaxChars)}
      digestOn={digestOn}
      savedCount={saved.length}
      alreadySaved={saved.some((s) => s.query === canonical)}
    />
  );
}

/** A community account's saved searches, digest switch, hearts and name for Message poster; null signed out. */
async function communityExtras(user: SessionUser | null) {
  if (!user) return null;
  const db = await getDb();
  const [saved, digest, names, hearts] = await Promise.all([savedSearchesFor(db, user.id), digestSubscriptionFor(db, user.id), getNames(db, user.id), savedListingIds(db, user.id)]);
  return { saved, digest, hearts, relay: { name: [names.first, names.last].filter(Boolean).join(" "), email: user.email } };
}

/**
 * The public board, for a signed-out visitor or a community account:
 * PublicListing only (CLAUDE.md rule 9), the same filters bar without
 * roommate preferences, and the count of listings kept to students. A
 * community account also gets saved searches and Message poster.
 */
async function PublicBrowse({ query, view, campus, viewer, saveOpened }: { query: ReturnType<typeof parseListingQuery>; view: BoardView; campus: CampusKey; viewer: Viewer; saveOpened: boolean }) {
  const db = await getDb();
  const measured = { ...query, campus };
  const [result, bounds, semesters, empty, anyExists, hidden, publicCount, extras] = await Promise.all([
    publicBoardListings(db, measured),
    filterBounds(db, "public", campus),
    boardSemesters(db, "public"),
    emptyActiveSemesters(db, "public"),
    anyListingExists(db),
    signedInOnlyCount(db),
    publicBoardCount(db),
    communityExtras(viewer.user),
  ]);
  const community = extras !== null;
  // Where sign-in comes back to: these filters, in this view.
  const next = withQuery(BOARD_PATH, boardSearchParams({ ...query, sort: "newest" }, view));
  // Nothing public at all, but some kept to students: one message, not "N more" beside "No listings up right now".
  const allHidden = publicCount === 0 && hidden > 0;
  const semesterName = query.semester ? semesters.find((s) => s.code === query.semester)?.name : undefined;
  return (
    <CampusProvider campus={campus}>
    <SavedProvider ids={extras?.hearts ?? null}>
    <ListingViewProvider viewer={null} relay={extras?.relay ?? null}>
      <BoardViewProvider view={view} maxDistance={query.maxDistance}>
      <div className="flex flex-col gap-4">
        <FilterBar
          view={view}
          query={query}
          campus={campus}
          bounds={bounds}
          semesters={semesters}
          emptySemesters={empty}
          count={result.filterCount}
          resultCount={result.listings.length}
          phoneTools={view === "list" ? <SortIconSelect sort={query.sort} /> : undefined}
          signedOut
        />
        <SortBar count={result.listings.length} semesterName={semesterName} filtered={result.filterCount > 0} sort={query.sort}>
          {extras && <SaveSearch query={measured} semesterName={semesterName} saved={extras.saved} digestOn={extras.digest.enabled} />}
        </SortBar>
        {!allHidden && <SignedInOnlyNote count={hidden} next={next} community={community} />}
        <BoardBody>
        {view === "map" ? (
          <>
            {allHidden && <AllSignedInOnly count={hidden} next={next} community={community} />}
            {/* PublicListing only, each drawn as its approximate area (MapView), never a pin. */}
            <MapViewLoader listings={result.listings} />
          </>
        ) : (
          <ListingsGrid
            listings={result.listings}
            openId={query.id}
            openSource={query.via === "share" ? "share-link" : "deeplink"}
            anyExists={anyExists}
            filtered={result.filterCount > 0}
            signedOut
            community={community}
            saveOpened={saveOpened || undefined}
            emptyState={allHidden ? <AllSignedInOnly count={hidden} next={next} community={community} /> : undefined}
          />
        )}
        </BoardBody>
      </div>
      </BoardViewProvider>
    </ListingViewProvider>
    </SavedProvider>
    </CampusProvider>
  );
}
