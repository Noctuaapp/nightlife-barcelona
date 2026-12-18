import { beforeEach, describe, expect, it, vi } from "vitest"

// Pruebas de /api/cron/refresh-google-data con Supabase y Google falsos: lo que se comprueba es QUÉ pide a la base de datos y a
// Google (filtros de ciudad, tamaño de tanda, búsqueda «en Madrid», descarte de lo que cae fuera) y qué escribe.

const state = vi.hoisted(() => ({
  limit: 4000,
  rich: true,
  reviews: false,
  // Respuesta de la consulta «¿qué clubs de la tanda aún no tienen las reseñas bajadas?» (columna clubs.google_reviews_at).
  reviewFlags: [] as any[],
  reviewFlagsError: null as any,
  // Clubs que devuelve la consulta «los que aún no tienen reseñas» (null = los mismos de la tanda normal) y cuántos quedan por bajar.
  pendingBatch: null as any[] | null,
  reviewsLeft: 0,
  revalidated: [] as any[][],
  builders: [] as any[],
  googleCalls: [] as { url: string; init?: any }[],
  googleReply: (_url: string, _init?: any): { status: number; body: any } => ({ status: 200, body: {} }),
  // Qué devuelve la «base de datos» para cada consulta: por tabla y tipo (lista de clubs, recuento…).
  clubsToRefresh: [] as any[],
  clubsWithoutPlace: [] as any[],
}))

vi.mock("next/cache", () => ({ revalidatePath: (...a: any[]) => state.revalidated.push(a) }))
vi.mock("@/lib/adminAuth", () => ({ isAuthorizedCronRequest: async () => true }))
// lib/googleWebsite va sin simular (29/11/2026): los tests de «web y redes» necesitan la clasificación de verdad.
vi.mock("@/lib/googlePlacesBudget", () => ({
  dailyLimit: () => state.limit,
  fetchRichData: () => state.rich,
  fetchReviews: () => state.reviews,
  startJobBudget: async () => ({ over: false, used: 0, counter: { count: 0 } }),
  recordGoogleCalls: async () => {},
  googleFetch: async (counter: { count: number }, url: string, init?: any) => {
    counter.count++
    state.googleCalls.push({ url, init })
    const r = state.googleReply(url, init)
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body, arrayBuffer: async () => new ArrayBuffer(8) }
  },
}))

// Constructor de consultas falso: apunta cada llamada encadenada y, al esperarlo, responde según la tabla y los filtros.
function makeBuilder(table: string) {
  const b: any = { table, ops: [] as [string, ...any[]][] }
  for (const m of ["select", "is", "or", "not", "ilike", "order", "limit", "eq", "in", "update", "delete", "insert"]) {
    b[m] = (...args: any[]) => {
      b.ops.push([m, ...args])
      return b
    }
  }
  b.then = (resolve: any) => {
    const selectsCount = b.ops.some((o: any[]) => o[0] === "select" && o[2]?.head)
    const wantsNoPlace = b.ops.some((o: any[]) => o[0] === "is" && o[1] === "google_place_id")
    const isWrite = b.ops.some((o: any[]) => ["update", "delete", "insert"].includes(o[0]))
    let out: any
    const asksReviewsPending = b.ops.some((o: any[]) => o[0] === "is" && o[1] === "google_reviews_at")
    if (table === "clubs" && b.ops.some((o: any[]) => o[0] === "in")) out = { data: state.reviewFlags, error: state.reviewFlagsError }
    else if (table === "clubs" && asksReviewsPending && selectsCount) out = { count: state.reviewsLeft, error: state.reviewFlagsError }
    else if (table === "clubs" && asksReviewsPending) out = { data: state.pendingBatch ?? state.clubsToRefresh, error: state.reviewFlagsError }
    else if (isWrite || table !== "clubs") out = { data: null, error: null }
    else if (selectsCount) out = { count: wantsNoPlace ? state.clubsWithoutPlace.length : state.clubsToRefresh.length, error: null }
    else out = { data: wantsNoPlace ? state.clubsWithoutPlace : state.clubsToRefresh, error: null }
    return Promise.resolve(out).then(resolve)
  }
  state.builders.push(b)
  return b
}

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => makeBuilder(table),
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        getPublicUrl: (name: string) => ({ data: { publicUrl: `https://storage.test/${name}` } }),
      }),
    },
  }),
}))

import { GET } from "../../app/api/cron/refresh-google-data/route"
import { EXCLUDE_PRELAUNCH_OR } from "../cities"

