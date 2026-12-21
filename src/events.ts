export { formatIST as eventDate } from "./time";
export function csvCell(value: unknown) {
  let text = String(value ?? "");
  // Formula triggers can be preceded by invisible whitespace or controls.
  if (/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
