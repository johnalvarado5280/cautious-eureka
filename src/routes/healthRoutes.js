import { Router } from "express";

export function buildHealthRoutes({ clinicProfile }) {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "retell-sked-verticle-integration",
      clinic: clinicProfile.publicName,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
