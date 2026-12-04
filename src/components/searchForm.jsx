import { useEffect, useState, useRef } from "react"
import Button from "react-bootstrap/Button"
import { InputGroup, Form } from "react-bootstrap"

import { useDispatch, useSelector } from "react-redux"

import styled from "styled-components"
import { StyledFormControl } from "./body/field/editors/styledForms"

import { searchData } from "../actions/data"
import { getSearch } from "../selectors"

import { Search, XLg } from "react-bootstrap-icons"

const SEARCH_DEBOUNCE_MS = 300

const SearchButton = styled(Button)`
  padding: 10px 15px;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
`

const StyledForm = styled(Form)`
  display: flex;
  justify-content: center;
  margin-left: 1em;
`

const SearchForm = () => {
  const dispatch = useDispatch()
  const inputField = useRef()
  const search = useSelector(getSearch)
  const [show, setShow] = useState(false)
  const [value, setValue] = useState(search)

  useEffect(() => {
    const timeoutId = setTimeout(() => dispatch(searchData(value)), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timeoutId)
  }, [dispatch, value])

  useEffect(() => {
    show && inputField.current.focus()
  }, [show, inputField])

  const toggleSearch = () => {
    if (show) {
      setValue("")
      dispatch(searchData(""))
    }
    setShow(!show)
  }

  const handleOnChange = (event) => {
    setValue(event.target.value)
  }

  return (
    <StyledForm
      onSubmit={(e) => {
        e.preventDefault()
      }}
    >
      <InputGroup>
        {show && (
          <StyledFormControl
            ref={inputField}
            type="search"
            placeholder="Search..."
            aria-label="Search"
            value={value}
            onChange={handleOnChange}
          />
        )}
        <SearchButton
          variant="secondary"
          title={!show ? "Open Search" : "Close Search"}
          onClick={toggleSearch}
        >
          {show ? <XLg /> : <Search />}
        </SearchButton>
      </InputGroup>
    </StyledForm>
  )
}

export default SearchForm
