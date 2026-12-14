import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { apiNotFoundHandler, errorHandler } from "./middlewares/error-handler";

const app: Express = express();

app.disable("x-powered-by");

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: true, limit: "64kb" }));

app.use("/api", router);
app.use("/api", apiNotFoundHandler);

const staticDir = process.env["STATIC_PUBLIC_DIR"]?.trim();
if (staticDir && fs.existsSync(staticDir)) {
  const resolvedStaticDir = path.resolve(staticDir);
  const indexHtmlPath = path.join(resolvedStaticDir, "index.html");

  app.use(
    "/assets",
    express.static(path.join(resolvedStaticDir, "assets"), {
      maxAge: "1y",
      immutable: true,
    }),
  );

  app.use(
    express.static(resolvedStaticDir, {
      index: false,
      maxAge: "1h",
    }),
  );

  app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtmlPath);
  });

  logger.info({ staticDir: resolvedStaticDir }, "Serving static frontend assets");
}

app.use(errorHandler);

export default app;
