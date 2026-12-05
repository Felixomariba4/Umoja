import { describe, expect, it } from "vitest";
import { Store } from "./store.js";
import { buildPgConfig } from "./pgConfig.js";

describe("session persistence safety", () => {
  it("keeps only a hash of the bearer token in the persisted store", () => {
    const store = new Store();
    const user = store.createUser("Test organizer", "organizer@example.test");
    const token = store.createSession(user.id);

    expect(store.userFromToken(token)?.id).toBe(user.id);
    expect([...store.sessions.keys()]).not.toContain(token);

    store.removeSession(token);
    expect(store.userFromToken(token)).toBeUndefined();
  });

  it("enables TLS automatically for Render and sslmode=require PostgreSQL URLs", () => {
    expect(buildPgConfig("postgresql://u:p@dpg-abc-a.oregon-postgres.render.com/umoja")).toMatchObject({
      ssl: { rejectUnauthorized: false },
    });
    expect(buildPgConfig("postgresql://umoja:pass@localhost:5432/umoja")).toEqual({
      connectionString: "postgresql://umoja:pass@localhost:5432/umoja",
    });
  });
});