const call = (qs = "") => GET(new Request(`https://noctua.test/api/cron/refresh-google-data${qs}`))
const opsOf = (pred: (b: any) => boolean) => state.builders.filter(pred).map((b) => b.ops)
const hasOp = (ops: any[][], name: string, ...args: any[]) =>
  ops.some((o) => o[0] === name && args.every((a, i) => JSON.stringify(o[i + 1]) === JSON.stringify(a)))
const clubReads = () => state.builders.filter((b) => b.table === "clubs" && !b.ops.some((o: any[]) => ["update", "delete", "insert"].includes(o[0])))
const clubWrites = () => state.builders.filter((b) => b.table === "clubs" && b.ops.some((o: any[]) => o[0] === "update"))

const MADRID = { latitude: 40.4168, longitude: -3.7038 }
const BARNA = { latitude: 41.3874, longitude: 2.1686 }

beforeEach(() => {
  state.limit = 4000
  state.rich = true
  state.reviews = false
  state.reviewFlags = []
  state.reviewFlagsError = null
  state.pendingBatch = null
  state.reviewsLeft = 0
  state.revalidated = []
  state.builders = []
  state.googleCalls = []
  state.clubsToRefresh = []
  state.clubsWithoutPlace = []
  state.googleReply = () => ({ status: 200, body: {} })
})

// La tanda principal (clubs con ficha de Google). Desde el 18/12/2026 la búsqueda de fichas (paso 0) también ordena, así que se
// distingue por no pedir «sin google_place_id».
const isMainBatch = (b: { ops: unknown[][] }) => b.ops.some((o) => o[0] === "order") && !hasOp(b.ops, "is", "google_place_id", null)

describe("refresh-google-data · tamaño de tanda", () => {
  it("con el tope diario subido y fotos activas, procesa 6 clubs por tanda; con el tope normal, 2", async () => {
    await call()
    const mainHigh = clubReads().find((b) => isMainBatch(b))!
    expect(hasOp(mainHigh.ops, "limit", 6)).toBe(true)

    state.builders = []
    state.limit = 100
    await call()
    const mainLow = clubReads().find((b) => isMainBatch(b))!
    expect(hasOp(mainLow.ops, "limit", 2)).toBe(true)
  })

  it("sin fotos activas: 8 con el tope alto y 4 con el normal", async () => {
    state.rich = false
    await call()
    expect(hasOp(clubReads().find((b) => isMainBatch(b))!.ops, "limit", 8)).toBe(true)
    state.builders = []
    state.limit = 20
    await call()
    expect(hasOp(clubReads().find((b) => isMainBatch(b))!.ops, "limit", 4)).toBe(true)
  })
})

describe("refresh-google-data · alcance por ciudad", () => {
  it("sin ?city= deja fuera las ciudades en prelaunch y no filtra por ciudad (como siempre)", async () => {
    await call()
    for (const b of clubReads()) {
      expect(hasOp(b.ops, "or", EXCLUDE_PRELAUNCH_OR)).toBe(true)
      expect(b.ops.some((o: any[]) => o[0] === "ilike")).toBe(false)
    }
    // El paso 0 no filtra por «sin intentar» a secas (eso es de una ciudad concreta): en Barcelona deja reintentar pasados unos días.
    const step0 = clubReads().find((b) => hasOp(b.ops, "is", "google_place_id", null) && !b.ops.some((o: any[]) => o[1]?.head))!
    expect(step0.ops.some((o: any[]) => o[0] === "is" && o[1] === "google_last_refreshed_at")).toBe(false)
  })

  it("?city=barcelona o una ciudad desconocida se comporta como sin parámetro", async () => {
    await call("?city=barcelona")
    await call("?city=toString")
    for (const b of clubReads()) expect(b.ops.some((o: any[]) => o[0] === "ilike")).toBe(false)
  })

  it("?city=madrid mira SOLO los clubs de Madrid, sin el filtro de prelaunch", async () => {
    await call("?city=madrid")
    expect(clubReads().length).toBeGreaterThan(0)
    for (const b of clubReads()) {
      expect(hasOp(b.ops, "ilike", "city", "Madrid")).toBe(true)
      expect(hasOp(b.ops, "or", EXCLUDE_PRELAUNCH_OR)).toBe(false)
    }
  })

  it("?city=madrid en el paso 0 solo toma los que aún no se han intentado", async () => {
    await call("?city=madrid")
    const step0 = clubReads().find((b) => hasOp(b.ops, "is", "google_place_id", null) && !b.ops.some((o: any[]) => o[1]?.head))!
    expect(hasOp(step0.ops, "is", "google_last_refreshed_at", null)).toBe(true)
  })
})

