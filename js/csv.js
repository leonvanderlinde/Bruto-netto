export function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const delimiter = getDelimiter(source);

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);
  if (rows.length === 0) return [];

  const headers = rows.shift();
  return rows.map((cells) =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
  );
}

function getDelimiter(text) {
  let commas = 0;
  let semicolons = 0;
  let quoted = false;

  for (let index = 0; index < text.length && text[index] !== "\n" && text[index] !== "\r"; index += 1) {
    if (text[index] === '"' && text[index + 1] === '"') {
      index += 1;
    } else if (text[index] === '"') {
      quoted = !quoted;
    } else if (!quoted && text[index] === ",") {
      commas += 1;
    } else if (!quoted && text[index] === ";") {
      semicolons += 1;
    }
  }

  return semicolons > commas ? ";" : ",";
}
