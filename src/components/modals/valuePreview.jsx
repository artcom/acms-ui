import { useState } from "react"
import Button from "react-bootstrap/Button"
import styled from "styled-components"

import { displayValue, isCodeValue, truncateValue } from "../../utils/valuePreview"

const MEDIA_TYPES = ["image", "video", "audio", "file"]

const Image = styled.img`
  display: block;
  max-width: 100%;
  max-height: 10rem;
  object-fit: contain;
`

const Video = styled.video`
  display: block;
  max-width: 100%;
  max-height: 10rem;
`

const Audio = styled.audio`
  display: block;
  width: 100%;
`

// a click or key on a player or link must not choose the card around it
const stop = (event) => event.stopPropagation()

function Media({ type, src }) {
  const fileName = src.split("/").pop()

  switch (type) {
    case "image":
      return <Image src={src} alt={fileName} />
    case "video":
      return <Video controls src={src} onClick={stop} />
    case "audio":
      return <Audio controls src={src} onClick={stop} />
    default:
      return (
        <a href={src} target="_blank" rel="noreferrer" onClick={stop}>
          {fileName.split("-")[0]}
        </a>
      )
  }
}

// shows a value as readable text, or as the picture, player or link of a media file. Long values
// are cut with an expand toggle. `field` is the template's definition of the value, if known.
export default function ValuePreview({ value, field }) {
  const [isExpanded, setIsExpanded] = useState(false)

  if (MEDIA_TYPES.includes(field?.type) && typeof value === "string" && value !== "") {
    return <Media type={field.type} src={value} />
  }

  const shown = displayValue(value, field)
  const { text, fullText, isTruncated } = truncateValue(shown)

  return (
    <div>
      <div
        className={isCodeValue(shown) ? "font-monospace" : undefined}
        style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
      >
        {isExpanded ? fullText : text}
      </div>
      {isTruncated && (
        <Button
          variant="link"
          size="sm"
          className="p-0"
          onClick={(event) => {
            // inside a choice card, a click on the toggle must not choose the card
            event.stopPropagation()
            setIsExpanded(!isExpanded)
          }}
        >
          {isExpanded ? "Show less" : "Show more"}
        </Button>
      )}
    </div>
  )
}
