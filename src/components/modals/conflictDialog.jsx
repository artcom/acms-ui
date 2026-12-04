import { useContext } from "react"
import { useDispatch, useSelector } from "react-redux"

import Button from "react-bootstrap/Button"
import Col from "react-bootstrap/Col"
import Modal from "react-bootstrap/Modal"
import Row from "react-bootstrap/Row"

import { applyMerge, cancelMerge } from "../../actions/data"
import { ApiContext } from "../../index"
import {
  getContentPath,
  getMergeDialog,
  getVersion,
  selectCanApply,
  selectConflictRows,
} from "../../selectors"
import { toExportJson } from "../../utils/unsavedChanges"
import ChoiceCard from "./choiceCard"
import ExportButtons from "./exportButtons"
import PathHeading from "./pathHeading"
import placeBelowHeader from "./placeBelowHeader"

export default function ConflictDialog() {
  const dispatch = useDispatch()
  const context = useContext(ApiContext)
  const acmsConfigPath = useSelector((state) => state.acmsConfigPath)
  const mergeDialog = useSelector(getMergeDialog)
  const rows = useSelector(selectConflictRows)
  const canApply = useSelector(selectCanApply)
  const contentPath = useSelector(getContentPath)
  const version = useSelector(getVersion)

  const isVisible = mergeDialog?.type === "conflict"
  const decided = rows.filter(({ choice }) => choice).length
  const json = isVisible
    ? toExportJson({ contentPath, version, changes: mergeDialog.pending.changes })
    : ""

  return (
    <Modal
      size="xl"
      scrollable
      show={isVisible}
      onEnter={placeBelowHeader}
      onHide={() => dispatch(cancelMerge())}
    >
      <Modal.Header closeButton>
        <Modal.Title>Someone else edited the same fields</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Pick which version to keep for each item.</p>
        {rows.map(({ index, labels, field, mine, theirs, choice }) => (
          <div key={index} className="mb-4" role="radiogroup" aria-label={labels.join(" › ")}>
            <PathHeading labels={labels} />
            <Row xs={1} md={2} className="g-3">
              {[
                ["mine", "Your version", mine],
                ["theirs", "Their version", theirs],
              ].map(([option, label, value]) => (
                <Col key={option}>
                  <ChoiceCard
                    label={label}
                    value={value}
                    field={field}
                    selected={choice === option}
                    onSelect={() =>
                      dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index, choice: option } })
                    }
                  />
                </Col>
              ))}
            </Row>
          </div>
        ))}
      </Modal.Body>
      <Modal.Footer>
        <span className="me-auto text-muted">
          {decided} of {rows.length} decided
        </span>
        <ExportButtons json={json} withCopy={false} />
        <Button variant="secondary" onClick={() => dispatch(cancelMerge())}>
          Back to editing
        </Button>
        <Button
          variant="info"
          disabled={!canApply}
          onClick={() => dispatch(applyMerge(context.acmsApi, acmsConfigPath))}
        >
          Save
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