describe("refresh-google-data · búsqueda de ficha en Madrid", () => {
  const club = { id: "c1", name: "Teatro Barceló", address: "Calle de Barceló 11", neighborhood: "Malasaña" }

  it("busca «en Madrid» con sesgo hacia Madrid y pide la ubicación", async () => {
    state.clubsWithoutPlace = [club]
    await call("?city=madrid")
    const search = state.googleCalls.find((c) => c.url.endsWith(":searchText"))!
    const body = JSON.parse(search.init.body)
    expect(body.textQuery).toBe("Teatro Barceló Calle de Barceló 11 Madrid")
    expect(body.locationBias.circle.center.latitude).toBeCloseTo(40.4168, 3)
    expect(search.init.headers["X-Goog-FieldMask"]).toContain("places.location")
  })

  it("en Barcelona sigue buscando «… Barcelona» y NO pide la ubicación", async () => {
    state.clubsWithoutPlace = [club]
    await call()
    const search = state.googleCalls.find((c) => c.url.endsWith(":searchText"))!
    const body = JSON.parse(search.init.body)
    expect(body.textQuery.endsWith("Barcelona")).toBe(true)
    expect(body.locationBias.circle.center.latitude).toBeCloseTo(41.3874, 3)
    expect(search.init.headers["X-Goog-FieldMask"]).not.toContain("places.location")
  })

  it("asigna la ficha si cae dentro de Madrid y el nombre cuadra", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = (url) =>
      url.endsWith(":searchText")
        ? { status: 200, body: { places: [{ id: "PLACE_MAD", displayName: { text: "Teatro Barceló" }, types: ["night_club"], location: MADRID }] } }
        : { status: 200, body: {} }
    const res = await call("?city=madrid")
    const json = await res.json()
    expect(json.newlyAssigned[0]).toMatchObject({ status: "assigned", placeId: "PLACE_MAD" })
    expect(clubWrites().some((b) => hasOp(b.ops, "update", { google_place_id: "PLACE_MAD" }))).toBe(true)
  })

  it("descarta una ficha que cae fuera de Madrid (p. ej. un local de Barcelona con el mismo nombre) y marca el club como intentado", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = (url) =>
      url.endsWith(":searchText")
        ? { status: 200, body: { places: [{ id: "PLACE_BCN", displayName: { text: "Teatro Barceló" }, types: ["night_club"], location: BARNA }] } }
        : { status: 200, body: {} }
    const res = await call("?city=madrid")
    const json = await res.json()
    expect(json.newlyAssigned[0]).toMatchObject({ status: "rejected_outside_city" })
    const writes = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1])
    expect(writes.some((w: any) => "google_place_id" in w)).toBe(false) // no se le asigna nada
    expect(writes.some((w: any) => typeof w.google_last_refreshed_at === "string")).toBe(true) // y no se vuelve a buscar
  })

  it("si Google no devuelve ubicación, también descarta (no se fía)", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = (url) =>
      url.endsWith(":searchText")
        ? { status: 200, body: { places: [{ id: "P", displayName: { text: "Teatro Barceló" }, types: ["night_club"] }] } }
        : { status: 200, body: {} }
    const json = await (await call("?city=madrid")).json()
    expect(json.newlyAssigned[0].status).toBe("rejected_outside_city")
  })

  it("los que Google no encuentra se marcan para no repetir la búsqueda", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = () => ({ status: 200, body: {} })
    const json = await (await call("?city=madrid")).json()
    expect(json.newlyAssigned[0].status).toBe("not_found")
    expect(clubWrites().some((b) => typeof b.ops.find((o: any[]) => o[0] === "update")[1].google_last_refreshed_at === "string")).toBe(true)
  })

  it("«quedan» cuenta también los que aún no tienen ficha ni se han intentado (para que el botón siga hasta el final)", async () => {
    state.clubsWithoutPlace = [club, { ...club, id: "c2" }]
    state.googleReply = () => ({ status: 200, body: {} }) // no encuentra: se marcan
    const json = await (await call("?city=madrid")).json()
    expect(json.remaining).toBe(2) // el recuento de «sin ficha y sin intentar» lo da la base de datos (falsa) tras el paso 0
    expect(json.city).toBe("Madrid")
  })
})

