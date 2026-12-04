import { describe, expect, it } from "vitest";
import { neonEndpoint, previewDatabaseProblem } from "./preview-db";

const url = (ep: string, pooled = false) => `postgresql://u:p@${ep}${pooled ? "-pooler" : ""}.us-east-1.aws.neon.tech/db?sslmode=require`;

describe("neonEndpoint", () => {
  it("reads the endpoint from a URL or a host, pooled or not", () => {
    expect(neonEndpoint(url("ep-a-1"))).toBe("ep-a-1");
    expect(neonEndpoint(url("ep-a-1", true))).toBe("ep-a-1");
    expect(neonEndpoint("EP-A-1-pooler.us-east-1.aws.neon.tech")).toBe("ep-a-1");
    expect(neonEndpoint("")).toBeNull();
    expect(neonEndpoint(undefined)).toBeNull();
    expect(neonEndpoint("postgresql://")).toBeNull();
  });
});

describe("previewDatabaseProblem", () => {
  const ok = { DATABASE_URL: url("ep-prev-2", true), DATABASE_URL_UNPOOLED: url("ep-prev-2"), PRODUCTION_DATABASE_HOST: "ep-main-1.us-east-1.aws.neon.tech" };

  it("lets a preview migrate its own branch", () => {
    expect(previewDatabaseProblem(ok)).toBeNull();
  });
  it("refuses production's database, by either connection", () => {
    expect(previewDatabaseProblem({ ...ok, DATABASE_URL_UNPOOLED: url("ep-main-1"), DATABASE_URL: url("ep-main-1", true) })).toMatch(/production/);
    expect(previewDatabaseProblem({ ...ok, DATABASE_URL: url("ep-main-1", true) })).toMatch(/production/);
    expect(previewDatabaseProblem({ ...ok, PRODUCTION_DATABASE_HOST: url("ep-prev-2", true) })).toMatch(/production/);
  });
  it("refuses when it cannot tell", () => {
    expect(previewDatabaseProblem({ ...ok, PRODUCTION_DATABASE_HOST: undefined })).toMatch(/PRODUCTION_DATABASE_HOST/);
    expect(previewDatabaseProblem({ ...ok, DATABASE_URL_UNPOOLED: undefined })).toMatch(/not both set/);
    expect(previewDatabaseProblem({ ...ok, DATABASE_URL: "" })).toMatch(/not both set/);
  });
  it("refuses two different branches", () => {
    expect(previewDatabaseProblem({ ...ok, DATABASE_URL: url("ep-other-3", true) })).toMatch(/different/);
  });
  it("never repeats a connection string", () => {
    for (const env of [{ ...ok, DATABASE_URL: url("ep-main-1") }, { ...ok, DATABASE_URL: url("ep-other-3") }]) expect(previewDatabaseProblem(env)).not.toMatch(/u:p@|neon\.tech/);
  });
});
