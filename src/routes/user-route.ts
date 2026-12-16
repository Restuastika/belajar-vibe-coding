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

function errorResponseSchema(exampleMessage: string) {
  return t.Object(
    {
      error: t.String({ example: exampleMessage }),
    },
    {
      example: {
        error: exampleMessage,
      },
    },
  );
}

const okResponseSchema = t.Object(
  {
    data: t.String({ example: "OK" }),
  },
  {
    example: {
      data: "OK",
    },
  },
);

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
        name: t.String({ minLength: 1, maxLength: 255, example: "Eko" }),
        email: t.String({
          minLength: 1,
          maxLength: 255,
          pattern: "^[^\\s@]+@[^\\s@]+$",
          example: "eko@localhost",
        }),
        password: t.String({ minLength: 1, example: "rahasia" }),
      }),
      response: {
        201: okResponseSchema,
        400: errorResponseSchema("Email sudah terdaftar"),
      },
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
          example: "eko@localhost",
        }),
        password: t.String({ minLength: 1, example: "rahasia" }),
      }),
      response: {
        200: t.Object(
          {
            data: t.String({
              example: "550e8400-e29b-41d4-a716-446655440000",
            }),
          },
          {
            example: {
              data: "550e8400-e29b-41d4-a716-446655440000",
            },
          },
        ),
        400: errorResponseSchema("Request body tidak valid"),
        401: errorResponseSchema("Email atau password salah"),
      },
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
    response: {
      200: t.Object(
        {
          id: t.Number({ example: 1 }),
          name: t.String({ example: "Eko" }),
          email: t.String({ example: "eko@localhost" }),
          created_at: t.String({ example: "2026-12-16T10:00:00.000Z" }),
        },
        {
          example: {
            id: 1,
            name: "Eko",
            email: "eko@localhost",
            created_at: "2026-12-16T10:00:00.000Z",
          },
        },
      ),
      401: errorResponseSchema("Unauthorized"),
    },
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
    response: {
      200: okResponseSchema,
      401: errorResponseSchema("Unauthorized"),
    },
    detail: {
      tags: ["Users"],
      summary: "Logout user dan hapus session",
      description:
        "Menghapus session token aktif dari database sehingga token tidak dapat digunakan kembali.",
      security: [{ bearerAuth: [] }],
    },
  });
