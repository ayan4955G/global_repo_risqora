import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { getPool, initDatabase } from "./db/database.js";
import authRoutes from "./routes/auth.js";
import portalRoutes from "./routes/portal.js";
import adminRoutes from "./routes/admin.js";
import superAdminRoutes from "./routes/superAdmin.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 4000);
const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN ||
  "http://localhost:4001,http://localhost:4002";

app.use(
  cors({
    origin: CLIENT_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", async (req, res) => {
  try {
    await getPool().query("SELECT 1");
    return res.json({
      ok: true,
      service: "risqora-unified-portal",
      auth: "portal-postgres",
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      service: "risqora-unified-portal",
      auth: "portal-postgres",
      error: "Database unavailable",
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api", portalRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/super-admin", superAdminRoutes);

// Serve built Super Admin React UI at /super-admin when available (production mode)
const superAdminDist = path.resolve(__dirname, "../../super-admin/dist");
if (fs.existsSync(superAdminDist)) {
  app.get("/super-admin", (req, res) => {
    res.redirect(301, "/super-admin/");
  });
  app.use("/super-admin", express.static(superAdminDist));
  app.get("/super-admin/*", (req, res) => {
    res.sendFile(path.join(superAdminDist, "index.html"));
  });
}

// Serve built Portal client when available (production mode)
const clientDist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/super-admin")) {
      return next();
    }
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

async function start() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`Risqora Unified Portal Server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to initialize Portal database or start server:", err);
  process.exit(1);
});
