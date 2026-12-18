import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { createClient } from "@supabase/supabase-js"
import { isAuthorizedCronRequest } from "@/lib/adminAuth"
import { startJobBudget, recordGoogleCalls, googleFetch, fetchRichData, fetchReviews, dailyLimit } from "@/lib/googlePlacesBudget"
import { classifyGoogleWebsite } from "@/lib/googleWebsite"
import { CITIES, EXCLUDE_PRELAUNCH_OR, inBox, type CityKey } from "@/lib/cities"
import { createSlug } from "@/lib/slug"
import { INTL_LANGS } from "@/lib/intl/lang"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const ACCENT_PATTERN = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g")

const STOPWORDS = new Set([
  "the", "bar", "club", "sala", "disco", "discoteca", "pub", "lounge",
  "de", "del", "la", "el", "los", "las", "en", "y", "and", "of",
])

function normalizeWords(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(ACCENT_PATTERN, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
}

// Comprueba que el nombre que devuelve Google se parece de verdad al nombre del club,
// para no asignarle a un club el place_id de un sitio totalmente distinto
// (p.ej. "Costa Breve" emparejado por error con "Costa Brava").
function namesLikelyMatch(clubName: string, googleName: string): boolean {
  const a = normalizeWords(clubName)
  const b = normalizeWords(googleName)
  if (a.length === 0 || b.length === 0) return true // no hay suficiente info para descartar, no bloqueamos
  return a.some((w) => b.includes(w)) || b.some((w) => a.includes(w))
}

// Un país, región o localidad entera nunca es el club en sí (p.ej. "Costa Breve" emparejado por
// error con "Costa Brava"). Si Google devuelve uno de estos tipos, lo descartamos siempre.
const GEOGRAPHIC_TYPES = new Set([
  "country", "locality", "sublocality", "sublocality_level_1", "political",
  "administrative_area_level_1", "administrative_area_level_2", "administrative_area_level_3",
  "administrative_area_level_4", "administrative_area_level_5", "continent", "postal_code", "natural_feature",
])

function isGeographicMismatch(types: string[] | undefined): boolean {
  if (!types || types.length === 0) return false
  return types.some((t) => GEOGRAPHIC_TYPES.has(t))
}

// Antes esto solo reconocía el viejo fallback roto de Razzmatazz. Pero muchos clubs se cargaron
// al principio con fotos de stock de Unsplash (genéricas, repetidas entre varios locales sin
// relación) como placeholder inicial, y el cron nunca las sustituía porque no las consideraba
// "placeholder". Ahora también se reconocen como tal, así el cron las reemplaza por la foto real
// de Google la próxima vez que procese ese club.
const isPlaceholderImage = (img: string | null | undefined) =>
  !img || img.includes("razz") || img.includes("images.unsplash.com") || img.trim() === ""

// Barcelona ciudad — sesgamos aquí las búsquedas para que Google no devuelva coincidencias
// genéricas de cualquier parte del mundo.
const BARCELONA_BIAS = { circle: { center: { latitude: 41.3874, longitude: 2.1686 }, radius: 20000 } }

// Al principio: visita esta URL repetidamente (recarga la página) hasta que "remaining" salga en 0,
// para traer las fotos/reseñas de los 130 clubs por primera vez.
// Luego el cron diario va reciclando los más antiguos automáticamente, unos pocos cada vez.
// Para probarla a mano: botón en /admin/herramientas.
export async function GET(req: Request) {
  if (!(await isAuthorizedCronRequest(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const apiKey = process.env.GOOGLE_MAPS_API_KEY!
  // Con las fotos activadas cada club cuesta 1 consulta + hasta 5 descargas = 6 llamadas.
  const PHOTOS_PER_CLUB = 5
  // Con el tope diario normal (20-100 llamadas) la tanda es corta: con fotos, 2 clubs (2 × 6 = 12 llamadas). Mientras el tope
  // esté subido para una puesta al día (15/11/2026: GOOGLE_PLACES_DAILY_LIMIT alto), las tandas son más grandes y se acaba antes;
  // al volver a bajar el tope vuelve sola a la tanda corta. Los clubs de una tanda se procesan en paralelo.
  const BIG_BUDGET = dailyLimit() >= 200
  const BATCH_SIZE = fetchRichData() ? (BIG_BUDGET ? 6 : 2) : BIG_BUDGET ? 8 : 4

  // Una ciudad concreta desde el panel (15/11/2026): «?city=madrid» refresca SOLO los locales de esa ciudad aunque esté en
  // «prelaunch», sin abrirla al público (sus locales siguen ocultos). La tarea nocturna no lleva este parámetro: sigue dejando
  // en paz las ciudades en prelaunch. Barcelona (o sin parámetro) = el comportamiento de siempre.
  const cityParam = new URL(req.url).searchParams.get("city")
  const scopeKey = (Object.keys(CITIES) as CityKey[]).find((k) => k === cityParam && k !== "barcelona") ?? null
  const scopeCity = scopeKey ? CITIES[scopeKey] : null
  // Dentro del alcance: solo la ciudad pedida (mismo criterio de ciudad que EXCLUDE_PRELAUNCH_OR, a la inversa) o todo lo no prelaunch.
  const inScope = (q: any) => (scopeCity ? q.ilike("city", scopeCity.name) : q.or(EXCLUDE_PRELAUNCH_OR))
  // ¿Cae el punto dentro de la caja de la ciudad pedida? (sin ciudad pedida no se comprueba: Barcelona incluye su área metropolitana)
  const outsideScopeCity = (loc: any) =>
    !!scopeCity && !(typeof loc?.latitude === "number" && typeof loc?.longitude === "number" && inBox(scopeCity.box, loc.latitude, loc.longitude))
  let quotaHit = false // Google devolvió 429 (tope diario de la cuota): se para en vez de dar por buenos datos vacíos

  // Freno de seguridad: si hoy ya se ha llegado al límite diario compartido entre los 3 crons
  // (GOOGLE_PLACES_DAILY_LIMIT, ver src/lib/googlePlacesBudget.ts), no se hace ninguna llamada
  // de pago a Google en este ciclo — se reintenta al día siguiente.
  const budget = await startJobBudget(supabase, "clubs")
  if (budget.over) {
    return NextResponse.json({ skipped: true, reason: "daily_budget_reached", usedToday: budget.used })
  }
  const counter = budget.counter

  // Paso 0: si hay clubs nuevos sin google_place_id (los añadiste después de la carga inicial),
  // les asignamos uno automáticamente aquí mismo, así nunca hace falta volver a tocar esto a mano.
  // En una ciudad concreta (?city=) la búsqueda va «en su ciudad», con sesgo hacia ella, y solo con los clubs que aún no se han
  // intentado: a los que Google no encuentra o descarta se les pone la fecha (google_last_refreshed_at, que sin place_id no
  // significa nada más) para no repetir en cada vuelta una búsqueda de pago que ya falló.
  // 18/12/2026: los de la papelera (supabase/175) no se buscan nunca, y van primero los nunca intentados y, entre ellos, los más
  // nuevos. Antes el orden era el de la tabla: los locales viejos ocultos (importados de OpenStreetMap) se llevaban las búsquedas y
  // el tope diario, y una tanda recién añadida (la del SQL 176) se quedaba sin ficha de Google y sin fotos.
  let step0 = inScope(
    supabase
      .from("clubs")
      .select("id, name, address, neighborhood")
      .is("google_place_id", null)
      .is("deleted_at", null)
  )
  // Barcelona (17/11/2026): antes la búsqueda se repetía en CADA vuelta con los mismos clubs que Google no encuentra (5 búsquedas de pago por
  // vuelta), y con el botón del panel dando muchas vueltas seguidas gastaba la cuota diaria de búsquedas (100) sin avanzar. Ahora a los que
  // falla se les pone la fecha y no se vuelve a buscar hasta pasados 7 días; un club nuevo (sin fecha) se busca enseguida.
  const SEARCH_RETRY_DAYS = 7
  if (scopeCity) step0 = step0.is("google_last_refreshed_at", null)
  else step0 = step0.or(`google_last_refreshed_at.is.null,google_last_refreshed_at.lt.${new Date(Date.now() - SEARCH_RETRY_DAYS * 86400000).toISOString()}`)
  const { data: newClubs } = await step0
    .order("google_last_refreshed_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(scopeCity && BIG_BUDGET ? 10 : 5)

  // `backoff`: fecha de hace (SEARCH_RETRY_DAYS - 1) días, para que se reintente en ~1 día (se usa cuando Google no llegó ni a buscar: 429).
  const markTried = async (id: string, backoff = false) => {
    const when = new Date(Date.now() - (backoff ? (SEARCH_RETRY_DAYS - 1) * 86400000 : 0)).toISOString()
    await supabase.from("clubs").update({ google_last_refreshed_at: when }).eq("id", id)
  }

  const newlyAssigned = await Promise.all(
    (newClubs || []).map(async (club: any) => {
      const query = `${club.name} ${club.address || club.neighborhood || ""} ${scopeCity ? scopeCity.name : "Barcelona"}`.trim()
      const bias = scopeCity
        ? { circle: { center: { latitude: scopeCity.center.lat, longitude: scopeCity.center.lng }, radius: scopeCity.radiusM } }
        : BARCELONA_BIAS
      try {
        const res = await googleFetch(counter, "https://places.googleapis.com/v1/places:searchText", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            // La ubicación solo se pide al buscar en una ciudad concreta (para descartar lo que caiga fuera); no cambia el precio.
            "X-Goog-FieldMask": scopeCity ? "places.id,places.displayName,places.types,places.location" : "places.id,places.displayName,places.types",
          },
          body: JSON.stringify({ textQuery: query, locationBias: bias }),
        })
        if (res.status === 429) {
          // En una ciudad concreta se corta (como siempre). En Barcelona la cuota de búsquedas es otra distinta de la de fichas: no se
          // para todo el proceso (las reseñas y valoraciones siguen), y el club se reintenta en ~1 día en vez de en cada vuelta.
          if (scopeCity) quotaHit = true
          else await markTried(club.id, true)
          return { club: club.name, status: "error", message: "Google ha alcanzado el tope diario de la cuota de búsquedas (429)" }
        }
        const json = await res.json()
        const place = json?.places?.[0]
        const placeId = place?.id
        const placeName = place?.displayName?.text || ""

        if (placeId && isGeographicMismatch(place?.types)) {
          await markTried(club.id)
          return { club: club.name, status: "rejected_geographic", googleSaid: placeName, types: place?.types }
        }
        if (placeId && outsideScopeCity(place?.location)) {
          await markTried(club.id)
          return { club: club.name, status: "rejected_outside_city", googleSaid: placeName }
        }
        if (placeId && namesLikelyMatch(club.name, placeName)) {
          await supabase.from("clubs").update({ google_place_id: placeId }).eq("id", club.id)
          return { club: club.name, placeId, matchedAs: placeName, status: "assigned" }
        }
        if (placeId) {
          await markTried(club.id)
          return { club: club.name, status: "rejected_mismatch", googleSaid: placeName }
        }
        await markTried(club.id)
        return { club: club.name, status: "not_found" }
      } catch (e: any) {
        return { club: club.name, status: "error", message: e.message }
      }
    })
  )

  // Clubs con «manual_photos» (el admin o el dueño han subido o quitado fotos a mano): antes el proceso los dejaba fuera del todo, y por
  // eso no recibían ni ficha de Google, ni valoración, ni reseñas (le pasó a El Sabor Cubano, 26/11/2026). Ahora entran como los demás
  // para la ficha, la valoración y las reseñas, pero sus fotos (galería y portada) no se tocan nunca.
  const clubCols = "id, name, slug, image, gallery, google_place_id, website, instagram, tiktok, manual_photos"
  const clubBase = () =>
    supabase
      .from("clubs")
      .select(clubCols)
      .not("google_place_id", "is", null)
      .is("deleted_at", null)

  // Reseñas (17/11/2026): con GOOGLE_PLACES_FETCH_REVIEWS activa, la tanda empieza por los clubs que aún no tienen las suyas bajadas
  // (los que Google dice que no tienen ninguna, no). Antes la tanda eran siempre «los 8 más antiguos» aunque ya tuvieran reseñas, y el
  // botón del panel paraba tras una sola vuelta porque «quedan» solo contaba clubs sin fecha de actualización. Si la columna aún no existe
  // (SQL 129) o ya no queda ninguno pendiente, se sigue con la tanda de siempre.
  let pendingBatch: any[] | null = null
  if (fetchReviews()) {
    const pendingRes = await inScope(clubBase())
      .is("google_reviews_at", null)
      .or("google_review_count.is.null,google_review_count.gt.0")
      .order("google_last_refreshed_at", { ascending: true, nullsFirst: true })
      .limit(BATCH_SIZE)
    if (!pendingRes.error && (pendingRes.data || []).length > 0) pendingBatch = pendingRes.data
  }

  const { data: regularBatch, error } = pendingBatch
    ? { data: pendingBatch, error: null }
    : await inScope(clubBase()).order("google_last_refreshed_at", { ascending: true, nullsFirst: true }).limit(BATCH_SIZE)
  const clubs = regularBatch

  // Reseñas (17/11/2026): solo si GOOGLE_PLACES_FETCH_REVIEWS está activa, a los clubs de esta tanda que aún no tienen las suyas bajadas
  // (columna clubs.google_reviews_at, SQL 129) y que Google dice que tienen alguna. Se pide por separado y sin romper nada: si la columna
  // todavía no existe la consulta falla, la lista queda vacía y el cron se comporta exactamente como antes.
  const reviewsPending = new Set<number>()
  if (fetchReviews() && (clubs || []).length > 0) {
    const { data: reviewFlags, error: reviewFlagsError } = await supabase
      .from("clubs")
      .select("id, google_reviews_at, google_review_count")
      .in("id", (clubs || []).map((c: any) => c.id))
    if (!reviewFlagsError) {
      for (const r of (reviewFlags || []) as any[]) if (!r.google_reviews_at && r.google_review_count !== 0) reviewsPending.add(r.id)
    }
  }

  const { count: totalWithPlaceId } = await inScope(
    supabase
      .from("clubs")
      .select("*", { count: "exact", head: true })
      .not("google_place_id", "is", null)
      .is("deleted_at", null)
  )

  const { count: alreadyRefreshed } = await inScope(
    supabase
      .from("clubs")
      .select("*", { count: "exact", head: true })
      .not("google_place_id", "is", null)
      .is("deleted_at", null)
  ).not("google_last_refreshed_at", "is", null)

  // Los que aún no tienen ficha y no se han intentado también cuentan como «quedan»: así el botón sigue dándole vueltas hasta
  // asignar todos (los que Google no encuentra se marcan y dejan de contar). Antes solo en una ciudad concreta; en Barcelona el
  // botón paraba en cuanto los que ya tenían ficha estaban al día, aunque quedaran locales nuevos sin buscar (18/12/2026). En
  // Barcelona solo cuenta si en esta vuelta se pudo buscar alguno (para no dar vueltas en vano contra un fallo de Google) y solo los
  // añadidos en los últimos 14 días: los locales viejos sin ficha (ocultos de importaciones antiguas) siguen buscándose de 5 en 5 como
  // antes, pero no alargan las vueltas del botón ni se comen el tope del día.
  let untriedWithoutPlaceId = 0
  const step0Progress = newlyAssigned.some((r) => r.status !== "error")
  if (scopeCity || step0Progress) {
    let untriedQ = inScope(
      supabase
        .from("clubs")
        .select("*", { count: "exact", head: true })
        .is("google_place_id", null)
        .is("deleted_at", null)
    ).is("google_last_refreshed_at", null)
    if (!scopeCity) untriedQ = untriedQ.not("created_at", "lt", new Date(Date.now() - 14 * 86400000).toISOString())
    const { count } = await untriedQ
    untriedWithoutPlaceId = count ?? 0
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Procesamos todos los clubs de la tanda EN PARALELO (y las fotos de cada uno también en
  // paralelo). Es el mismo trabajo, pero como son llamadas de red, en paralelo tarda una
  // fracción del tiempo que en serie — clave para no pasarnos del límite de 10s de Vercel Hobby.
  const results = await Promise.all(
    (clubs || []).map(async (club: any) => {
      try {
        // languageCode=es hace que Google traduzca automáticamente el texto de las reseñas al
        // español (server-side, sin necesitar la API de Traducción aparte) — "text" viene ya
        // traducido y "originalText" es el texto tal cual lo escribió la persona.
        // reviews/photos solo se piden si GOOGLE_PLACES_FETCH_RICH_DATA está activado: ese
        // fieldmask cae en el tier "Enterprise + Atmosphere" (mucho más caro) en vez del básico.
        // Solo se piden fotos (nunca reseñas, que es lo caro) y solo a los clubs que aún no tienen
        // galería: así no se vuelven a descargar las fotos de los que ya las tienen.
        const hasGallery = Array.isArray(club.gallery) && club.gallery.length > 0
        const manual = club.manual_photos === true // fotos puestas a mano: no se piden ni se tocan
        const needsPhotos = fetchRichData() && !hasGallery && !manual
        // websiteUri cae en el mismo nivel de precio que rating/userRatingCount, que ya se pedían: no sube el coste.
        // En una ciudad concreta se pide también la ubicación (mismo nivel de precio) para descartar fichas que caigan fuera de ella.
        const baseFields = "displayName,types,rating,userRatingCount,websiteUri" + (scopeCity ? ",location" : "")
        // Las reseñas llegan en la misma llamada (languageCode=es: el texto viene traducido al castellano); sube la llamada al nivel
        // «Enterprise + Atmosphere» (ver fetchReviews en googlePlacesBudget.ts), pero no añade ninguna llamada.
        const wantsReviews = reviewsPending.has(club.id)
        const fields = [baseFields, needsPhotos ? "photos" : "", wantsReviews ? "reviews" : ""].filter(Boolean).join(",")
        const detailsRes = await googleFetch(counter, `https://places.googleapis.com/v1/places/${club.google_place_id}?languageCode=es`, {
          headers: {
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": fields,
          },
        })
        // Si Google responde con un error (tope diario de la cuota, clave...), NO se escribe nada: antes un error dejaba al club con
        // valoración vacía y marcado como «actualizado», y no le tocaba otra vez hasta pasar por todos los demás.
        if (!detailsRes.ok) {
          if (detailsRes.status === 429) {
            quotaHit = true // sin fecha: se reintenta cuando se reinicie la cuota
          } else {
            // Ficha caducada o inexistente (404...): se le pone la fecha para que pase al final de la cola y no la bloquee.
            // Las reseñas se dan también por intentadas, para que «quedan» no cuente para siempre una ficha que Google ya no tiene.
            await supabase
              .from("clubs")
              .update({ google_last_refreshed_at: new Date().toISOString(), ...(wantsReviews ? { google_reviews_at: new Date().toISOString() } : {}) })
              .eq("id", club.id)
          }
          return { club: club.name, status: "google_error", httpStatus: detailsRes.status }
        }
        const data = await detailsRes.json()
        const googleName = data?.displayName?.text || ""

        // Si el place_id guardado no corresponde de verdad a este club (mal emparejado en su
        // día, o es una región/país entero), no le pegamos fotos/reseñas ajenas: lo desasignamos
        // para que el Paso 0 lo vuelva a buscar bien en el próximo ciclo, sin tocar nada a mano.
        const badMatch =
          (googleName && !namesLikelyMatch(club.name, googleName)) || isGeographicMismatch(data?.types) || outsideScopeCity(data?.location)
        if (badMatch) {
          const wasFromGoogle = typeof club.image === "string" && club.image.includes("club-photos")
          await supabase
            .from("clubs")
            .update({
              google_place_id: null,
              // En una ciudad concreta se deja la fecha puesta: así no vuelve a buscarse en bucle un club que ya se descartó.
              google_last_refreshed_at: scopeCity ? new Date().toISOString() : null,
              // Las fotos puestas a mano se quedan (no vienen de Google).
              ...(manual ? {} : { gallery: null }),
              // Antes esto ponía "image" a "/clubs/razz.jpg" — un archivo que no existe (404) y
              // que además hacía que este club mostrase la foto genérica de "Razzmatazz". Ahora
              // se deja en null: el frontend ya sabe mostrar un degradado neutro sin foto.
              ...(wasFromGoogle && !manual ? { image: null } : {}),
            })
            .eq("id", club.id)
          return { club: club.name, status: "mismatch_reset", googleSaid: googleName }
        }

        // Descargamos las fotos y las guardamos en tu propio Storage (NUNCA guardar la URL
        // directa de Google: si no, cada visita a la web sería una llamada de pago a Google).
        const photoResults = await Promise.all(
          // Solo si se pidieron (nunca a un club con fotos puestas a mano).
          (needsPhotos ? data.photos || [] : []).slice(0, PHOTOS_PER_CLUB).map(async (p: any, i: number) => {
            try {
              const photoRes = await googleFetch(
                counter,
                `https://places.googleapis.com/v1/${p.name}/media?maxWidthPx=800&key=${apiKey}`
              )
              // Antes no se comprobaba esto: si Google devolvía un error (referencia de foto
              // caducada, límite de la clave...) el cuerpo de la respuesta no era una imagen de
              // verdad, pero se subía igual a Storage y se guardaba su URL como si nada — de ahí
              // las fotos "rotas" (icono de imagen caída) que se veían en la galería del admin.
              if (!photoRes.ok) return null
              const buffer = await photoRes.arrayBuffer()
              // Nombre fijo por posición (26/10/2026): antes cada descarga creaba un archivo nuevo
              // y los anteriores se quedaban ocupando espacio sin usarse.
              const fileName = `${club.id}/${i}.jpg`
              const { error: uploadError } = await supabase.storage
                .from("club-photos")
                .upload(fileName, Buffer.from(buffer), { contentType: "image/jpeg", upsert: true })
              // Y esto tampoco: si Storage rechazaba la subida (política, cuota...), el error se
              // ignoraba y se guardaba igualmente la URL de un archivo que nunca llegó a existir.
              if (uploadError) return null
              const { data: pub } = supabase.storage.from("club-photos").getPublicUrl(fileName)
              return `${pub.publicUrl}?v=${Date.now()}`
            } catch {
              return null
            }
          })
        )
        const photoUrls = photoResults.filter((u): u is string => !!u)

        // Web y redes (12/11/2026): lo que Google tiene en su ficha. Si la «web» de Google es su Instagram o su TikTok, va a su campo.
        // 29/11/2026 («quiero quitar lo que pisa mi trabajo manual y el de mi socio»): SOLO en locales que no tienen NINGUNA de las tres.
        // Antes se rellenaba cada campo vacío, así que si alguien borraba a mano una web o una red equivocada, Google la volvía a poner.
        // Ahora, en cuanto un local tiene web, Instagram o TikTok, lo de Google no se mete nunca: lo escrito o borrado a mano manda.
        const found = classifyGoogleWebsite(data.websiteUri)
        const isEmpty = (v: unknown) => typeof v !== "string" || v.trim() === ""
        const socials: Record<string, string> = {}
        if (isEmpty(club.website) && isEmpty(club.instagram) && isEmpty(club.tiktok)) {
          if (found.website) socials.website = found.website
          if (found.instagram) socials.instagram = found.instagram
          if (found.tiktok) socials.tiktok = found.tiktok
        }

        await supabase
          .from("clubs")
          .update({
            ...socials,
            google_rating: data.rating ?? null,
            google_review_count: data.userRatingCount ?? null,
            google_last_refreshed_at: new Date().toISOString(),
            ...(photoUrls.length > 0 && !manual ? { gallery: photoUrls } : {}),
            // Si el club no tenía foto principal propia (o seguía con el placeholder de
            // Razzmatazz de los datos de partida), usamos la primera de Google como portada.
            ...(isPlaceholderImage(club.image) && photoUrls.length > 0 && !manual ? { image: photoUrls[0] } : {}),
          })
          .eq("id", club.id)

        if (Array.isArray(data.reviews)) {
          const rows = data.reviews.slice(0, 5).map((r: any) => {
            // Si la reseña ya está escrita en castellano o catalán se guarda tal cual la escribió la persona; si no, el texto traducido al
            // castellano que devuelve Google (languageCode=es), y como último recurso el original.
            const originalLang = String(r.originalText?.languageCode || "").toLowerCase().split("-")[0]
            const keepOriginal = !!r.originalText?.text && (originalLang === "es" || originalLang === "ca")
            return {
              club_id: club.id,
              author_name: r.authorAttribution?.displayName || "Anónimo",
              rating: r.rating || null,
              text: (keepOriginal ? r.originalText.text : r.text?.text || r.originalText?.text) || "",
              relative_time: r.relativePublishTimeDescription || "",
            }
          })
          // Solo se sustituyen las que había si llegan nuevas: una respuesta vacía no borra nada.
          if (rows.length > 0) {
            await supabase.from("club_reviews").delete().eq("club_id", club.id)
            await supabase.from("club_reviews").insert(rows)
          }
        }
        // Las reseñas de este club ya están bajadas: no se vuelven a pedir (ni a pagar) en la próxima vuelta.
        if (wantsReviews) await supabase.from("clubs").update({ google_reviews_at: new Date().toISOString() }).eq("id", club.id)

        return { club: club.name, slug: club.slug || createSlug(club.name), status: "ok", photos: photoUrls.length, reviews: data.reviews?.length || 0 }
      } catch (e: any) {
        return { club: club.name, status: "error", message: e.message }
      }
    })
  )

  let remaining = (totalWithPlaceId ?? 0) - (alreadyRefreshed ?? 0) - results.length + untriedWithoutPlaceId

  // Con las reseñas activas, «quedan» cuenta también los clubs a los que aún les faltan (así el botón sigue dando vueltas hasta bajarlas todas).
  // Si en esta vuelta no se pudo con ninguno (todo errores) no se cuenta, para no dar vueltas en vano contra un fallo.
  if (fetchReviews()) {
    const { count: reviewsLeft, error: reviewsLeftError } = await inScope(
      supabase
        .from("clubs")
        .select("*", { count: "exact", head: true })
        .not("google_place_id", "is", null)
        .is("deleted_at", null)
    )
      .is("google_reviews_at", null)
      .or("google_review_count.is.null,google_review_count.gt.0")
    if (!reviewsLeftError && results.some((r: any) => r.status === "ok")) remaining = Math.max(remaining, reviewsLeft ?? 0)
  }

  // Las fichas de club se cachean 24 h: se refrescan solo las de los clubs que acaban de cambiar (nota, fotos). Antes se refrescaban
  // TODAS las fichas cada vez que bajaba alguna reseña, y cada visita posterior a cualquier ficha la volvía a generar (08/12/2026, uso de
  // Vercel). Las reseñas no hace falta: la ficha las pide al abrirse.
  for (const r of results as any[]) {
    if (r.status !== "ok" || !r.slug) continue
    try {
      for (const path of [`/clubs/${r.slug}`, ...INTL_LANGS.map((l) => `/${l}/clubs/${r.slug}`)]) revalidatePath(path)
    } catch {
      // fuera de una petición de Next (pruebas) no hay nada que refrescar
    }
  }

  await recordGoogleCalls(supabase, counter.count)

  const body = {
    city: scopeCity ? scopeCity.name : undefined,
    newlyAssigned,
    processed: results.length,
    remaining: remaining < 0 ? 0 : remaining,
    googleCallsThisRun: counter.count,
    results,
  }
  // Si Google dijo «tope diario de la cuota» se responde con error: el botón del panel se para y lo enseña, en vez de seguir
  // dando vueltas contra un muro. Se retoma al reiniciarse la cuota (medianoche del Pacífico, ~09:00 en Madrid).
  if (quotaHit) {
    return NextResponse.json(
      { ...body, error: "Google ha alcanzado el tope diario de su cuota (429). Sigue mañana desde las 09:00, o sube la cuota en Google Cloud." },
      { status: 429 }
    )
  }
  return NextResponse.json(body)
}