describe("refresh-google-data · búsqueda de ficha en Barcelona sin repetir las que fallan", () => {
  const club = { id: "c1", name: "Club Fantasma", address: "Calle Falsa 1", neighborhood: "Gràcia" }
  const withPlace = { id: "c9", name: "Teatro Barceló", image: null, gallery: "x", google_place_id: "PLACE", website: null, instagram: null, tiktok: null }
  const step0Ops = () => clubReads().find((b) => hasOp(b.ops, "is", "google_place_id", null) && !b.ops.some((o: any[]) => o[1]?.head))!.ops
  const stampsOnly = () =>
    clubWrites()
      .map((b) => b.ops.find((o: any[]) => o[0] === "update")[1])
      .filter((x: any) => Object.keys(x).length === 1 && typeof x.google_last_refreshed_at === "string")
  const daysAgo = (iso: string) => (Date.now() - new Date(iso).getTime()) / 86400000

  it("solo busca los clubs sin intentar o intentados hace más de 7 días", async () => {
    await call()
    const orOp = step0Ops().find((o: any[]) => o[0] === "or" && String(o[1]).startsWith("google_last_refreshed_at.is.null,google_last_refreshed_at.lt."))!
    expect(orOp).toBeTruthy()
    const days = daysAgo(String(orOp[1]).split(".lt.")[1])
    expect(days).toBeGreaterThan(6.9)
    expect(days).toBeLessThan(7.1)
  })

  it("en una ciudad concreta sigue mirando solo los que no se han intentado (sin plazo de reintento)", async () => {
    await call("?city=madrid")
    expect(step0Ops().some((o: any[]) => o[0] === "is" && o[1] === "google_last_refreshed_at")).toBe(true)
    expect(step0Ops().some((o: any[]) => o[0] === "or" && String(o[1]).includes("google_last_refreshed_at"))).toBe(false)
  })

  it("el que Google no encuentra se marca con la fecha de hoy, para no volver a buscarlo en cada vuelta", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = () => ({ status: 200, body: {} })
    const json = await (await call()).json()
    expect(json.newlyAssigned[0].status).toBe("not_found")
    const stamps = stampsOnly()
    expect(stamps).toHaveLength(1)
    expect(daysAgo(stamps[0].google_last_refreshed_at)).toBeLessThan(0.01)
  })

  it("un 429 en la búsqueda no corta el proceso (las fichas tienen otra cuota) y ese club se reintenta en ~1 día", async () => {
    state.clubsWithoutPlace = [club]
    state.clubsToRefresh = [withPlace]
    state.googleReply = (url) =>
      url.endsWith(":searchText") ? { status: 429, body: {} } : { status: 200, body: { displayName: { text: "Teatro Barceló" }, types: ["night_club"], rating: 4.4, userRatingCount: 50 } }
    const res = await call()
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.newlyAssigned[0].status).toBe("error")
    expect(json.results[0].status).toBe("ok")
    const stamps = stampsOnly()
    expect(stamps).toHaveLength(1)
    expect(daysAgo(stamps[0].google_last_refreshed_at)).toBeGreaterThan(5.9)
    expect(daysAgo(stamps[0].google_last_refreshed_at)).toBeLessThan(6.1)
  })

  it("en una ciudad concreta un 429 en la búsqueda sigue cortando con error 429 (como siempre)", async () => {
    state.clubsWithoutPlace = [club]
    state.googleReply = () => ({ status: 429, body: {} })
    const res = await call("?city=madrid")
    expect(res.status).toBe(429)
    expect(stampsOnly()).toHaveLength(0)
  })
})

