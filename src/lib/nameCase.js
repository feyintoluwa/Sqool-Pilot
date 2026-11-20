/**
 * Names (schools, people, previous schools) are collected and shown in
 * capitals across Sqool Pilot, whatever case the person typed them in.
 */
export function upperName(value) {
  return typeof value === "string" ? value.toUpperCase() : value ?? "";
}