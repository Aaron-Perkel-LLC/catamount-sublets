/**
 * What's new (/whats-new): student-facing changes only, never admin or
 * internal work. Newest first. Each entry is an Eastern date, a title, one
 * to three plain sentences, and an optional link to a page here. An entry
 * dated in the future stays hidden until that day (Eastern).
 *
 * Every PR with a user-visible change adds an entry here (CLAUDE.md).
 * School names come from SCHOOLS (CLAUDE.md rule 4).
 */
import { CAMPUSES, LEGACY, SCHOOLS, SITE } from "@/config/site";

export interface ChangelogEntry {
  /** Eastern calendar date, "YYYY-MM-DD". */
  date: string;
  title: string;
  body: string;
  link?: { href: string; label: string };
}

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    date: LEGACY.renamedOn,
    title: `We're now ${SITE.name}`,
    body: `The site has a new name and a new address, ${SITE.domain}. Nothing else changed: your account, your listing, your saved places and your saved searches are all here, and old links bring you to the right page. You'll need to sign in once more at the new address.`,
    link: { href: "/about", label: "About" },
  },
  {
    date: "2026-12-04",
    title: "Browse and the map are one page",
    body: "On a computer, Browse now has the same List and Map switch as on a phone, beside the count of sublets. Your filters stay as they are when you switch, and old links to the map still work. With a distance set, the map draws a dashed ring around campus showing how far it reaches.",
    link: { href: "/browse?view=map", label: "Open the map" },
  },
  {
    date: "2026-12-04",
    title: "Save the places you like",
    body: "Every listing now has a heart. Press it to keep the listing on your Saved page, so you can compare places and come back to them from any device. Only you see your list, and it works with any account.",
    link: { href: "/saved", label: "Saved" },
  },
  {
    date: "2026-12-04",
    title: "An About page",
    body: "A new page says who the site is for (anyone can browse, any email can sign in to message posters, and students post) and how it got here. It's linked at the bottom of every page.",
    link: { href: "/about", label: "About" },
  },
  {
    date: "2026-12-04",
    title: "A simpler front page",
    body: "The front page now has one box for finding a place, with a quick search by semester, rent and campus, and one for posting yours. The search button counts the sublets that match as you choose.",
  },
  {
    date: "2026-12-03",
    title: "Distance from your campus",
    body: `Distances on Browse and Map can now be measured from ${CAMPUSES.map((c) => c.name).join(" or ")}: pick one beside the distance slider. It starts on your own school, remembers your choice, and saved searches and alerts keep the campus they were saved with.`,
    link: { href: "/browse", label: "Browse" },
  },
  {
    date: "2026-12-03",
    title: "Message a poster without leaving the site",
    body: "Message on a listing now sends your note to the poster straight from the site, and they reply to your email. Their email address is still right there if you'd rather write from your own email app.",
  },
  {
    date: "2026-12-02",
    title: `${SCHOOLS[1].name} students, and everyone else`,
    body: `${SCHOOLS[1].name} students and staff can now sign in with their school email and post, just like at ${SCHOOLS[0].name}. Anyone else can sign in with any email to save searches and message posters through the site; they see what signed-out visitors see, never your address or contact. To stop their messages, turn them off on My post.`,
    link: { href: "/post", label: "My post" },
  },
  {
    date: "2026-12-01",
    title: "More room for listings on a phone",
    body: "On a phone, the top of Browse took four rows before the first listing. Now Sort is the arrows button beside Filters (with a dot when you've changed the order), and Alerts sits on the same line as the number of sublets, so listings start two rows sooner.",
  },
  {
    date: "2026-12-01",
    title: "Pages answer your click right away",
    body: "Moving between Browse, Map, your post and the other pages used to leave the old page on screen, with no sign anything was happening, until the new one had fully loaded. Now the new page's outline shows the moment you click and fills in as it arrives.",
  },
  {
    date: "2026-12-01",
    title: "Dressed for the holidays",
    body: "String lights under the header, a little snow on the front page and a snowbank along the bottom, through New Year's Day. The snow holds still if your device is set to reduce motion.",
  },
  {
    date: "2026-11-30",
    title: "Adding photos on a phone",
    body: "With an odd number of photos, the Add more tile on the post form was wider than the photos beside it and pushed the page sideways on a phone. It's now the same size as your photos, and the page stays put.",
  },
  {
    date: "2026-11-24",
    title: "Whole places and several rooms",
    body: "A listing can now cover more than one room, and say whether its price is per room or for the whole place. Browse, Map and your saved searches compare every listing by its price per room, so a $3,200 house of four rooms counts as $800. You can also filter by 2+, 3+ or 4+ rooms, or by no roommates.",
  },
  {
    date: "2026-11-21",
    title: "Every listing is public",
    body: "As we emailed on Nov 17, listings are now visible to signed-out visitors. They see price, semester, size, photos and the rough neighborhood, never your name, contact, address, title or description. My post no longer has a switch for this; if you need yours kept to signed-in students, email us.",
    link: { href: "/privacy", label: "Who sees what" },
  },
  {
    date: "2026-11-17",
    title: "An Account link and a What's new page",
    body: "Account now has its own link at the top right, next to Sign out (in the menu on a phone). This page lists what's changed, and a dot next to What's new at the bottom of the page means there's something you haven't seen.",
  },
  {
    date: "2026-11-17",
    title: "Browse without signing in",
    body: "Anyone can now look through Browse and Map and open a listing. Signed-out visitors see the price, photos and a rough area, never your name, contact, address or description.",
    link: { href: "/browse", label: "Browse listings" },
  },
  {
    date: "2026-11-16",
    title: "Saved searches and weekly alerts",
    body: 'On Browse, "Get alerts for this search" saves your filters. Every Monday morning we email you new listings that match. Rename, delete or turn off alerts in Account.',
    link: { href: "/account#alerts", label: "Your alerts" },
  },
  {
    date: "2026-11-15",
    title: "Did you find a subletter?",
    body: "When you delete your listing, we ask whether you found a subletter; any answer, or Skip, deletes it in one tap.",
  },
  {
    date: "2026-10-11",
    title: "Names with apostrophes and periods",
    body: "Names like O'Brien typed on an iPhone, and St. John, now save as you typed them.",
    link: { href: "/account", label: "Account" },
  },
  {
    date: "2026-10-10",
    title: "Card photos line up",
    body: "Every listing card's photo is the same shape in every browser, so tall photos no longer stretch their card.",
  },
  {
    date: "2026-10-09",
    title: "A new home for sublets",
    body: "The board moved here. You sign in with a code we email you, with no password to remember.",
  },
  {
    date: "2026-10-09",
    title: "Posting is quicker",
    body: 'A new listing starts with your photos, and they upload when you press Post. Afterwards you\'re back at the top with "Your listing is live." Students at other schools can ask for access from the front page.',
    link: { href: "/request", label: "Request access" },
  },
  {
    date: "2026-10-09",
    title: "Map pins open in view",
    body: "Opening a pin on the map now centres it with room for its popup, and the popup's close button is easier to tap.",
    link: { href: "/browse?view=map", label: "Open the map" },
  },
];