describe("refresh-google-data · detalles de la ficha", () => {
  const withPlace = { id: "c9", name: "Teatro Barceló", image: null, gallery: null, google_place_id: "PLACE", website: null, instagram: null, tiktok: null }

  it("una respuesta 429 de Google no escribe nada en el club y se devuelve como error 429", async () => {
    state.clubsToRefresh = [withPlace]
    state.googleReply = () => ({ status: 429, body: { error: { code: 429 } } })
    const res = await call()
    expect(res.status).toBe(429)
    expect((await res.json()).error).toMatch(/tope diario/i)
    expect(clubWrites().length).toBe(0)
  })

  it("una ficha caducada (404) pasa al final de la cola sin tocar la valoración", async () => {
    state.clubsToRefresh = [withPlace]
    state.googleReply = () => ({ status: 404, body: { error: { code: 404 } } })
    const res = await call()
    expect(res.status).toBe(200)
    const writes = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1])
    expect(writes).toHaveLength(1)
    expect(Object.keys(writes[0])).toEqual(["google_last_refreshed_at"])
  })

  it("en Madrid pide la ubicación de la ficha y, si cae fuera, la desasigna dejando la fecha puesta (sin bucle)", async () => {
    state.clubsToRefresh = [withPlace]
    state.googleReply = () => ({ status: 200, body: { displayName: { text: "Teatro Barceló" }, types: ["night_club"], location: BARNA, rating: 4.5 } })
    await call("?city=madrid")
    const details = state.googleCalls.find((c) => c.url.includes("/places/PLACE"))!
    expect(details.init.headers["X-Goog-FieldMask"]).toContain("location")
    const w = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1])[0]
    expect(w.google_place_id).toBeNull()
    expect(typeof w.google_last_refreshed_at).toBe("string")
    expect(w.google_rating).toBeUndefined()
  })

  it("en Barcelona NO pide la ubicación y mantiene el comportamiento de siempre (rating + fecha)", async () => {
    state.clubsToRefresh = [withPlace]
    state.googleReply = () => ({ status: 200, body: { displayName: { text: "Teatro Barceló" }, types: ["night_club"], rating: 4.5, userRatingCount: 120 } })
    await call()
    const details = state.googleCalls.find((c) => c.url.includes("/places/PLACE"))!
    expect(details.init.headers["X-Goog-FieldMask"]).not.toContain("location")
    const w = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).find((x: any) => "google_rating" in x)
    expect(w).toMatchObject({ google_rating: 4.5, google_review_count: 120 })
  })
})

