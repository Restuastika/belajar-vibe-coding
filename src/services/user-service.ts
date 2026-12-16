import { eq } from "drizzle-orm";
import { db } from "../db/index.ts";
import { sessions, users } from "../db/schema.ts";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface CurrentUserResponse {
  id: number;
  name: string;
  email: string;
  created_at: string;
}

export class EmailAlreadyExistsError extends Error {
  constructor(message = "Email sudah terdaftar") {
    super(message);
    this.name = "EmailAlreadyExistsError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor(message = "Email atau password salah") {
    super(message);
    this.name = "InvalidCredentialsError";
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class UserValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserValidationError";
  }
}

/**
 * Memeriksa apakah error berasal dari pelanggaran unique constraint MySQL (ER_DUP_ENTRY / errno 1062).
 */
function isDuplicateEntryError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const err = error as {
    code?: unknown;
    errno?: unknown;
    cause?: { code?: unknown; errno?: unknown };
  };

  return (
    err.code === "ER_DUP_ENTRY" ||
    err.errno === 1062 ||
    err.cause?.code === "ER_DUP_ENTRY" ||
    err.cause?.errno === 1062
  );
}

/**
 * Mendaftarkan user baru: memvalidasi serta menormalisasi input, memastikan email belum terdaftar,
 * meng-hash password dengan bcrypt, lalu menyimpan user ke database.
 */
export async function registerUser(input: RegisterUserInput): Promise<void> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!name) {
    throw new UserValidationError("Nama tidak boleh kosong");
  }

  if (name.length > 255) {
    throw new UserValidationError("Nama maksimal 255 karakter");
  }

  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new UserValidationError("Format email tidak valid");
  }

  if (email.length > 255) {
    throw new UserValidationError("Email maksimal 255 karakter");
  }

  if (!password) {
    throw new UserValidationError("Password tidak boleh kosong");
  }

  const existingUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUsers.length > 0) {
    throw new EmailAlreadyExistsError();
  }

  const hashedPassword = await Bun.password.hash(password, {
    algorithm: "bcrypt",
    cost: 10,
  });

  try {
    await db.insert(users).values({
      name,
      email,
      password: hashedPassword,
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      throw new EmailAlreadyExistsError();
    }
    throw error;
  }
}

/**
 * Mengautentikasi user berdasarkan email dan password, lalu membuat dan menyimpan token session UUID baru.
 * Mengembalikan token session apabila kredensial valid.
 */
export async function loginUser(input: LoginUserInput): Promise<string> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new UserValidationError("Format email tidak valid");
  }

  if (!password) {
    throw new UserValidationError("Password tidak boleh kosong");
  }

  const [user] = await db
    .select({
      id: users.id,
      password: users.password,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    throw new InvalidCredentialsError();
  }

  const isPasswordValid = await Bun.password.verify(password, user.password);
  if (!isPasswordValid) {
    throw new InvalidCredentialsError();
  }

  const token = crypto.randomUUID();

  await db.insert(sessions).values({
    token,
    userId: user.id,
  });

  return token;
}

/**
 * Mengambil data profil user yang sedang login berdasarkan token session tanpa menyertakan password.
 */
export async function getCurrentUser(token: string): Promise<CurrentUserResponse> {
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    throw new UnauthorizedError();
  }

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.token, trimmedToken))
    .limit(1);

  if (!user) {
    throw new UnauthorizedError();
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    created_at: user.createdAt.toISOString(),
  };
}

/**
 * Melakukan logout dengan memvalidasi keberadaan token di tabel sessions lalu menghapusnya dari database.
 */
export async function logoutUser(token: string): Promise<void> {
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    throw new UnauthorizedError();
  }

  const [session] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.token, trimmedToken))
    .limit(1);

  if (!session) {
    throw new UnauthorizedError();
  }

  await db.delete(sessions).where(eq(sessions.id, session.id));
}
