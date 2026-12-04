import { useEffect } from "react"
import { useDispatch, useSelector } from "react-redux"
import Alert from "react-bootstrap/Alert"

import { hideNotice } from "../actions/data"
import { getNotice } from "../selectors"

const NOTICE_DURATION_MS = 6000

export default function Notice() {
  const dispatch = useDispatch()
  const notice = useSelector(getNotice)

  // the notice closes by itself after a few seconds
  useEffect(() => {
    if (!notice) {
      return undefined
    }
    const timer = setTimeout(() => dispatch(hideNotice()), NOTICE_DURATION_MS)
    return () => clearTimeout(timer)
  }, [notice, dispatch])

  return (
    <Alert variant="info" dismissible show={Boolean(notice)} onClose={() => dispatch(hideNotice())}>
      {notice}
    </Alert>
  )
}
