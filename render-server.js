import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import authLogin from "./netlify/functions/auth-login.js";
import authLogout from "./netlify/functions/auth-logout.js";
import authStatus from "./netlify/functions/auth-status.js";
import authChangePassword from "./netlify/functions/auth-change-password.js";
import authSetupMaster from "./netlify/functions/auth-setup-master.js";
import sync from "./netlify/functions/sync.js";
import masterEvents from "./netlify/functions/master-events.js";
import masterReport from "./netlify/functions/master-report.js";
import masterSummary from "./netlify/functions/master-summary.js";
import masterUnitDetail from "./netlify/functions/master-unit-detail.js";
import pullUnitData from "./netlify/functions/pull-unit-data.js";
import reportsExport from "./netlify/functions/reports-export.js";
import backupSnapshot from "./netlify/functions/backup-snapshot.js";
import adminCreateDirector from "./netlify/functions/admin-create-director.js";
import directorCreateCommonUser from "./netlify/functions/director-create-common-user.js";
import directorResetPassword from "./netlify/functions/director-reset-password.js";
import usersDelete from "./netlify/functions/users-delete.js";
import usersUpdate from "./netlify/functions/users-update.js";
import health from "./netlify/functions/health.js";

const app = express();
app.set("trust proxy", 1);

app.use(express.json({ limit: "10mb" }));
app.use(express.text({ type: ["text/*", "application/xml", "application/csv"], limit: "10mb" }));

const routes = {
  "/auth/login": authLogin,
  "/auth/logout": authLogout,
  "/auth/status": authStatus,
  "/auth/change-password": authChangePassword,
  "/auth/setup-master": authSetupMaster,
  "/sync": sync,
  "/master-events": masterEvents,
  "/master-report": masterReport,
  "/master-summary": masterSummary,
  "/master-unit-detail": masterUnitDetail,
  "/pull-unit-data": pullUnitData,
  "/reports/export": reportsExport,
  "/backup/snapshot": backupSnapshot,
  "/admin/create-director": adminCreateDirector,
  "/director/create-common-user": directorCreateCommonUser,
  "/director/reset-password": directorResetPassword,
  "/users/delete": usersDelete,
  "/users/update": usersUpdate,
  "/health": health
};

function buildRequest(req) {
  const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "undefined") continue;
    headers.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }

  let body;
  if (!["GET", "HEAD"].includes(req.method)) {
    if (typeof req.body === "string") body = req.body;
    else if (req.body !== undefined) body = JSON.stringify(req.body);
  }

  return new Request(url, { method: req.method, headers, body });
}

async function runHandler(handler, req, res) {
  try {
    const request = buildRequest(req);
    const response = await handler(request);
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    const buffer = Buffer.from(await response.arrayBuffer());
    return res.send(buffer);
  } catch (error) {
    console.error("[RENDER-API] Handler error:", error);
    return res.status(500).json({ ok: false, error: "internal_server_error" });
  }
}

app.all("/api/*", async (req, res) => {
  const endpoint = req.path.replace(/^\/api/, "");
  const handler = routes[endpoint];
  if (!handler) {
    return res.status(404).json({ ok: false, error: "endpoint_not_found" });
  }
  return runHandler(handler, req, res);
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = __dirname;

const blockedPrefixes = ["/functions-firebase", "/netlify", "/node_modules", "/.firebase", "/.vercel"];
const blockedFiles = new Set([
  "/firebase.json",
  "/firestore.rules",
  "/firestore.indexes.json",
  "/package.json",
  "/package-lock.json"
]);

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  const lower = req.path.toLowerCase();
  if (blockedFiles.has(lower) || blockedPrefixes.some((p) => lower.startsWith(p)) || lower.endsWith(".md")) {
    return res.status(404).send("Not found");
  }
  return next();
});

app.use(express.static(rootDir, { dotfiles: "ignore", index: "index.html", fallthrough: true }));

app.get("*", (req, res) => {
  res.sendFile(path.join(rootDir, "index.html"));
});

const port = Number(process.env.PORT || 10000);
app.listen(port, () => {
  console.log(`[RENDER] Web server listening on port ${port}`);
});
