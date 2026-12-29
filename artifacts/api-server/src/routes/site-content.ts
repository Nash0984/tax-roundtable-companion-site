import { Router, type IRouter } from "express";
import { getNeonPool } from "@workspace/db/neon";
import { registerSiteContentAdminRoutes } from "./site-content/admin-routes";
import { registerSiteContentPublicRoutes } from "./site-content/public-routes";
import type { SiteContentRouterDeps } from "./site-content/shared";

export { invalidateBootstrapCache, type SiteContentRouterDeps } from "./site-content/shared";
export { createSiteSettingsRouter, type SiteSettings } from "./site-content/site-settings";

export function createSiteContentRouter(deps: SiteContentRouterDeps = {}): IRouter {
  const router: IRouter = Router();
  const resolvePool = () => (deps.getPool ? deps.getPool() : getNeonPool());

  registerSiteContentPublicRoutes(router, resolvePool);
  registerSiteContentAdminRoutes(router, resolvePool, deps.authDeps);

  return router;
}

export default createSiteContentRouter();
