import { useDispatch, useSelector } from "react-redux"
import Alert from "react-bootstrap/Alert"

import { hideNotice } from "../actions/data"
import { getNotice } from "../selectors"

export default function Notice() {
  const dispatch = useDispatch()
  const notice = useSelector(getNotice)

  return (
    <Alert variant="info" dismissible show={Boolean(notice)} onClose={() => dispatch(hideNotice())}>
      {notice}
    </Alert>
  )
}
