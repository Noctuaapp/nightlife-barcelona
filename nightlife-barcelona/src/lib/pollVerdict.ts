// «El veredicto» de la encuesta del día (05/11/2026).
//
// Antes, al votar solo salían los porcentajes. Ahora, además, Noc te dice qué tal te ha ido contra el
// resto: «eres de los raros», «ciudad dividida», «pensamiento único»… según qué porcentaje de gente ha
// elegido lo mismo que tú. Es solo texto y cuentas: sin datos nuevos, sin guardar nada.
// Textos en los 8 idiomas de la web (07/12/2026; antes solo es / ca / en y el resto veía el inglés).
//
// Con muy pocos votos el porcentaje no dice nada (1 voto = 100 %), así que hasta MIN_VOTES solo se
// dice que eres de los primeros.

export type VerdictBucket = "early" | "rare" | "minor" | "split" | "major" | "crush"
export type VerdictLocale = "es" | "ca" | "en" | "de" | "fr" | "it" | "nl" | "pt"
export type VerdictText = { title: string; line: string }

export const MIN_VOTES = 8
export const DOTS = 20 // cada punto = 5 %

// Porcentaje (entero) de los votos que eligió lo mismo que tú.
export function verdictPct(mine: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((Math.max(0, mine) / total) * 100)
}

export function verdictBucket(mine: number, total: number): VerdictBucket {
  if (total < MIN_VOTES) return "early"
  const p = verdictPct(mine, total)
  if (p <= 20) return "rare"
  if (p <= 39) return "minor"
  if (p <= 60) return "split"
  if (p <= 79) return "major"
  return "crush"
}

// Puntos encendidos de 20 para ese porcentaje (al menos 1 si hay algún voto como el tuyo, que siempre
// lo hay: el tuyo).
export function dotsFilled(pct: number): number {
  return Math.min(DOTS, Math.max(1, Math.round((pct / 100) * DOTS)))
}

