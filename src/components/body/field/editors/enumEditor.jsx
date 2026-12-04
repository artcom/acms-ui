import { isEqual } from "lodash"
import { enumOptions } from "../../../../utils/enumOptions"
import { StyledFormSelect } from "./styledForms"

export default function EnumEditor({ field, onChange }) {
  const values = enumOptions(field.values)

  return (
    <StyledFormSelect
      value={values.findIndex((element) => isEqual(field.value, element.value))}
      onChange={(event) => onChange(values[event.target.value].value)}
    >
      {values.map(({ name }, index) => (
        <option key={index} value={index}>
          {name}
        </option>
      ))}
    </StyledFormSelect>
  )
}
