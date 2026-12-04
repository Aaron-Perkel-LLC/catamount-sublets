/**
 * Loading states for the routes' loading.tsx files: grey blocks in the shape
 * of the page that is on its way. Every page here renders per request (they
 * read the session), so without these a click left the old page up, with no
 * sign anything was happening, until the new one had fully arrived. With
 * them the click answers at once, and Link prefetches everything above them
 * (the header, the admin frame) ahead of time.
 */

/** One grey block. Still under reduced motion. */
export function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-line/70 motion-reduce:animate-none ${className}`} />;
}

/** What a screen reader hears while the blocks are up. */
function Status() {
  return (
    <p role="status" className="sr-only">
      Loading…
    </p>
  );
}

/** The filter bar and the List/Map switch above Browse, in either view. */
function FilterBarBones() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Bone className="h-10 flex-1 md:max-w-md" />
        <Bone className="h-10 w-32" />
      </div>
      <div className="hidden gap-2 md:flex">
        {[0, 1, 2, 3, 4].map((i) => (
          <Bone key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
    </div>
  );
}

function CardBones() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-paper">
      <Bone className="aspect-[4/3] rounded-none" />
      <div className="flex flex-col gap-2 p-3">
        <Bone className="h-5 w-1/3" />
        <Bone className="h-4 w-3/4" />
        <Bone className="h-4 w-1/2" />
      </div>
    </div>
  );
}

/**
 * The board alone, under the filters: six cards for the list, or for the map
 * the same box MapViewLoader holds while MapLibre loads, so the map lands
 * where the block was. Also what Browse shows while its List/Map switch is
 * in flight (BoardBody), when the filters above stay up.
 */
export function BoardBones({ view }: { view: "list" | "map" }) {
  return (
    <>
      <Status />
      {view === "map" ? (
        <Bone className="h-[70dvh] min-h-[420px] rounded-xl" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardBones key={i} />
          ))}
        </div>
      )}
    </>
  );
}

export function BrowseSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <FilterBarBones />
      <Bone className="h-5 w-48" />
      <BoardBones view="list" />
    </div>
  );
}

export function MapSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <FilterBarBones />
      <BoardBones view="map" />
    </div>
  );
}

/** A single listing, My Post, Account: a heading and a column of content. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Status />
      <Bone className="h-8 w-56" />
      <Bone className="h-4 w-80 max-w-full" />
      <div className="mt-2 grid gap-4 md:grid-cols-[3fr_2fr]">
        <Bone className="h-72" />
        <div className="flex flex-col gap-3">
          <Bone className="h-24" />
          <Bone className="h-24" />
        </div>
      </div>
      <Bone className="h-40" />
    </div>
  );
}

/** An admin section's content, under the admin frame (which stays up). */
export function AdminSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Status />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Bone className="h-64 rounded-xl" />
      <Bone className="h-40 rounded-xl" />
    </div>
  );
}
