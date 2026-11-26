import { describe, expect, it } from "vitest"
import { matchesVisitFilter, visitSearchText, visitTags } from "../visitOutcome"
import { phoneHref } from "../phone"

const entradas = { pages: 3, actions: 2, user_id: null, landing: "/clubs/razzmatazz", events: [{ type: "session_start" }, { type: "tickets_click", name: "Razzmatazz" }, { type: "phone_click", meta: { category: "taxi" } }] }
const rebote = { pages: 1, actions: 0, events: [{ type: "session_start" }] }
const registro = { pages: 2, actions: 1, user_id: "u1", events: [{ type: "signup_submit" }, { type: "signup_ok" }] }

describe("visitTags", () => {
  it("pone delante lo importante y separa la llamada al taxi de la llamada al local", () => {
    expect(visitTags([entradas]).map((t) => t.label)).toEqual(["Entradas", "Taxi / VTC"])
  })
  it("marca la visita que se va sin hacer nada", () => {
    expect(visitTags([rebote]).map((t) => t.label)).toEqual(["Se va sin hacer nada"])
  })
  it("si se registra, no dice además «intenta registrarse»", () => {
    expect(visitTags([registro]).map((t) => t.label)).toEqual(["Se registra"])
  })
})

describe("matchesVisitFilter", () => {
  it("filtra por lo que hicieron", () => {
    expect(matchesVisitFilter(entradas, "intent")).toBe(true)
    expect(matchesVisitFilter(rebote, "active")).toBe(false)
    expect(matchesVisitFilter(registro, "signup")).toBe(true)
    expect(matchesVisitFilter(registro, "account")).toBe(true)
    expect(matchesVisitFilter(rebote, "all")).toBe(true)
  })
  it("la llamada a un taxi no cuenta como «quiere ir» a un local", () => {
    expect(matchesVisitFilter({ pages: 2, actions: 1, events: [{ type: "phone_click", meta: { category: "taxi" } }] }, "intent")).toBe(false)
  })
})

describe("visitSearchText", () => {
  it("encuentra el local sin importar tildes ni mayúsculas", () => {
    expect(visitSearchText({ ...entradas, events: [{ type: "page_view", name: "Sala Apolo / Nitsa" }] })).toContain("sala apolo")
    expect(visitSearchText({ pages: 1, actions: 0, events: [{ type: "page_view", name: "Gràcia" }] })).toContain("gracia")
  })
})

describe("phoneHref", () => {
  it("deja solo el + y las cifras", () => {
    expect(phoneHref("+34 932 07 20 52")).toBe("tel:+34932072052")
    expect(phoneHref("93 303 30 33")).toBe("tel:933033033")
  })
  it("sin número suficiente no hay botón", () => {
    expect(phoneHref("")).toBeNull()
    expect(phoneHref("llamar")).toBeNull()
    expect(phoneHref("12")).toBeNull()
  })
})
