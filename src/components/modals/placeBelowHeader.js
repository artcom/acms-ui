// moves a dialog below the sticky header so it does not cover the title and the buttons
export default function placeBelowHeader(modalElement) {
  const header = document.querySelector("nav.sticky-top")
  modalElement.style.paddingTop = header
    ? `${Math.ceil(header.getBoundingClientRect().bottom)}px`
    : ""
}
