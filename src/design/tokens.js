// Selected accent remains the user's preference. Each workspace tone is
// tuned separately for readable text on light/dark cards and backgrounds.
// Legacy raw colors on the login/public/admin surfaces remain untouched.
export const studentAccents = Object.freeze({
  purple: { light: "#4f46d4", dark: "#a5b4fc" },
  blue:   { light: "#1d4ed8", dark: "#93c5fd" },
  cyan:   { light: "#0e7490", dark: "#67e8f9" },
  green:  { light: "#166534", dark: "#86efac" },
  orange: { light: "#9a3412", dark: "#fdba74" },
  pink:   { light: "#be185d", dark: "#f9a8d4" },
})
export const getStudentAccent = id =>
  Object.hasOwn(studentAccents,id) ? studentAccents[id] : studentAccents.purple
