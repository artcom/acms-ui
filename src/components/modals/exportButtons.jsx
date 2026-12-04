import Button from "react-bootstrap/Button"

// the list in the dialog always stays visible, so a failing clipboard is ignored
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // nothing to do, the user can still download the changes
  }
}

function download(json, filename) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }))
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function ExportButtons({ json }) {
  return (
    <>
      <Button variant="outline-secondary" onClick={() => download(json, "my-changes.json")}>
        Download my changes
      </Button>
      <Button variant="outline-secondary" onClick={() => copyToClipboard(json)}>
        Copy
      </Button>
    </>
  )
}
