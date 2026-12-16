import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { app } from "../src/index.ts";
import { db, pool } from "../src/db/index.ts";
import { sessions, users } from "../src/db/schema.ts";
import {
  loginUserFixture,
  registerUserFixture,
  requestJson,
  resetDatabase,
} from "./test-helper.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("API Test Suite", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await pool.end();
  });

  describe("Health & Root Endpoints", () => {
    it("GET / returns 200 and server status", async () => {
      const res = await requestJson("/");
      expect(res.status).toBe(200);
      expect(res.json.status).toBe("ok");
      expect(typeof res.json.message).toBe("string");
    });

    it("GET /health returns 200 and connected database status", async () => {
      const res = await requestJson("/health");
      expect(res.status).toBe(200);
      expect(res.json).toEqual({
        status: "ok",
        database: "connected",
      });
    });
  });

  describe("Swagger Documentation", () => {
    it("GET /swagger returns 200 and Swagger UI HTML", async () => {
      const response = await app.handle(new Request("http://localhost/swagger"));
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(html.toLowerCase()).toContain("swagger");
    });

    it("GET /swagger/json returns valid OpenAPI spec with user endpoints and bearerAuth", async () => {
      const res = await requestJson("/swagger/json");

      expect(res.status).toBe(200);
      expect(typeof res.json.openapi).toBe("string");

      const paths = res.json.paths as Record<string, unknown>;
      expect(paths["/"]).toBeDefined();
      expect(paths["/health"]).toBeDefined();
      expect(paths["/api/users"]).toBeDefined();
      expect(paths["/api/users/login"]).toBeDefined();
      expect(paths["/api/users/current"]).toBeDefined();
      expect(paths["/api/users/logout"]).toBeDefined();

      const components = res.json.components as {
        securitySchemes?: Record<string, unknown>;
      };
      expect(components?.securitySchemes?.bearerAuth).toBeDefined();
    });
  });

  describe("POST /api/users (Register)", () => {
    it("registers a new user with @localhost email and stores bcrypt hash", async () => {
      const res = await requestJson("/api/users", {
        method: "POST",
        body: {
          name: "Eko",
          email: "eko@localhost",
          password: "rahasia",
        },
      });

      expect(res.status).toBe(201);
      expect(res.json).toEqual({ data: "OK" });

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, "eko@localhost"));

      expect(user).toBeDefined();
      expect(user?.name).toBe("Eko");
      expect(user?.email).toBe("eko@localhost");
      expect(user?.password).not.toBe("rahasia");
      expect(user?.password.startsWith("$2")).toBe(true);
      expect(
        user ? await Bun.password.verify("rahasia", user.password) : false,
      ).toBe(true);
      expect(user?.createdAt).toBeInstanceOf(Date);
    });

    it("accepts name with exact length of 255 characters", async () => {
      const maxName = "a".repeat(255);
      const res = await requestJson("/api/users", {
        method: "POST",
        body: {
          name: maxName,
          email: "max255@localhost",
          password: "rahasia",
        },
      });

      expect(res.status).toBe(201);
      expect(res.json).toEqual({ data: "OK" });
    });

    it("trims name whitespace and normalizes email to lowercase", async () => {
      const res = await requestJson("/api/users", {
        method: "POST",
        body: {
          name: "  Eko Kurniawan  ",
          email: "EKO@LocalHost",
          password: "rahasia",
        },
      });

      expect(res.status).toBe(201);

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, "eko@localhost"));

      expect(user?.name).toBe("Eko Kurniawan");
      expect(user?.email).toBe("eko@localhost");
    });

    it("rejects duplicate email including case-insensitive match", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });

      const res = await requestJson("/api/users", {
        method: "POST",
        body: {
          name: "Eko Lain",
          email: "EKO@localhost",
          password: "rahasia2",
        },
      });

      expect(res.status).toBe(400);
      expect(res.json).toEqual({ error: "Email sudah terdaftar" });
    });

    it("rejects empty body or invalid JSON", async () => {
      const emptyRes = await requestJson("/api/users", {
        method: "POST",
        body: {},
      });
      expect(emptyRes.status).toBe(400);
      expect(typeof emptyRes.json.error).toBe("string");

      const invalidJsonRes = await requestJson("/api/users", {
        method: "POST",
        rawBody: "{invalid-json",
      });
      expect(invalidJsonRes.status).toBe(400);
      expect(typeof invalidJsonRes.json.error).toBe("string");
    });

    it("rejects invalid name (empty, whitespace-only, missing, or > 255 chars)", async () => {
      const cases = [
        { name: "", email: "a@localhost", password: "rahasia" },
        { name: "   ", email: "b@localhost", password: "rahasia" },
        { email: "c@localhost", password: "rahasia" },
        { name: "a".repeat(256), email: "d@localhost", password: "rahasia" },
      ];

      for (const payload of cases) {
        const res = await requestJson("/api/users", {
          method: "POST",
          body: payload,
        });
        expect(res.status).toBe(400);
        expect(typeof res.json.error).toBe("string");
      }
    });

    it("rejects invalid email (empty, missing, invalid format, or > 255 chars)", async () => {
      const cases = [
        { name: "Eko", email: "", password: "rahasia" },
        { name: "Eko", password: "rahasia" },
        { name: "Eko", email: "bukan-email", password: "rahasia" },
        {
          name: "Eko",
          email: `${"a".repeat(250)}@localhost`,
          password: "rahasia",
        },
      ];

      for (const payload of cases) {
        const res = await requestJson("/api/users", {
          method: "POST",
          body: payload,
        });
        expect(res.status).toBe(400);
        expect(typeof res.json.error).toBe("string");
      }
    });

    it("rejects empty or missing password", async () => {
      const cases = [
        { name: "Eko", email: "eko@localhost", password: "" },
        { name: "Eko", email: "eko@localhost" },
      ];

      for (const payload of cases) {
        const res = await requestJson("/api/users", {
          method: "POST",
          body: payload,
        });
        expect(res.status).toBe(400);
        expect(typeof res.json.error).toBe("string");
      }
    });
  });

  describe("POST /api/users/login", () => {
    it("logs in with valid credentials, returns UUID token, and saves session", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });

      const res = await requestJson("/api/users/login", {
        method: "POST",
        body: {
          email: "eko@localhost",
          password: "rahasia",
        },
      });

      expect(res.status).toBe(200);
      expect(typeof res.json.data).toBe("string");
      expect(UUID_REGEX.test(res.json.data as string)).toBe(true);

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, "eko@localhost"));
      const [session] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.token, res.json.data as string));

      expect(session).toBeDefined();
      expect(session?.userId).toBe(user?.id);
    });

    it("logs in with uppercase email and creates distinct tokens on repeated logins", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });

      const res1 = await requestJson("/api/users/login", {
        method: "POST",
        body: { email: "EKO@localhost", password: "rahasia" },
      });
      const res2 = await requestJson("/api/users/login", {
        method: "POST",
        body: { email: "eko@LOCALHOST", password: "rahasia" },
      });

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(res1.json.data).not.toBe(res2.json.data);
    });

    it("returns 401 when email is not registered", async () => {
      const res = await requestJson("/api/users/login", {
        method: "POST",
        body: {
          email: "tidakada@localhost",
          password: "rahasia",
        },
      });

      expect(res.status).toBe(401);
      expect(res.json).toEqual({ error: "Email atau password salah" });
    });

    it("returns 401 when password is wrong", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });

      const res = await requestJson("/api/users/login", {
        method: "POST",
        body: {
          email: "eko@localhost",
          password: "salah",
        },
      });

      expect(res.status).toBe(401);
      expect(res.json).toEqual({ error: "Email atau password salah" });
    });

    it("returns 400 for invalid login request body", async () => {
      const cases = [
        {},
        { email: "", password: "rahasia" },
        { email: "bukan-email", password: "rahasia" },
        { email: `${"a".repeat(250)}@localhost`, password: "rahasia" },
        { email: "eko@localhost", password: "" },
        { email: "eko@localhost" },
      ];

      for (const payload of cases) {
        const res = await requestJson("/api/users/login", {
          method: "POST",
          body: payload,
        });
        expect(res.status).toBe(400);
        expect(typeof res.json.error).toBe("string");
      }

      const invalidJsonRes = await requestJson("/api/users/login", {
        method: "POST",
        rawBody: "{invalid-json",
      });
      expect(invalidJsonRes.status).toBe(400);
      expect(typeof invalidJsonRes.json.error).toBe("string");
    });
  });

  describe("GET /api/users/current", () => {
    it("returns current user profile without password for valid Bearer token", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      const token = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });

      const res = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(200);
      expect(typeof res.json.id).toBe("number");
      expect(res.json.name).toBe("Eko");
      expect(res.json.email).toBe("eko@localhost");
      expect(typeof res.json.created_at).toBe("string");
      expect("password" in res.json).toBe(false);
    });

    it("returns the matching user when multiple users and sessions exist", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      await registerUserFixture({
        name: "Budi",
        email: "budi@localhost",
        password: "rahasia2",
      });

      const tokenEko = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });
      const tokenBudi = await loginUserFixture({
        email: "budi@localhost",
        password: "rahasia2",
      });

      const resEko = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${tokenEko}` },
      });
      const resBudi = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${tokenBudi}` },
      });

      expect(resEko.status).toBe(200);
      expect(resEko.json.email).toBe("eko@localhost");
      expect(resBudi.status).toBe(200);
      expect(resBudi.json.email).toBe("budi@localhost");
    });

    it("returns 401 for missing, malformed, unknown, or logged-out tokens", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      const token = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });

      const unauthorizedHeaders: Array<Record<string, string> | undefined> = [
        undefined,
        { authorization: "" },
        { authorization: "   " },
        { authorization: `Basic ${token}` },
        { authorization: token },
        { authorization: "Bearer   " },
        { authorization: "Bearer 00000000-0000-0000-0000-000000000000" },
      ];

      for (const headers of unauthorizedHeaders) {
        const res = await requestJson("/api/users/current", { headers });
        expect(res.status).toBe(401);
        expect(res.json).toEqual({ error: "Unauthorized" });
      }

      await requestJson("/api/users/logout", {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });

      const afterLogout = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.json).toEqual({ error: "Unauthorized" });
    });
  });

  describe("DELETE /api/users/logout", () => {
    it("deletes session from database and invalidates token", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      const token = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });

      const res = await requestJson("/api/users/logout", {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(200);
      expect(res.json).toEqual({ data: "OK" });

      const remaining = await db
        .select()
        .from(sessions)
        .where(eq(sessions.token, token));
      expect(remaining.length).toBe(0);

      const reuseCurrent = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(reuseCurrent.status).toBe(401);
      expect(reuseCurrent.json).toEqual({ error: "Unauthorized" });
    });

    it("only deletes the targeted session without affecting other sessions", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      await registerUserFixture({
        name: "Budi",
        email: "budi@localhost",
        password: "rahasia2",
      });

      const tokenEko1 = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });
      const tokenEko2 = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });
      const tokenBudi = await loginUserFixture({
        email: "budi@localhost",
        password: "rahasia2",
      });

      const logoutRes = await requestJson("/api/users/logout", {
        method: "DELETE",
        headers: { authorization: `Bearer ${tokenEko1}` },
      });
      expect(logoutRes.status).toBe(200);

      const eko2Current = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${tokenEko2}` },
      });
      const budiCurrent = await requestJson("/api/users/current", {
        headers: { authorization: `Bearer ${tokenBudi}` },
      });

      expect(eko2Current.status).toBe(200);
      expect(eko2Current.json.email).toBe("eko@localhost");
      expect(budiCurrent.status).toBe(200);
      expect(budiCurrent.json.email).toBe("budi@localhost");
    });

    it("returns 401 for missing, malformed, unknown, or already logged-out token", async () => {
      await registerUserFixture({
        name: "Eko",
        email: "eko@localhost",
        password: "rahasia",
      });
      const token = await loginUserFixture({
        email: "eko@localhost",
        password: "rahasia",
      });

      const unauthorizedHeaders: Array<Record<string, string> | undefined> = [
        undefined,
        { authorization: "" },
        { authorization: `Basic ${token}` },
        { authorization: token },
        { authorization: "Bearer   " },
        { authorization: "Bearer 00000000-0000-0000-0000-000000000000" },
      ];

      for (const headers of unauthorizedHeaders) {
        const res = await requestJson("/api/users/logout", {
          method: "DELETE",
          headers,
        });
        expect(res.status).toBe(401);
        expect(res.json).toEqual({ error: "Unauthorized" });
      }

      const firstLogout = await requestJson("/api/users/logout", {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(firstLogout.status).toBe(200);

      const secondLogout = await requestJson("/api/users/logout", {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(secondLogout.status).toBe(401);
      expect(secondLogout.json).toEqual({ error: "Unauthorized" });
    });
  });
});
