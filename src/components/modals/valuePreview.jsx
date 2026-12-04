import { useState } from "react"
import Button from "react-bootstrap/Button"

import { isCodeValue, truncateValue } from "../../utils/valuePreview"

// shows a value as readable text, long values are cut with an expand toggle
export default function ValuePreview({ value }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const { text, fullText, isTruncated } = truncateValue(value)

  return (
    <div>
      <div
        className={isCodeValue(value) ? "font-monospace" : undefined}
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
