import { Elysia } from "elysia";
import { checkDatabaseConnection } from "./db/index.ts";
import { userRoute } from "./routes/user-route.ts";

const port = Number(process.env.PORT ?? 3000);

export const app = new Elysia()
  .get("/", () => ({
    status: "ok",
    message: "Bun + ElysiaJS + Drizzle + MySQL starter is running",
  }))
  .get("/health", async ({ set }) => {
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
  })
  .use(userRoute);

if (import.meta.main) {
  app.listen(port);
  console.log(`Server running at http://localhost:${app.server?.port ?? port}`);
}
