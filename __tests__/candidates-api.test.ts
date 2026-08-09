import { describe, it, expect, vi, beforeEach } from "vitest";

const insertOneMock = vi.fn();
const findOneMock = vi.fn();
const updateOneMock = vi.fn();
const createIndexMock = vi.fn();
const countDocumentsMock = vi.fn();
const rateLimitInsertOneMock = vi.fn();

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(async () => ({
    collection: (name: string) => {
      if (name === "candidates") {
        return {
          createIndex: createIndexMock,
          findOne: findOneMock,
          insertOne: insertOneMock,
          updateOne: updateOneMock,
        };
      }
      if (name === "rate_limits") {
        return {
          createIndex: createIndexMock,
          countDocuments: countDocumentsMock,
          insertOne: rateLimitInsertOneMock,
        };
      }
      return {};
    },
  })),
}));

function makeRequest(body: any, headers: Record<string, string> = {}) {
  const lower: Record<string, string> = {};
  for (const k in headers) lower[k.toLowerCase()] = headers[k];
  return {
    json: async () => body,
    headers: { get: (k: string) => lower[k.toLowerCase()] ?? null },
  } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  countDocumentsMock.mockResolvedValue(0);
  findOneMock.mockResolvedValue(null);
  insertOneMock.mockResolvedValue({ insertedId: "abc" });
  updateOneMock.mockResolvedValue({ matchedCount: 1 });
});

describe("POST /api/candidates", () => {
  it("rejette une requête sans fullname ni email", async () => {
    const { POST } = await import("@/app/api/candidates/route");
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it("rejette un email invalide", async () => {
    const { POST } = await import("@/app/api/candidates/route");
    const res = await POST(makeRequest({ fullname: "Jean Dupont", email: "pas-un-email" }));
    expect(res.status).toBe(400);
  });

  it("crée un nouveau candidat avec un testId généré côté serveur", async () => {
    const { POST } = await import("@/app/api/candidates/route");
    const res = await POST(makeRequest({ fullname: "Jean Dupont", email: "jean@exemple.com" }));
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.testId).toMatch(/^TT-[A-Z0-9]{4}-JEAN$/);
    expect(insertOneMock).toHaveBeenCalledTimes(1);
  });

  it("réutilise le testId existant pour un email déjà inscrit (pas de doublon)", async () => {
    findOneMock.mockResolvedValueOnce({
      _id: "1",
      fullname: "Jean Dupont",
      testId: "TT-EXIST-JEAN",
    });
    const { POST } = await import("@/app/api/candidates/route");
    const res = await POST(makeRequest({ fullname: "Jean Dupont", email: "jean@exemple.com" }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.testId).toBe("TT-EXIST-JEAN");
    expect(body.reused).toBe(true);
    expect(insertOneMock).not.toHaveBeenCalled();
  });

  it("bloque après trop de tentatives depuis la même IP (rate limit)", async () => {
    countDocumentsMock.mockResolvedValue(5);
    const { POST } = await import("@/app/api/candidates/route");
    const res = await POST(
      makeRequest(
        { fullname: "Jean Dupont", email: "jean3@exemple.com" },
        { "x-forwarded-for": "1.2.3.4" }
      )
    );
    expect(res.status).toBe(429);
    expect(insertOneMock).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/candidates/[testId]", () => {
  it("rejette un status qui n'est pas dans la liste autorisée", async () => {
    const { PATCH } = await import("@/app/api/candidates/[testId]/route");
    const res = await PATCH(makeRequest({ status: "hacked" }), {
      params: { testId: "TT-X" },
    } as any);
    expect(res.status).toBe(400);
  });

  it("retourne 404 si le testId est inconnu", async () => {
    updateOneMock.mockResolvedValueOnce({ matchedCount: 0 });
    const { PATCH } = await import("@/app/api/candidates/[testId]/route");
    const res = await PATCH(makeRequest({ status: "in_progress" }), {
      params: { testId: "TT-INCONNU" },
    } as any);
    expect(res.status).toBe(404);
  });

  it("met à jour le statut pour un testId connu", async () => {
    updateOneMock.mockResolvedValueOnce({ matchedCount: 1 });
    const { PATCH } = await import("@/app/api/candidates/[testId]/route");
    const res = await PATCH(makeRequest({ status: "submitted" }), {
      params: { testId: "TT-CONNU" },
    } as any);
    expect(res.status).toBe(200);
  });
});