describe("refresh-google-data · reseñas de Google (GOOGLE_PLACES_FETCH_REVIEWS)", () => {
  const club = { id: "c9", name: "Teatro Barceló", image: null, gallery: "x", google_place_id: "PLACE", website: null, instagram: null, tiktok: null }
  const place = {
    displayName: { text: "Teatro Barceló" },
    types: ["night_club"],
    rating: 4.5,
    userRatingCount: 120,
    reviews: [
      { authorAttribution: { displayName: "Marta" }, rating: 5, relativePublishTimeDescription: "hace un mes", text: { text: "Muy buen sitio" }, originalText: { text: "Muy buen sitio", languageCode: "es" } },
      { authorAttribution: { displayName: "Jordi" }, rating: 4, relativePublishTimeDescription: "hace 2 meses", text: { text: "Gran ambiente" }, originalText: { text: "Bon ambient", languageCode: "ca" } },
      { authorAttribution: { displayName: "Tom" }, rating: 5, relativePublishTimeDescription: "a month ago", text: { text: "Gran lugar, muy recomendable" }, originalText: { text: "Great place, would recommend", languageCode: "en" } },
    ],
  }
  const details = () => state.googleCalls.find((c) => c.url.includes("/places/PLACE"))!
  const reviewWrites = (op: string) => state.builders.filter((b) => b.table === "club_reviews" && b.ops.some((o: any[]) => o[0] === op))

  it("con la variable apagada no pide reseñas ni mira la columna (comportamiento de siempre)", async () => {
    state.clubsToRefresh = [club]
    // Google solo devuelve `reviews` si se piden en el fieldmask.
    state.googleReply = () => ({ status: 200, body: { ...place, reviews: undefined } })
    await call()
    expect(details().init.headers["X-Goog-FieldMask"]).not.toContain("reviews")
    expect(state.builders.some((b) => b.ops.some((o: any[]) => o[0] === "in"))).toBe(false)
    expect(reviewWrites("insert")).toHaveLength(0)
  })

  it("con la variable encendida pide «reviews» solo a los que aún no las tienen y las guarda (castellano/catalán tal cual, el resto traducido)", async () => {
    state.reviews = true
    state.clubsToRefresh = [club]
    state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
    state.googleReply = () => ({ status: 200, body: place })
    await call()
    expect(details().url).toContain("languageCode=es")
    expect(details().init.headers["X-Goog-FieldMask"]).toContain("reviews")
    const inserted = reviewWrites("insert")[0].ops.find((o: any[]) => o[0] === "insert")[1]
    expect(inserted.map((r: any) => r.text)).toEqual(["Muy buen sitio", "Bon ambient", "Gran lugar, muy recomendable"])
    // Y se anota que ya están bajadas.
    const marks = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).filter((x: any) => "google_reviews_at" in x)
    expect(marks).toHaveLength(1)
    expect(typeof marks[0].google_reviews_at).toBe("string")
  })

  it("si el club ya las tiene bajadas, o Google dice que no tiene ninguna, no las vuelve a pedir", async () => {
    state.reviews = true
    state.clubsToRefresh = [club]
    state.reviewFlags = [{ id: "c9", google_reviews_at: "2026-11-17T10:00:00Z", google_review_count: 120 }]
    state.googleReply = () => ({ status: 200, body: { ...place, reviews: undefined } })
    await call()
    expect(details().init.headers["X-Goog-FieldMask"]).not.toContain("reviews")

    state.builders = []
    state.googleCalls = []
    state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 0 }]
    await call()
    expect(details().init.headers["X-Goog-FieldMask"]).not.toContain("reviews")
  })

  it("si la columna google_reviews_at aún no existe (falta el SQL 129), no pide reseñas y no escribe nada nuevo", async () => {
    state.reviews = true
    state.clubsToRefresh = [club]
    state.reviewFlagsError = { message: "column clubs.google_reviews_at does not exist" }
    state.googleReply = () => ({ status: 200, body: place })
    await call()
    expect(details().init.headers["X-Goog-FieldMask"]).not.toContain("reviews")
    expect(clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).some((x: any) => "google_reviews_at" in x)).toBe(false)
  })

  describe("tanda y «quedan» con las reseñas pendientes", () => {
    const mainBatch = () => clubReads().filter((b) => isMainBatch(b))

    it("la tanda empieza por los clubs sin reseñas bajadas (y que Google dice que tienen alguna)", async () => {
      state.reviews = true
      state.rich = false
      state.clubsToRefresh = [club]
      state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
      state.googleReply = () => ({ status: 200, body: place })
      await call()
      const pending = mainBatch().find((b) => hasOp(b.ops, "is", "google_reviews_at", null))!
      expect(pending).toBeTruthy()
      expect(hasOp(pending.ops, "or", "google_review_count.is.null,google_review_count.gt.0")).toBe(true)
      expect(hasOp(pending.ops, "limit", 8)).toBe(true)
      expect(details()).toBeTruthy()
    })

    it("sin variable no hay consulta de pendientes: solo la tanda de siempre", async () => {
      state.clubsToRefresh = [club]
      state.googleReply = () => ({ status: 200, body: { ...place, reviews: undefined } })
      await call()
      expect(mainBatch().some((b) => hasOp(b.ops, "is", "google_reviews_at", null))).toBe(false)
    })

    it("si ya no queda ninguno pendiente, sigue con la tanda de siempre (los más antiguos)", async () => {
      state.reviews = true
      state.pendingBatch = []
      state.clubsToRefresh = [club]
      state.googleReply = () => ({ status: 200, body: { ...place, reviews: undefined } })
      await call()
      expect(mainBatch().length).toBe(2)
      expect(details()).toBeTruthy()
    })

    it("si falla la consulta de pendientes (falta el SQL 129), sigue con la tanda de siempre", async () => {
      state.reviews = true
      state.pendingBatch = [{ ...club, id: "otro", google_place_id: "OTRO" }]
      state.reviewFlagsError = { message: "column does not exist" }
      state.clubsToRefresh = [club]
      state.googleReply = () => ({ status: 200, body: { ...place, reviews: undefined } })
      await call()
      expect(state.googleCalls.some((c) => c.url.includes("/places/PLACE"))).toBe(true)
      expect(state.googleCalls.some((c) => c.url.includes("/places/OTRO"))).toBe(false)
    })

    it("«quedan» cuenta los clubs a los que aún les faltan reseñas, para que el botón siga hasta bajarlas todas", async () => {
      state.reviews = true
      state.clubsToRefresh = [club]
      state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
      state.reviewsLeft = 7
      state.googleReply = () => ({ status: 200, body: place })
      const res = await call()
      expect((await res.json()).remaining).toBe(7)
    })

    it("si en la vuelta no se pudo con ninguno (todo errores) no se sigue dando vueltas", async () => {
      state.reviews = true
      state.clubsToRefresh = [club]
      state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
      state.reviewsLeft = 7
      state.googleReply = () => ({ status: 404, body: {} })
      const res = await call()
      expect((await res.json()).remaining).toBe(0)
    })

    it("una ficha que ya no existe (404) también da las reseñas por intentadas para que no cuente para siempre", async () => {
      state.reviews = true
      state.clubsToRefresh = [club]
      state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
      state.googleReply = () => ({ status: 404, body: {} })
      await call()
      const upd = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1])
      expect(upd.some((x: any) => "google_reviews_at" in x && "google_last_refreshed_at" in x)).toBe(true)
    })

    it("refresca solo las fichas del club que ha cambiado, no todas (08/12/2026); si no cambia nada, ninguna", async () => {
      state.reviews = true
      state.clubsToRefresh = [club]
      state.reviewFlags = [{ id: "c9", google_reviews_at: null, google_review_count: 120 }]
      state.googleReply = () => ({ status: 200, body: place })
      await call()
      expect(state.revalidated).toEqual(["/clubs/teatro-barcelo", "/en/clubs/teatro-barcelo", "/de/clubs/teatro-barcelo", "/fr/clubs/teatro-barcelo", "/it/clubs/teatro-barcelo"].map((p) => [p]))
      expect(JSON.stringify(state.revalidated)).not.toContain("[slug]")

      state.revalidated = []
      state.googleReply = () => ({ status: 404, body: {} })
      await call()
      expect(state.revalidated).toEqual([])
    })
  })
})

