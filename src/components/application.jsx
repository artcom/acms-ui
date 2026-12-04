import { useSelector } from "react-redux"
import Container from "react-bootstrap/Container"
import Body from "./body"
import Error from "./error"
import Header from "./header"
import Notice from "./notice"
import ConflictDialog from "./modals/conflictDialog"
import EntityCreationModal from "./modals/entityCreationModal"
import EntityRenamingModal from "./modals/entityRenamingModal"
import FallbackDialog from "./modals/fallbackDialog"

const Application = () => {
  const flash = useSelector((state) => state.flash)
  const isLoading = useSelector((state) => state.originalContent === null)
  return (
    <>
      {!isLoading && <Header />}
      <Container>
        {flash && <Error />}
        <Notice />
        {!isLoading && (
          <>
            <Body />
            <EntityCreationModal />
            <EntityRenamingModal />
            <ConflictDialog />
            <FallbackDialog />
          </>
        )}
      </Container>
    </>
  )
}

export default Application
