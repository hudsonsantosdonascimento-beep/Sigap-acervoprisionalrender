import { getStore } from "./_store.js";
import { authStore, json, options, requireRole } from "./_auth.js";

// Normaliza código de unidade — UPPERCASE, sem acentos, hífens corretos
function normalizeUnit(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/_/g, "-");
}

/**
 * Endpoint: /api/pull-unit-data
 * Carrega TODOS os dados de uma unidade (readers, books, loans, reviews)
 * para sincronização inicial do cliente após login
 */
export default async (req) => {
  const pre = options(req);
  if (pre) return pre;

  if (req.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  try {
    const body = await req.json();

    // ✅ FIX: normalizar unit ANTES de qualquer operação (resolve bug PEP)
    const unitRaw = String(body?.unit || "").trim();
    const unit = normalizeUnit(unitRaw);

    if (!unit) {
      return json({ ok: false, error: "unit_required" }, 400);
    }

    // Verificar autorização
    const auth = await requireRole(req, ["MASTER", "ANALISTA", "DIRETOR", "COMUM"]);
    if (!auth.ok) {
      return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);
    }

    // Diretor/Comum podem apenas acessar sua própria unidade
    const authUnit = normalizeUnit(auth.unit || "");
    if ((auth.role === "DIRETOR" || auth.role === "COMUM") && authUnit !== unit) {
      return json({ ok: false, error: "unit_access_forbidden" }, 403);
    }

    const store = getStore("fenix-sync-store");
    const nowTs = Date.now();

    // Carregar todas as coleções em paralelo
    const aStore = authStore();
    const [
      readersList,
      booksList,
      loansList,
      reviewsList,
      auditList,
      commonUsersList,
      directorsList
    ] = await Promise.all([
      store.list({ prefix: `state/${unit}/readers/` }),
      store.list({ prefix: `state/${unit}/books/` }),
      store.list({ prefix: `state/${unit}/loans/` }),
      store.list({ prefix: `state/${unit}/reviews/` }),
      store.list({ prefix: `state/${unit}/audit/` }),
      aStore.list({ prefix: `common-users/${unit}/` }),
      aStore.list({ prefix: `directors/${unit}/` })
    ]);

    // Carregar conteúdo em paralelo dentro de cada coleção
    const [readers, books, loans, reviews, auditLogs, commonUsers, directors] = await Promise.all([
      Promise.all(readersList.blobs.map(item => store.get(item.key, { type: "json" }))),
      Promise.all(booksList.blobs.map(item => store.get(item.key, { type: "json" }))),
      Promise.all(loansList.blobs.map(item => store.get(item.key, { type: "json" }))),
      Promise.all(reviewsList.blobs.map(item => store.get(item.key, { type: "json" }))),
      Promise.all(auditList.blobs.map(item => store.get(item.key, { type: "json" }))),
      Promise.all(commonUsersList.blobs.map(item => aStore.get(item.key, { type: "json" }))),
      Promise.all(directorsList.blobs.map(item => aStore.get(item.key, { type: "json" })))
    ]);

    const readersClean = readers.filter(Boolean);
    const booksClean = books.filter(Boolean);
    const loansClean = loans.filter(Boolean);
    const reviewsClean = reviews.filter(Boolean);
    const auditClean = auditLogs.filter(Boolean);
    const commonUsersClean = commonUsers.filter(Boolean);
    const directorsClean = directors.filter(Boolean);

    return json({
      ok: true,
      unit,
      readers: readersClean,
      books: booksClean,
      loans: loansClean,
      reviews: reviewsClean,
      auditLogs: auditClean,
      commonUsers: commonUsersClean,
      directors: directorsClean,
      serverTime: nowTs,
      stats: {
        readersCount: readersClean.length,
        booksCount: booksClean.length,
        loansCount: loansClean.length,
        activeLoansCount: loansClean.filter((l) => !l.returned_at).length,
        reviewsCount: reviewsClean.length
      }
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "pull_data_failed",
        details: String(error?.message || error)
      },
      500
    );
  }
};