describe("refresh-google-data · clubs con fotos puestas a mano (manual_photos)", () => {
  // 26/11/2026: antes quedaban fuera del todo y nunca recibían ficha, valoración ni reseñas (El Sabor Cubano).
  const manualClub = { id: "c7", name: "El Sabor Cubano", image: "https://storage.test/mia.jpg", gallery: null, google_place_id: "PLACE", website: null, instagram: null, tiktok: null, manual_photos: true }

  it("ya no se filtran por manual_photos al buscar la ficha ni al elegir la tanda", async () => {
    state.clubsToRefresh = [manualClub]
    await call()
    for (const ops of opsOf((b) => b.table === "clubs")) expect(JSON.stringify(ops)).not.toContain("manual_photos.is.null")
  })

  it("reciben valoración y reseñas, pero no se piden ni se tocan sus fotos", async () => {
    state.reviews = true
    state.clubsToRefresh = [manualClub]
    state.reviewFlags = [{ id: "c7", google_reviews_at: null, google_review_count: 40 }]
    state.googleReply = () => ({
      status: 200,
      body: { displayName: { text: "El Sabor Cubano" }, types: ["bar"], rating: 4.6, userRatingCount: 40, photos: [{ name: "p1" }],
        reviews: [{ authorAttribution: { displayName: "Ana" }, rating: 5, text: { text: "Genial" }, originalText: { text: "Genial", languageCode: "es" } }] },
    })
    await call()
    const details = state.googleCalls.find((c) => c.url.includes("/places/PLACE"))!
    expect(details.init.headers["X-Goog-FieldMask"]).not.toContain("photos")
    expect(details.init.headers["X-Goog-FieldMask"]).toContain("reviews")
    expect(state.googleCalls.some((c) => c.url.includes("/media"))).toBe(false)
    const w = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).find((x: any) => "google_rating" in x)
    expect(w).toMatchObject({ google_rating: 4.6, google_review_count: 40 })
    expect(w).not.toHaveProperty("gallery")
    expect(w).not.toHaveProperty("image")
    expect(state.builders.some((b) => b.table === "club_reviews" && b.ops.some((o: any[]) => o[0] === "insert"))).toBe(true)
  })

  it("si la ficha de Google no cuadra, se quita la ficha pero se quedan sus fotos", async () => {
    state.clubsToRefresh = [{ ...manualClub, image: "https://x.supabase.co/club-photos/c7/0.jpg", gallery: ["a"] }]
    state.googleReply = () => ({ status: 200, body: { displayName: { text: "Otro sitio distinto" }, types: ["bar"] } })
    await call()
    const reset = clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).find((x: any) => "google_place_id" in x)
    expect(reset).toMatchObject({ google_place_id: null })
    expect(reset).not.toHaveProperty("gallery")
    expect(reset).not.toHaveProperty("image")
  })
})

