const columns = [
  "platform",
  "number",
  "title",
  "url",
  "difficulty",
  "tags",
  "solved",
  "notes",
  "star",
  "saved",
  "last",
  "due",
  "attempts",
  "status",
];
export async function save(rows, format) {
  const lines = [
    columns,
    ...rows.map((q) =>
      columns.map((k) =>
        k === "tags"
          ? q.tags.join("|")
          : k === "solved"
            ? q.solved?.slice(0, 10) || ""
            : String(q[k] ?? ""),
      ),
    ),
  ];
  let bytes;
  if (format === "xlsx") {
    const { default: Excel } = await import("exceljs");
    const book = new Excel.Workbook(),
      sheet = book.addWorksheet("Smart Revision");
    sheet.addRows(lines);
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach(
      (c, i) => (c.width = [18, 10, 44, 55, 12, 35, 16, 45][i] || 14),
    );
    bytes = await book.xlsx.writeBuffer();
  } else
    bytes =
      "\ufeff" +
      lines
        .map((line) =>
          line
            .map(
              (v) =>
                '"' +
                (/^[\s]*[=+@-]/.test(v) ? "'" : "") +
                v.replaceAll('"', '""') +
                '"',
            )
            .join(","),
        )
        .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes]));
  a.download = "smart-revision." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function csv(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("Unclosed CSV quote");
  return rows;
}
export async function load(file) {
  if (file.size > 5000000) throw Error("Choose a file smaller than 5 MB.");
  let lines = [];
  if (/\.xlsx$/i.test(file.name)) {
    const { default: Excel } = await import("exceljs");
    const book = new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    book.worksheets[0].eachRow((r) =>
      lines.push(
        Array.from({ length: Math.min(r.cellCount, 30) }, (_, i) => {
          const c = r.getCell(i + 1);
          return c.value instanceof Date
            ? c.value.toISOString().slice(0, 10)
            : c.text.trim();
        }),
      ),
    );
  } else lines = csv(await file.text());
  const keys = lines.shift()?.map((k) => k.toLowerCase().trim());
  if (
    !keys?.includes("title") ||
    !keys.includes("url") ||
    !lines.length ||
    lines.length > 10000
  )
    throw Error("Use title and url headers with 1–10,000 questions.");
  return lines.map((line) =>
    Object.fromEntries(
      keys.map((k, i) => [
        k,
        ["saved", "star"].includes(k)
          ? /^(true|1|yes)$/i.test(line[i])
          : line[i] || "",
      ]),
    ),
  );
}