export const VERDICTS: Record<VerdictLocale, Record<VerdictBucket, VerdictText[]>> = {
  es: {
    early: [
      { title: "Eres de los primeros", line: "Todavía es pronto para compararte. Vuelve esta noche y mira cómo cambia." },
      { title: "Has abierto la veda", line: "Es pronto para juzgar a nadie. Vuelve luego." },
    ],
    rare: [
      { title: "Eres de los raros", line: "Solo el {p}% piensa como tú. En el grupo de WhatsApp esta la pierdes." },
      { title: "Rareza detectada", line: "El {p}% contigo. O eres un visionario o llevas demasiado sin salir." },
    ],
    minor: [
      { title: "Vas a contracorriente", line: "El {p}% piensa como tú. Poca gente, pero seguro que la mejor." },
      { title: "Minoría con estilo", line: "{p}% contra {q}%. Las mejores fiestas las montan las minorías." },
    ],
    split: [
      { title: "Ciudad dividida", line: "{p}% contra {q}%. Esta pregunta rompe grupos de WhatsApp." },
      { title: "Empate técnico", line: "Casi mitad y mitad. Alguien va a discutir esto en el afterhour." },
    ],
    major: [
      { title: "Con la mayoría", line: "El {p}% elige lo mismo que tú. Sois muchos y se os nota." },
      { title: "Voz del pueblo", line: "El {p}% opina como tú. Hoy el pueblo ha hablado." },
    ],
    crush: [
      { title: "Pensamiento único", line: "El {p}% opina igual. Aquí no hay debate, hay unanimidad." },
      { title: "Aplastante", line: "{p}% contigo. Si querías pelea, hoy no encuentras rival." },
    ],
  },
  ca: {
    early: [
      { title: "Ets dels primers", line: "Encara és d'hora per comparar-te. Torna aquesta nit i mira com canvia." },
      { title: "Has obert el ball", line: "És d'hora per jutjar ningú. Torna més tard." },
    ],
    rare: [
      { title: "Ets dels rars", line: "Només el {p}% pensa com tu. Al grup de WhatsApp aquesta la perds." },
      { title: "Raresa detectada", line: "El {p}% amb tu. O ets un visionari o fa massa que no surts." },
    ],
    minor: [
      { title: "Vas a contracorrent", line: "El {p}% pensa com tu. Poca gent, però segur que la millor." },
      { title: "Minoria amb estil", line: "{p}% contra {q}%. Les millors festes les munten les minories." },
    ],
    split: [
      { title: "Ciutat dividida", line: "{p}% contra {q}%. Aquesta pregunta trenca grups de WhatsApp." },
      { title: "Empat tècnic", line: "Gairebé meitat i meitat. Algú ho discutirà a l'afterhour." },
    ],
    major: [
      { title: "Amb la majoria", line: "El {p}% tria el mateix que tu. Sou molts i es nota." },
      { title: "Veu del poble", line: "El {p}% opina com tu. Avui ha parlat el poble." },
    ],
    crush: [
      { title: "Pensament únic", line: "El {p}% opina igual. Aquí no hi ha debat, hi ha unanimitat." },
      { title: "Aclaparador", line: "{p}% amb tu. Si volies baralla, avui no trobes rival." },
    ],
  },
  en: {
    early: [
      { title: "You're among the first", line: "Too early to compare you. Come back tonight and watch it move." },
      { title: "You broke the seal", line: "Too early to judge anyone. Check back later." },
    ],
    rare: [
      { title: "Odd one out", line: "Only {p}% think like you. You'll lose this one in the group chat." },
      { title: "Rare breed", line: "{p}% with you. Either you're a visionary or you need to go out more." },
    ],
    minor: [
      { title: "Against the current", line: "{p}% think like you. Not many, but probably the best ones." },
      { title: "Stylish minority", line: "{p}% to {q}%. The best parties are thrown by minorities." },
    ],
    split: [
      { title: "City divided", line: "{p}% to {q}%. This question breaks group chats." },
      { title: "Dead heat", line: "Almost fifty-fifty. Someone will argue about this at the afterhours." },
    ],
    major: [
      { title: "With the crowd", line: "{p}% picked what you picked. There are a lot of you and it shows." },
      { title: "Voice of the people", line: "{p}% agree with you. Today the people have spoken." },
    ],
    crush: [
      { title: "Hive mind", line: "{p}% think the same. This isn't a debate, it's unanimity." },
      { title: "Landslide", line: "{p}% with you. If you wanted a fight, nobody's up for it today." },
    ],
  },
  de: {
    early: [
      { title: "Du bist einer der Ersten", line: "Noch zu früh für einen Vergleich. Schau heute Nacht wieder rein." },
      { title: "Du hast den Anfang gemacht", line: "Zu früh, um irgendwen zu verurteilen. Komm später wieder." },
    ],
    rare: [
      { title: "Du bist ein Exot", line: "Nur {p}% denken wie du. Im Gruppenchat verlierst du die Diskussion." },
      { title: "Seltene Spezies", line: "{p}% mit dir. Entweder Visionär oder zu lange nicht feiern gewesen." },
    ],
    minor: [
      { title: "Gegen den Strom", line: "{p}% denken wie du. Wenige, aber bestimmt die Besten." },
      { title: "Minderheit mit Stil", line: "{p}% gegen {q}%. Die besten Partys schmeißen Minderheiten." },
    ],
    split: [
      { title: "Gespaltene Stadt", line: "{p}% gegen {q}%. Diese Frage sprengt Gruppenchats." },
      { title: "Kopf-an-Kopf", line: "Fast halbe-halbe. Auf der Afterhour wird darüber gestritten." },
    ],
    major: [
      { title: "Mit der Mehrheit", line: "{p}% haben dasselbe gewählt wie du. Ihr seid viele." },
      { title: "Stimme des Volkes", line: "{p}% sehen es wie du. Heute hat das Volk gesprochen." },
    ],
    crush: [
      { title: "Schwarmintelligenz", line: "{p}% denken gleich. Keine Debatte, sondern Einstimmigkeit." },
      { title: "Erdrutschsieg", line: "{p}% mit dir. Wer Streit wollte, findet heute keinen Gegner." },
    ],
  },
  fr: {
    early: [
      { title: "Tu fais partie des premiers", line: "Trop tôt pour comparer. Reviens ce soir voir comment ça bouge." },
      { title: "Tu as ouvert le bal", line: "Trop tôt pour juger qui que ce soit. Repasse plus tard." },
    ],
    rare: [
      { title: "Tu es un cas à part", line: "Seulement {p}% pensent comme toi. Dans le groupe, tu perds celle-là." },
      { title: "Espèce rare", line: "{p}% avec toi. Soit tu es visionnaire, soit tu ne sors pas assez." },
    ],
    minor: [
      { title: "À contre-courant", line: "{p}% pensent comme toi. Peu nombreux, mais sûrement les meilleurs." },
      { title: "Minorité stylée", line: "{p}% contre {q}%. Les meilleures soirées, ce sont les minorités qui les font." },
    ],
    split: [
      { title: "Ville coupée en deux", line: "{p}% contre {q}%. Cette question casse des groupes WhatsApp." },
      { title: "Égalité parfaite", line: "Presque moitié-moitié. Ça va débattre à l'after." },
    ],
    major: [
      { title: "Avec la majorité", line: "{p}% ont choisi comme toi. Vous êtes nombreux, et ça se voit." },
      { title: "La voix du peuple", line: "{p}% sont d'accord avec toi. Le peuple a parlé." },
    ],
    crush: [
      { title: "Pensée unique", line: "{p}% pensent pareil. Pas de débat, c'est l'unanimité." },
      { title: "Raz-de-marée", line: "{p}% avec toi. Si tu cherchais la bagarre, personne n'est partant." },
    ],
  },
  it: {
    early: [
      { title: "Sei tra i primi", line: "È presto per confrontarti. Torna stasera e guarda come cambia." },
      { title: "Hai aperto le danze", line: "È presto per giudicare. Ripassa più tardi." },
    ],
    rare: [
      { title: "Sei un caso raro", line: "Solo il {p}% la pensa come te. Nel gruppo questa la perdi." },
      { title: "Specie rara", line: "Il {p}% con te. O sei un visionario o esci troppo poco." },
    ],
    minor: [
      { title: "Controcorrente", line: "Il {p}% la pensa come te. Pochi, ma sicuramente i migliori." },
      { title: "Minoranza con stile", line: "{p}% contro {q}%. Le feste migliori le fanno le minoranze." },
    ],
    split: [
      { title: "Città divisa", line: "{p}% contro {q}%. Questa domanda spacca i gruppi WhatsApp." },
      { title: "Pareggio tecnico", line: "Quasi metà e metà. Qualcuno ne discuterà all'afterhour." },
    ],
    major: [
      { title: "Con la maggioranza", line: "Il {p}% ha scelto come te. Siete in tanti e si vede." },
      { title: "Voce del popolo", line: "Il {p}% è d'accordo con te. Oggi il popolo ha parlato." },
    ],
    crush: [
      { title: "Pensiero unico", line: "Il {p}% la pensa uguale. Nessun dibattito, solo unanimità." },
      { title: "Plebiscito", line: "Il {p}% con te. Se cercavi rissa, oggi non trovi avversari." },
    ],
  },
  nl: {
    early: [
      { title: "Je bent een van de eersten", line: "Nog te vroeg om te vergelijken. Kom vanavond terug en kijk hoe het verandert." },
      { title: "Jij trapt af", line: "Te vroeg om iemand te veroordelen. Kom later terug." },
    ],
    rare: [
      { title: "Jij bent de vreemde eend", line: "Maar {p}% denkt zoals jij. In de groepsapp verlies je deze." },
      { title: "Zeldzame soort", line: "{p}% met jou. Of je bent een visionair, of je gaat te weinig uit." },
    ],
    minor: [
      { title: "Tegen de stroom in", line: "{p}% denkt zoals jij. Weinig mensen, maar wel de beste." },
      { title: "Minderheid met stijl", line: "{p}% tegen {q}%. De beste feesten worden door minderheden gegeven." },
    ],
    split: [
      { title: "Verdeelde stad", line: "{p}% tegen {q}%. Deze vraag splijt groepsapps." },
      { title: "Nek-aan-nek", line: "Bijna fiftyfifty. Hier wordt op de afterparty nog over gediscussieerd." },
    ],
    major: [
      { title: "Met de meerderheid", line: "{p}% koos hetzelfde als jij. Jullie zijn met velen." },
      { title: "Stem van het volk", line: "{p}% is het met je eens. Het volk heeft gesproken." },
    ],
    crush: [
      { title: "Iedereen denkt hetzelfde", line: "{p}% denkt hetzelfde. Geen debat, maar unanimiteit." },
      { title: "Verpletterend", line: "{p}% met jou. Wie ruzie zocht, vindt vandaag geen tegenstander." },
    ],
  },
  pt: {
    early: [
      { title: "És dos primeiros", line: "Ainda é cedo para comparar. Volta logo à noite e vê como muda." },
      { title: "Abriste as hostilidades", line: "É cedo para julgar alguém. Volta mais tarde." },
    ],
    rare: [
      { title: "És dos raros", line: "Só {p}% pensa como tu. No grupo do WhatsApp perdes esta." },
      { title: "Espécie rara", line: "{p}% contigo. Ou és um visionário ou andas a sair pouco." },
    ],
    minor: [
      { title: "Contra a corrente", line: "{p}% pensa como tu. Pouca gente, mas da melhor." },
      { title: "Minoria com estilo", line: "{p}% contra {q}%. As melhores festas são feitas pelas minorias." },
    ],
    split: [
      { title: "Cidade dividida", line: "{p}% contra {q}%. Esta pergunta parte grupos de WhatsApp." },
      { title: "Empate técnico", line: "Quase metade-metade. Alguém vai discutir isto no after." },
    ],
    major: [
      { title: "Com a maioria", line: "{p}% escolheu o mesmo que tu. São muitos e nota-se." },
      { title: "A voz do povo", line: "{p}% concorda contigo. Hoje o povo falou." },
    ],
    crush: [
      { title: "Pensamento único", line: "{p}% pensa igual. Aqui não há debate, há unanimidade." },
      { title: "Esmagador", line: "{p}% contigo. Se querias guerra, hoje não há adversário." },
    ],
  },
}

