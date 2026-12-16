import { Elysia, t } from "elysia";
import {
  EmailAlreadyExistsError,
  getCurrentUser,
  InvalidCredentialsError,
  loginUser,
  logoutUser,
  registerUser,
  UnauthorizedError,
  UserValidationError,
} from "../services/user-service.ts";

function extractBearerToken(authHeader: string | null): string {
  if (!authHeader) {
    throw new UnauthorizedError();
  }

  const match = authHeader.trim().match(/^Bearer\s+(\S+)$/i);
  if (!match || !match[1]) {
    throw new UnauthorizedError();
  }

  return match[1];
}

export const userRoute = new Elysia({ prefix: "/api" })
  .onError(({ code, error, set }) => {
    if (code === "VALIDATION" || code === "PARSE") {
      set.status = 400;
      return {
        error: "Request body tidak valid",
      };
    }

    if (error instanceof EmailAlreadyExistsError) {
      set.status = 400;
      return {
        error: error.message,
      };
    }

    if (error instanceof InvalidCredentialsError) {
      set.status = 401;
      return {
        error: error.message,
      };
    }

    if (error instanceof UnauthorizedError) {
      set.status = 401;
      return {
        error: error.message,
      };
    }

    if (error instanceof UserValidationError) {
      set.status = 400;
      return {
        error: error.message,
      };
    }
  })
  .post(
    "/users",
    async ({ body, set }) => {
      try {
        await registerUser(body);
        set.status = 201;
        return {
          data: "OK",
        };
      } catch (error) {
        if (error instanceof EmailAlreadyExistsError) {
          set.status = 400;
          return {
            error: error.message,
          };
        }

        if (error instanceof UserValidationError) {
          set.status = 400;
          return {
            error: error.message,
          };
        }

        throw error;
      }
    },
    {
      body: t.Object({
        name: t.String({ minLength: 1, maxLength: 255 }),
        email: t.String({
          minLength: 1,
          maxLength: 255,
          pattern: "^[^\\s@]+@[^\\s@]+$",
        }),
        password: t.String({ minLength: 1 }),
      }),
      detail: {
        tags: ["Users"],
        summary: "Register user baru",
        description:
          "Mendaftarkan user baru dengan validasi panjang maksimal 255 karakter dan hashing password bcrypt.",
      },
    },
  )
  .post(
    "/users/login",
    async ({ body, set }) => {
      try {
        const token = await loginUser(body);
        set.status = 200;
        return {
          data: token,
        };
      } catch (error) {
        if (error instanceof InvalidCredentialsError) {
          set.status = 401;
          return {
            error: error.message,
          };
        }

        if (error instanceof UserValidationError) {
          set.status = 400;
          return {
            error: error.message,
          };
        }

        throw error;
      }
    },
    {
      body: t.Object({
        email: t.String({
          minLength: 1,
          maxLength: 255,
          pattern: "^[^\\s@]+@[^\\s@]+$",
        }),
        password: t.String({ minLength: 1 }),
      }),
      detail: {
        tags: ["Users"],
        summary: "Login user dan dapatkan session token",
        description:
          "Memverifikasi email dan password lalu mengembalikan UUID session token.",
      },
    },
  )
  .get("/users/current", async ({ request, set }) => {
    try {
      const token = extractBearerToken(request.headers.get("authorization"));
      const user = await getCurrentUser(token);
      set.status = 200;
      return user;
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        set.status = 401;
        return {
          error: error.message,
        };
      }

      throw error;
    }
  },
  {
    detail: {
      tags: ["Users"],
      summary: "Ambil profil user yang sedang login",
      description:
        "Mengambil data user aktif berdasarkan Bearer session token tanpa menyertakan password.",
      security: [{ bearerAuth: [] }],
    },
  })
  .delete("/users/logout", async ({ request, set }) => {
    try {
      const token = extractBearerToken(request.headers.get("authorization"));
      await logoutUser(token);
      set.status = 200;
      return {
        data: "OK",
      };
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        set.status = 401;
        return {
          error: error.message,
        };
      }

      throw error;
    }
  },
  {
    detail: {
      tags: ["Users"],
      summary: "Logout user dan hapus session",
      description:
        "Menghapus session token aktif dari database sehingga token tidak dapat digunakan kembali.",
      security: [{ bearerAuth: [] }],
    },
  });
