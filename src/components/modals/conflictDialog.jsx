import { useContext } from "react"
import { useDispatch, useSelector } from "react-redux"

import Button from "react-bootstrap/Button"
import Form from "react-bootstrap/Form"
import Modal from "react-bootstrap/Modal"
import Table from "react-bootstrap/Table"

import { applyMerge, cancelMerge } from "../../actions/data"
import { ApiContext } from "../../index"
import {
  getContentPath,
  getMergeDialog,
  getVersion,
  selectCanApply,
  selectConflictRows,
} from "../../selectors"
import { formatPath } from "../../utils/valuePreview"
import { toExportJson } from "../../utils/unsavedChanges"
import ExportButtons from "./exportButtons"
import placeBelowHeader from "./placeBelowHeader"
import ValuePreview from "./valuePreview"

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
  const json = isVisible
    ? toExportJson({ contentPath, version, changes: mergeDialog.pending.changes })
    : ""

  return (
    <Modal
      size="xl"
      show={isVisible}
      onEnter={placeBelowHeader}
      onHide={() => dispatch(cancelMerge())}
    >
      <Modal.Header closeButton>
        <Modal.Title>Someone else edited the same thing</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Pick which version to keep for each item.</p>
        <Table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Yours</th>
              <th>Theirs</th>
              <th>Keep</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ index, path, mine, theirs, choice }) => (
              <tr key={index}>
                <td>{formatPath(path)}</td>
                <td>
                  <ValuePreview value={mine} />
                </td>
                <td>
                  <ValuePreview value={theirs} />
                </td>
                <td>
                  {["mine", "theirs"].map((option) => (
                    <Form.Check
                      key={option}
                      type="radio"
                      name={`conflict-${index}`}
                      label={option === "mine" ? "Yours" : "Theirs"}
                      checked={choice === option}
                      onChange={() =>
                        dispatch({
                          type: "SET_CONFLICT_CHOICE",
                          payload: { index, choice: option },
                        })
                      }
                    />
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Modal.Body>
      <Modal.Footer>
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
