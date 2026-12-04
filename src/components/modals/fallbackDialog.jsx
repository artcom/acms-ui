import { useDispatch, useSelector } from "react-redux"

import Alert from "react-bootstrap/Alert"
import Button from "react-bootstrap/Button"
import Modal from "react-bootstrap/Modal"
import Table from "react-bootstrap/Table"

import { cancelMerge } from "../../actions/data"
import { getMergeDialog } from "../../selectors"
import { formatPath } from "../../utils/valuePreview"
import ExportButtons from "./exportButtons"
import ValuePreview from "./valuePreview"

export default function FallbackDialog() {
  const dispatch = useDispatch()
  const mergeDialog = useSelector(getMergeDialog)
  const isVisible = mergeDialog?.type === "fallback"

  return (
    <Modal
      size="xl"
      show={isVisible}
      backdrop="static"
      keyboard={false}
      onHide={() => dispatch(cancelMerge())}
    >
      <Modal.Header closeButton>
        <Modal.Title>Changes can&apos;t be merged</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Content was changed by someone else in a way that can&apos;t be merged</p>
        {isVisible && !mergeDialog.stored && (
          <Alert variant="warning">
            A copy of your changes could not be stored in this browser. Download or copy them before
            reloading.
          </Alert>
        )}
        {isVisible && (
          <Table>
            <thead>
              <tr>
                <th>Field</th>
                <th>My value</th>
              </tr>
            </thead>
            <tbody>
              {mergeDialog.changes.map(({ path, after }) => (
                <tr key={path.join("/")}>
                  <td>{formatPath(path)}</td>
                  <td>
                    <ValuePreview value={after} />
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
          Close
        </Button>
        <Button variant="info" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
