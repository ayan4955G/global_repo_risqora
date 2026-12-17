import express from "express";
import {
  deleteApp,
  isSafeUrl,
  loadConfig,
  resolveInternalServiceUrl,
  saveConfig,
  updatePortalMeta,
  upsertApp,
} from "../config/appRegistry.js";
import { requireAuth, requirePortalAdmin } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth, requirePortalAdmin);

router.get("/config", (req, res) => {
  try {
    const config = loadConfig();
    return res.json({ success: true, config });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to read apps.json configuration",
    });
  }
});

router.put("/portal", (req, res) => {
  try {
    const updated = updatePortalMeta(req.body || {});
    return res.json({ success: true, config: updated });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Failed to update portal settings",
    });
  }
});

router.post("/apps", (req, res) => {
  try {
    const saved = upsertApp(req.body || {});
    return res.status(201).json({ success: true, app: saved });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Invalid application configuration",
    });
  }
});

router.put("/apps/:id", (req, res) => {
  try {
    const saved = upsertApp(req.body || {}, req.params.id);
    return res.json({ success: true, app: saved });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Invalid application configuration",
    });
  }
});

router.delete("/apps/:id", (req, res) => {
  try {
    const removed = deleteApp(req.params.id);
    if (!removed) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to delete application",
    });
  }
});

router.put("/config/raw", (req, res) => {
  try {
    const incoming = req.body?.config;
    if (!incoming || typeof incoming !== "object" || !Array.isArray(incoming.apps)) {
      return res.status(400).json({
        success: false,
        message: "Config must include an apps array",
      });
    }
    saveConfig(incoming);
    return res.json({ success: true, config: loadConfig() });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Invalid configuration payload",
    });
  }
});

router.post("/apps/test-health", async (req, res) => {
  const url = String(req.body?.url || "").trim();
  if (!isSafeUrl(url, false)) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid http:// or https:// URL",
    });
  }
  try {
    const response = await fetch(resolveInternalServiceUrl(url), {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });
    return res.json({
      success: true,
      reachable: response.ok,
      status: response.status,
    });
  } catch (err) {
    return res.json({
      success: true,
      reachable: false,
      error: err.message,
    });
  }
});

export default router;
