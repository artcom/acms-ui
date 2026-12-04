import { isBoolean, isNumber, isString } from "lodash"
import startCase from "lodash/startCase"

// the options of an enum field as the page lists them: a given name, else the value in words
export function enumOptions(values) {
  return values.map(({ value, name }, index) => {
    if (name) {
      return { value, name }
    }

    if (isString(value)) {
      return { value, name: startCase(value) }
    }

    if (isNumber(value) || isBoolean(value)) {
      return { value, name: value.toString() }
    }

    return { value, name: index.toString() }
  })
}
