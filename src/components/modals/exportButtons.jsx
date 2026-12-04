import { useState } from "react"
import Button from "react-bootstrap/Button"

const COPY_LABELS = { idle: "Copy my edits", copied: "Copied", failed: "Copy failed" }

// the list in the dialog always stays visible, a failing clipboard only changes the button label
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return "copied"
  } catch {
    return "failed"
  }
}

// revoking right after the click can cancel the download in some browsers
function download(json, filename) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }))
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url))
}

export default function ExportButtons({ json, withCopy = true }) {
  const [copyState, setCopyState] = useState("idle")

  return (
    <>
      <Button variant="outline-secondary" onClick={() => download(json, "my-changes.json")}>
        Save my edits as file
      </Button>
      {withCopy && (
        <Button
          variant="outline-secondary"
          onClick={async () => setCopyState(await copyToClipboard(json))}
        >
          {COPY_LABELS[copyState]}
        </Button>
      )}
    </>
  )
}
