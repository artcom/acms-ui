import { useContext } from "react"
import Breadcrumb from "react-bootstrap/Breadcrumb"
import Button from "react-bootstrap/Button"
import ButtonGroup from "react-bootstrap/ButtonGroup"
import Navbar from "react-bootstrap/Navbar"

import Col from "react-bootstrap/Col"
import Row from "react-bootstrap/Row"
import Container from "react-bootstrap/Container"
import styled from "styled-components"
import { useSelector, useDispatch } from "react-redux"
import { ApiContext } from "../index"

import SearchForm from "./searchForm"
import { saveData } from "../actions/data"
import { fromPath } from "../utils/hash"
import { getPathNames, getVersion, selectTemplateId, selectAllSiblingTemplates } from "../selectors"

import { House } from "react-bootstrap-icons"

const Logo = styled.img`
  width: auto;
  padding-right: 1rem;
  max-height: 150px;
  padding-bottom: 0.5rem;
`
const LogoContainer = styled(Row)`
  justify-content: center;
  align-items: center;
`

const Title = styled(Navbar.Text)`
  margin-bottom: 0px;
  padding-bottom: 0.5rem;
`

const StyledButtonGroup = styled(ButtonGroup)`
  width: 100%;
  min-height: 3em;
  background-color: #e9ecef;
`

const SaveButton = styled(Button)`
  width: 100px;
  flex: 1 0 auto;
  border-radius: 0;
  margin-left: calc(-1 * var(--bs-border-width));
`

// A disabled button swallows hover, so the tooltip sits on the wrapper.
const SaveWrapper = styled.span`
  display: flex;
  flex: 1 0 auto;
`

const SAVE_UNAVAILABLE_REASON_ID = "save-unavailable-reason"
const SAVE_UNAVAILABLE_REASON =
  "Saving needs the Git-Commit-Hash header from acms-api (SET_CORS_HEADERS=true on another origin)"

const HomeButton = styled(Button)`
  display: flex;
  align-items: center;
`

const StyledBreadcrumb = styled(Breadcrumb)`
  width: 100%;
  margin-bottom: -16px;
`

const Template = styled.div`
  margin-left: 1em;
`

const Header = () => {
  const dispatch = useDispatch()
  const config = useSelector((state) => state.config)
  const hasChanged = useSelector((state) => state.originalContent !== state.changedContent)
  const isSaving = useSelector((state) => state.isSaving)
  const path = useSelector((state) => state.path)
  const pathNames = useSelector(getPathNames)
  const acmsConfigPath = useSelector((state) => state.acmsConfigPath)
  const context = useContext(ApiContext)
  const templateId = useSelector(selectTemplateId)
  const siblingTemplates = useSelector(selectAllSiblingTemplates)
  const version = useSelector(getVersion)

  return (
    <Navbar sticky="top" bg="light" variant="light" className={"flex-column mb-2"}>
      <Container>
        <Col>
          <LogoContainer>
            {config.logoImageUri && <Logo src={config.logoImageUri} />}
            {config.title && <Title className={"h1"}>{config.title}</Title>}
          </LogoContainer>
          <StyledButtonGroup aria-label="First group">
            <HomeButton variant="secondary" href={fromPath([])} disabled={path.length === 0}>
              <House size={20} />
            </HomeButton>
            <StyledBreadcrumb
              listProps={{
                style: {
                  minHeight: "3em",
                  alignItems: "center",
                  backgroundColor: "#e9ecef",
                  paddingLeft: "1rem",
                },
              }}
            >
              {path.map((item, i) => (
                <Breadcrumb.Item
                  key={i}
                  href={fromPath(path.slice(0, i + 1))}
                  active={i === path.length - 1}
                >
                  {pathNames[i]}
                </Breadcrumb.Item>
              ))}
              {siblingTemplates && siblingTemplates.length > 1 && (
                <Template className="text-muted" data-toggle="tooltip" title={templateId}>
                  {`(${templateId.split("/").at(-1)})`}
                </Template>
              )}
            </StyledBreadcrumb>
            <SaveWrapper title={version ? undefined : SAVE_UNAVAILABLE_REASON}>
              <SaveButton
                disabled={!hasChanged || isSaving || !version}
                aria-describedby={version ? undefined : SAVE_UNAVAILABLE_REASON_ID}
                onClick={() => dispatch(saveData(context.acmsApi, acmsConfigPath))}
              >
                {config.saveLabel}
              </SaveButton>
              {!version && (
                <span id={SAVE_UNAVAILABLE_REASON_ID} className="visually-hidden">
                  {SAVE_UNAVAILABLE_REASON}
                </span>
              )}
            </SaveWrapper>
            <SearchForm />
          </StyledButtonGroup>
        </Col>
      </Container>
    </Navbar>
  )
}
export default Header
