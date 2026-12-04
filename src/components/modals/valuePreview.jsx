import { useState } from "react"
import Button from "react-bootstrap/Button"

import { truncateValue } from "../../utils/valuePreview"

export default function ValuePreview({ value }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const { text, fullText, isTruncated } = truncateValue(value)

  return (
    <div>
      <pre className="mb-0" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {isExpanded ? fullText : text}
      </pre>
      {isTruncated && (
        <Button variant="link" size="sm" className="p-0" onClick={() => setIsExpanded(!isExpanded)}>
          {isExpanded ? "Show less" : "Show more"}
        </Button>
      )}
    </div>
  )
}
