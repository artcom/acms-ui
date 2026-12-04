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
    <Modal size="xl" show={isVisible} onHide={() => dispatch(cancelMerge())}>
      <Modal.Header closeButton>
        <Modal.Title>Conflicting changes</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Someone else changed these fields too. Choose which value to keep for each one.</p>
        <Table>
          <thead>
            <tr>
              <th>Field</th>
              <th>My value</th>
              <th>Server value</th>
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
                      label={option === "mine" ? "Mine" : "Server"}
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
        <ExportButtons json={json} />
        <Button variant="secondary" onClick={() => dispatch(cancelMerge())}>
          Cancel
        </Button>
        <Button
          variant="info"
          disabled={!canApply}
          onClick={() => dispatch(applyMerge(context.acmsApi, acmsConfigPath))}
        >
          Apply
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