describe("refresh-google-data · web y redes (lo puesto o borrado a mano manda)", () => {
  // 29/11/2026: antes rellenaba cada campo vacío, así que una web o red borrada a mano volvía a aparecer.
  const base = { id: "c5", name: "Sala Dresden", image: null, gallery: ["x"], google_place_id: "PLACE", website: null, instagram: null, tiktok: null }
  const reply = (websiteUri: string) => () => ({ status: 200, body: { displayName: { text: "Sala Dresden" }, types: ["night_club"], rating: 4.2, userRatingCount: 300, websiteUri } })
  const ratingWrite = () => clubWrites().map((b) => b.ops.find((o: any[]) => o[0] === "update")[1]).find((x: any) => "google_rating" in x)

  it("un local sin web ni redes recibe la de Google", async () => {
    state.clubsToRefresh = [base]
    state.googleReply = reply("https://www.saladresden.com/")
    await call()
    expect(ratingWrite()).toHaveProperty("website")
  })

  it("si ya tiene Instagram, no se le pone la web de Google aunque la web esté vacía (pudo borrarse a mano)", async () => {
    state.clubsToRefresh = [{ ...base, instagram: "https://instagram.com/saladresden" }]
    state.googleReply = reply("https://www.saladresden.com/")
    await call()
    const w = ratingWrite()
    expect(w).toMatchObject({ google_rating: 4.2 })
    expect(w).not.toHaveProperty("website")
    expect(w).not.toHaveProperty("instagram")
  })

  it("si ya tiene web, no se le pone el Instagram que Google tiene como web", async () => {
    state.clubsToRefresh = [{ ...base, website: "https://otra.com" }]
    state.googleReply = reply("https://www.instagram.com/saladresden/")
    await call()
    const w = ratingWrite()
    expect(w).not.toHaveProperty("instagram")
    expect(w).not.toHaveProperty("website")
  })
})

// 18/12/2026: la tanda del SQL 176 (16 locales nuevos, ocultos) se quedó sin ficha de Google ni fotos: el paso 0 cogía los 5 primeros de la
// tabla (locales viejos ocultos o en la papelera) y en Barcelona el botón paraba sin buscar los nuevos.
describe("refresh-google-data · locales nuevos primero y papelera fuera", () => {
  const nuevo = { id: "n1", name: "Arde Lounge", address: "Carrer del Rector Ubach, 48, 08021 Barcelona", neighborhood: "Sant Gervasi" }
  const isCount = (b: { ops: unknown[][] }) => b.ops.some((o) => o[0] === "select" && (o[2] as { head?: boolean } | undefined)?.head === true)
  const step0 = () => clubReads().find((b) => hasOp(b.ops, "is", "google_place_id", null) && !isCount(b))!

  it("el paso 0 no busca los de la papelera y va primero por los nunca intentados y, entre ellos, los más nuevos", async () => {
    state.clubsWithoutPlace = [nuevo]
    await call()
    const ops = step0().ops
    expect(hasOp(ops, "is", "deleted_at", null)).toBe(true)
    const orders = ops.filter((o: any[]) => o[0] === "order").map((o: any[]) => o.slice(1))
    expect(orders).toEqual([
      ["google_last_refreshed_at", { ascending: true, nullsFirst: true }],
      ["created_at", { ascending: false }],
    ])
  })

  it("la tanda principal y sus recuentos tampoco cuentan los de la papelera", async () => {
    await call()
    const main = clubReads().find((b) => isMainBatch(b))!
    expect(hasOp(main.ops, "is", "deleted_at", null)).toBe(true)
    const counts = clubReads().filter((b) => isCount(b) && hasOp(b.ops, "not", "google_place_id", "is", null))
    expect(counts.length).toBeGreaterThan(0)
    for (const c of counts) expect(hasOp(c.ops, "is", "deleted_at", null)).toBe(true)
  })

  it("en Barcelona, si se ha podido buscar alguno, «quedan» cuenta los nuevos (14 días) que aún no se han buscado", async () => {
    state.clubsWithoutPlace = [nuevo, { ...nuevo, id: "n2", name: "Noxe" }, { ...nuevo, id: "n3", name: "Sala B" }]
    const res = await call()
    const body = await res.json()
    expect(body.remaining).toBeGreaterThanOrEqual(3)
    const untried = clubReads().find(
      (b) => isCount(b) && hasOp(b.ops, "is", "google_place_id", null) && hasOp(b.ops, "is", "google_last_refreshed_at", null)
    )!
    expect(hasOp(untried.ops, "is", "deleted_at", null)).toBe(true)
    expect(untried.ops.some((o: any[]) => o[0] === "not" && o[1] === "created_at" && o[2] === "lt")).toBe(true)
  })

  it("en Barcelona, sin nada que buscar en el paso 0, «quedan» no cuenta locales sin ficha", async () => {
    state.clubsWithoutPlace = []
    await call()
    const untried = clubReads().find(
      (b) => isCount(b) && hasOp(b.ops, "is", "google_place_id", null) && hasOp(b.ops, "is", "google_last_refreshed_at", null)
    )
    expect(untried).toBeUndefined()
  })
})
