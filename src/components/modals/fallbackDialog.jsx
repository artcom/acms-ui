import { useDispatch, useSelector } from "react-redux"

import Alert from "react-bootstrap/Alert"
import Button from "react-bootstrap/Button"
import Modal from "react-bootstrap/Modal"
import Table from "react-bootstrap/Table"

import { cancelMerge } from "../../actions/data"
import { isBlockingReason } from "../../utils/changeReasons"
import { getMergeDialog } from "../../selectors"
import startCase from "lodash/startCase"
import ExportButtons from "./exportButtons"
import PathHeading from "./pathHeading"
import placeBelowHeader from "./placeBelowHeader"
import ValuePreview from "./valuePreview"

// the reason that stopped the save stands out, the others are muted
function Reason({ reason }) {
  return isBlockingReason(reason) ? (
    <strong>{reason}</strong>
  ) : (
    <span className="text-muted">{reason}</span>
  )
}

export default function FallbackDialog() {
  const dispatch = useDispatch()
  const mergeDialog = useSelector(getMergeDialog)
  const isVisible = mergeDialog?.type === "fallback"
  const blockingCount = (mergeDialog?.reasons ?? []).filter(isBlockingReason).length

  return (
    <Modal
      size="xl"
      scrollable
      show={isVisible}
      backdrop="static"
      keyboard={false}
      onEnter={placeBelowHeader}
      onHide={() => dispatch(cancelMerge())}
    >
      <Modal.Header closeButton>
        <Modal.Title>Your changes were not saved</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>
          These edits have no place to go any more. Nothing was saved, because of the{" "}
          {blockingCount === 1 ? "item" : "items"} marked below.{" "}
          {isVisible && mergeDialog.stored
            ? "A copy is saved in this browser."
            : "They are still on screen."}
        </p>
        {isVisible && !mergeDialog.stored && (
          <Alert variant="warning">
            We couldn&apos;t keep a backup of your edits in this browser. Save or copy them now.
          </Alert>
        )}
        {isVisible && (
          <Table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Your edit</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              {mergeDialog.changes.map(({ path, after }, index) => (
                <tr key={path.join("/")}>
                  <td>
                    <PathHeading
                      labels={mergeDialog.labels?.[index] ?? path.map((key) => startCase(key))}
                    />
                  </td>
                  <td>
                    <ValuePreview value={after} field={mergeDialog.fields?.[index]} />
                  </td>
                  <td>
                    <Reason reason={mergeDialog.reasons?.[index]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal.Body>
      <Modal.Footer>
        <ExportButtons json={isVisible ? mergeDialog.json : ""} />
        <Button variant="secondary" onClick={() => dispatch(cancelMerge())}>
          Back to editing
        </Button>
        <Button variant="info" onClick={() => window.location.reload()}>
          Discard my edits and reload
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
