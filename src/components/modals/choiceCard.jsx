import styled from "styled-components"
import { CheckCircleFill, Circle } from "react-bootstrap-icons"

import ValuePreview from "./valuePreview"

const Card = styled.div`
  height: 100%;
  padding: 0.75rem 1rem;
  border: 2px solid ${({ $selected }) => ($selected ? "#0d6efd" : "#dee2e6")};
  border-radius: 0.5rem;
  background: ${({ $selected }) => ($selected ? "#e7f1ff" : "#fff")};
  cursor: pointer;

  &:hover {
    border-color: #0d6efd;
  }

  &:focus-visible {
    outline: 3px solid rgba(13, 110, 253, 0.4);
  }
`

const Label = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #495057;
`

// one of two versions to choose from, the whole card is the button
export default function ChoiceCard({ label, value, field, selected, onSelect }) {
  return (
    <Card
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      $selected={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        // keys pressed in a player or link inside the card belong to it
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault()
          onSelect()
        }
      }}
    >
      <Label>
        {selected ? <CheckCircleFill color="#0d6efd" /> : <Circle color="#adb5bd" />}
        {label}
      </Label>
      <ValuePreview value={value} field={field} />
    </Card>
  )
}