const LOCALES: VerdictLocale[] = ["es", "ca", "en", "de", "fr", "it", "nl", "pt"]
const localeOf = (locale: string): VerdictLocale => (LOCALES.includes(locale as VerdictLocale) ? (locale as VerdictLocale) : "en")

// Número estable a partir de un texto (el id de la pregunta), para que la misma pregunta enseñe
// siempre la misma frase y no cambie al abrir otra vez.
function seedOf(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return h
}

export function verdictText(locale: string, mine: number, total: number, seed: string): VerdictText & { bucket: VerdictBucket; pct: number } {
  const bucket = verdictBucket(mine, total)
  const p = verdictPct(mine, total)
  const options = VERDICTS[localeOf(locale)][bucket]
  const pick = options[seedOf(seed) % options.length]
  const fill = (s: string) => s.replaceAll("{p}", String(p)).replaceAll("{q}", String(100 - p))
  return { bucket, pct: p, title: fill(pick.title), line: fill(pick.line) }
}

// Mood del búho según el veredicto.
export function verdictOwlMood(bucket: VerdictBucket): "happy" | "wink" | "sleepy" | "party" | "wow" {
  switch (bucket) {
    case "rare":
    case "minor":
      return "wow"
    case "split":
      return "wink"
    case "major":
      return "happy"
    case "crush":
      return "sleepy"
    default:
      return "party"
  }
}

