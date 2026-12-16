import { swagger } from "@elysiajs/swagger";
import { Elysia } from "elysia";
import { checkDatabaseConnection } from "./db/index.ts";
import { userRoute } from "./routes/user-route.ts";

const port = Number(process.env.PORT ?? 3000);

export const app = new Elysia()
  .use(
    swagger({
      path: "/swagger",
      documentation: {
        info: {
          title: "Belajar Vibe Coding API",
          version: "1.0.0",
          description:
            "REST API backend untuk autentikasi user (register, login, get current user, logout) dan health check.",
        },
        tags: [
          {
            name: "Health",
            description: "Endpoint pengecekan status server dan database",
          },
          {
            name: "Users",
            description:
              "Endpoint registrasi, login, profil user aktif, dan logout",
          },
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              description:
                "Masukkan UUID session token yang didapat dari POST /api/users/login",
            },
          },
        },
      },
    }),
  )
  .get(
    "/",
    () => ({
      status: "ok",
      message: "Bun + ElysiaJS + Drizzle + MySQL starter is running",
    }),
    {
      detail: {
        tags: ["Health"],
        summary: "Root status check",
        description: "Mengecek apakah server ElysiaJS berjalan normal.",
      },
    },
  )
  .get(
    "/health",
    async ({ set }) => {
      const dbConnected = await checkDatabaseConnection();

      if (!dbConnected) {
        set.status = 503;
        return {
          status: "degraded",
          database: "disconnected",
        };
      }

      return {
        status: "ok",
        database: "connected",
      };
    },
    {
      detail: {
        tags: ["Health"],
        summary: "Database & server health check",
        description: "Mengecek status server dan konektivitas database MySQL.",
      },
    },
  )
  .use(userRoute);

if (import.meta.main) {
  app.listen(port);
  console.log(`Server running at http://localhost:${app.server?.port ?? port}`);
}
