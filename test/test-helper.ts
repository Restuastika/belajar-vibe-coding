import { app } from "../src/index.ts";
import { db } from "../src/db/index.ts";
import { sessions, users } from "../src/db/schema.ts";

export async function resetDatabase(): Promise<void> {
  await db.delete(sessions);
  await db.delete(users);
}

export async function requestJson(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers: Record<string, string> = { ...options.headers };
  let body: string | undefined;

  if (options.rawBody !== undefined) {
    headers["content-type"] = headers["content-type"] ?? "application/json";
    body = options.rawBody;
  } else if (options.body !== undefined) {
    headers["content-type"] = headers["content-type"] ?? "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await app.handle(
    new Request(`http://localhost${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
    }),
  );

  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, json };
}

export async function registerUserFixture(input: {
  name: string;
  email: string;
  password: string;
}): Promise<void> {
  const res = await requestJson("/api/users", {
    method: "POST",
    body: input,
  });

  if (res.status !== 201) {
    throw new Error(`Expected 201 from fixture registration, got ${res.status}`);
  }
}

export async function loginUserFixture(input: {
  email: string;
  password: string;
}): Promise<string> {
  const res = await requestJson("/api/users/login", {
    method: "POST",
    body: input,
  });

  if (res.status !== 200 || typeof res.json.data !== "string") {
    throw new Error(`Expected 200 and token from fixture login, got ${res.status}`);
  }

  return res.json.data;
}