// Texto para compartir (07/12/2026): ahora lleva la pregunta entera, para que quien lo recibe pueda votar sin
// abrir nada y le entren ganas de entrar. Sin las dos opciones (llamadas antiguas) se usa la versión corta.
export const SHARE_TEXT: Record<VerdictLocale, { picked: string; early: string; q: string }> = {
  es: { q: "¿Qué preferirías: «{a}» o «{b}»?", picked: "Yo, «{choice}», y el {p}% piensa como yo. ¿Y tú?", early: "Yo, «{choice}». ¿Y tú?" },
  ca: { q: "Què preferiries: «{a}» o «{b}»?", picked: "Jo, «{choice}», i el {p}% pensa com jo. I tu?", early: "Jo, «{choice}». I tu?" },
  en: { q: "Would you rather: «{a}» or «{b}»?", picked: "I picked «{choice}», and {p}% think like me. What about you?", early: "I picked «{choice}». What about you?" },
  de: { q: "Was wäre dir lieber: „{a}“ oder „{b}“?", picked: "Ich: „{choice}“ – und {p}% denken wie ich. Und du?", early: "Ich: „{choice}“. Und du?" },
  fr: { q: "Tu préfères : « {a} » ou « {b} » ?", picked: "Moi : « {choice} », et {p}% pensent comme moi. Et toi ?", early: "Moi : « {choice} ». Et toi ?" },
  it: { q: "Preferiresti: «{a}» o «{b}»?", picked: "Io: «{choice}», e il {p}% la pensa come me. E tu?", early: "Io: «{choice}». E tu?" },
  nl: { q: "Wat heb je liever: ‘{a}’ of ‘{b}’?", picked: "Ik: ‘{choice}’, en {p}% denkt zoals ik. En jij?", early: "Ik: ‘{choice}’. En jij?" },
  pt: { q: "O que preferias: «{a}» ou «{b}»?", picked: "Eu: «{choice}», e {p}% pensa como eu. E tu?", early: "Eu: «{choice}». E tu?" },
}

export function shareText(locale: string, choice: string, bucket: VerdictBucket, pct: number, both?: { a: string; b: string }): string {
  const tpl = SHARE_TEXT[localeOf(locale)]
  const tail = (bucket === "early" ? tpl.early : tpl.picked).replaceAll("{choice}", choice).replaceAll("{p}", String(pct))
  if (!both) return tail
  return `${tpl.q.replaceAll("{a}", both.a).replaceAll("{b}", both.b)} ${tail}`
}
