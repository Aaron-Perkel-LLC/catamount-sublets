import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import type { AccountTier } from "@/lib/auth-allow";
import { type Auth, buildAuth } from "./config";

let auth: Auth | undefined;
let pending: Promise<Auth> | undefined;

/** The better-auth instance, built on first use over the app database. */
export async function getAuth(): Promise<Auth> {
  if (auth) return auth;
  pending ??= getDb().then((db) => (auth = buildAuth(db)));
  return pending;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  /** "student" or "community"; anything else reads as community (fails closed). What a viewer may see is getViewer()'s call (src/server/viewer.ts). */
  tier: AccountTier;
  legacyNetid: string | null;
}

/** The signed-in person, or null, read from the database (not the cookie cache). Banned accounts have no session. Once per request (layout, metadata and page all ask). */
export const getSessionUser = cache(async function getSessionUser(): Promise<SessionUser | null> {
  // headers() first: at build time it marks the page dynamic before anything builds the auth instance (which has no secret then).
  const requestHeaders = await headers();
  const a = await getAuth();
  // Never the five-minute signed cookie cache: a ban, a deleted session or a changed tier (phase 31) must
  // take effect on the next request, not up to five minutes later. One indexed read per request.
  const session = await a.api.getSession({ headers: requestHeaders, query: { disableCookieCache: true } });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: string; tier?: string; legacyNetid?: string | null };
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role === "admin" ? "admin" : "user",
    tier: u.tier === "student" ? "student" : "community",
    legacyNetid: u.legacyNetid ?? null,
  };
});

/** The signed-in person, or a redirect to sign-in that comes back to `next`. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

export class ForbiddenError extends Error {
  constructor() {
    super("Forbidden");
    this.name = "ForbiddenError";
  }
}

/** For Server Actions and Route Handlers: throws rather than redirects. */
export async function requireUserOrThrow(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ForbiddenError();
  return user;
}

/**
 * For admin pages: sign-in first, then anyone but the admin goes to Browse.
 * Every admin page calls it itself; the admin layout's check alone does not
 * guard a page (layouts and pages render in parallel).
 */
export async function requireAdminPage(next: string): Promise<SessionUser> {
  const user = await requireUser(next);
  if (user.role !== "admin") redirect("/browse");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUserOrThrow();
  if (user.role !== "admin") throw new ForbiddenError();
  return user;
}
