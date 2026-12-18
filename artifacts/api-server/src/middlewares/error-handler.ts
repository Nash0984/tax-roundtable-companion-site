import type { ErrorRequestHandler, RequestHandler } from "express";
import { logger } from "../lib/logger";

interface HttpErrorLike {
  status?: number;
  statusCode?: number;
  type?: string;
  body?: unknown;
}

function getHttpErrorInfo(err: unknown): HttpErrorLike {
  if (typeof err === "object" && err !== null) {
    return err as HttpErrorLike;
  }
  return {};
}

export const apiNotFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: "API route not found.",
    code: "NOT_FOUND",
  });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const info = getHttpErrorInfo(err);
  const status = info.status ?? info.statusCode;

  if (info.type === "entity.too.large" || status === 413) {
    res.status(413).json({
      error: "Request body exceeds the 64kb size limit.",
      code: "PAYLOAD_TOO_LARGE",
    });
    return;
  }

  if (
    info.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && status === 400 && "body" in info)
  ) {
    res.status(400).json({
      error: "Request body contains malformed JSON.",
      code: "INVALID_JSON",
    });
    return;
  }

  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({
      error: "Invalid request.",
      code: "BAD_REQUEST",
    });
    return;
  }

  const requestId = typeof req.id === "string" || typeof req.id === "number" ? String(req.id) : undefined;
  logger.error(
    { err, reqId: requestId, method: req.method, path: req.path },
    "Unhandled request error",
  );

  res.status(500).json({
    error: "Internal server error.",
    code: "INTERNAL_SERVER_ERROR",
    ...(requestId ? { requestId } : {}),
  });
};
