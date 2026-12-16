import { Elysia, t } from "elysia";
import {
  EmailAlreadyExistsError,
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
  );
