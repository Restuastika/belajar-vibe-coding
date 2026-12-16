import { Elysia, t } from "elysia";
import {
  EmailAlreadyExistsError,
  InvalidCredentialsError,
  loginUser,
  registerUser,
  UserValidationError,
} from "../services/user-service.ts";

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
        name: t.String({ minLength: 1 }),
        email: t.String({ minLength: 1, pattern: "^[^\\s@]+@[^\\s@]+$" }),
        password: t.String({ minLength: 1 }),
      }),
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
        email: t.String({ minLength: 1, pattern: "^[^\\s@]+@[^\\s@]+$" }),
        password: t.String({ minLength: 1 }),
      }),
    },
  );
