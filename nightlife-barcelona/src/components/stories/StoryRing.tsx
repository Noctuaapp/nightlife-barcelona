// Anillo de color de las historias (28/11/2026): el mismo en la portada, la ficha y /mi-club.
// 04/12/2026: gris cuando ya has visto todas las historias de ese local (como en Instagram).
export default function StoryRing({ image, name, size = 64, seen = false }: { image: string | null; name: string; size?: number; seen?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full p-[2.5px] ${seen ? "bg-white/25" : "bg-[conic-gradient(from_210deg,#ff4fa3,#ff9a3c,#ffd24a,#7c5cff,#ff4fa3)]"}`}
      style={{ width: size, height: size }}
    >
      <span className="block h-full w-full overflow-hidden rounded-full border-2 border-night bg-surface">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-brand/40 text-sm font-bold text-white">{name.slice(0, 1)}</span>
        )}
      </span>
    </span>
  )
}
