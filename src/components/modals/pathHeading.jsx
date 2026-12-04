// the label of an item: the places it sits in (muted) above its own name
export default function PathHeading({ labels }) {
  const parents = labels.slice(0, -1)

  return (
    <div className="mb-2">
      {parents.length > 0 && <div className="text-muted small">{parents.join(" › ")}</div>}
      <div className="fw-semibold">{labels.at(-1)}</div>
    </div>
  )
}
