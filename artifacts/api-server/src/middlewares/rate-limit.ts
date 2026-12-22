import { rateLimit } from "express-rate-limit";

function shouldSkipRateLimit(): boolean {
  return process.env["NODE_ENV"] === "test" && process.env["ENABLE_RATE_LIMIT_IN_TEST"] !== "1";
}

export const publicWriteRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  message: {
    error: "Too many submissions from this network. Please wait a few minutes and try again.",
    code: "RATE_LIMIT_EXCEEDED",
  },
});

export const assistantRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  message: {
    error: "Too many assistant questions in a short period. Please wait a few minutes and try again.",
    code: "RATE_LIMIT_EXCEEDED",
  },
});
