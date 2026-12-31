// Pembuat file Excel bergaya (header berwarna, lebar kolom otomatis, filter, siap cetak).
const COLORS = {
  brand: 'FF0F766E',
  brandDark: 'FF0D2B27',
  brandSoft: 'FFE6F4F1',
  zebra: 'FFF8FAFA',
  border: 'FFD4D4D8',
  white: 'FFFFFFFF',
  text: 'FF18181B',
  muted: 'FF71717A',
  link: 'FF0563C1',
};

const STATUS_STYLES = [
  { match: /^(disetujui|sesuai|seimbang)/i, fill: 'FFDCFCE7', font: 'FF166534' },
  { match: /^menunggu/i, fill: 'FFFEF3C7', font: 'FF92400E' },
  { match: /^(revisi|terlambat|tidak sesuai|periksa)/i, fill: 'FFFEE2E2', font: 'FF991B1B' },
  { match: /^(belum|draft)/i, fill: 'FFF4F4F5', font: 'FF52525B' },
];

const FONT = 'Calibri';
const thin = { style: 'thin', color: { argb: COLORS.border } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function cellText(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' && 'text' in value ? String(value.text) : String(value);
}

function toCellValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && 'text' in value) {
    return /^https?:\/\//i.test(value.hyperlink || '') ? value : cellText(value);
  }
  return value;
}

function longestLine(text) {
  return text.split('\n').reduce((max, line) => Math.max(max, line.length), 0);
}

function safeSheetName(name, used) {
  const base = (name || 'Data').replace(/[\\/*?:[\]]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Data';
  let result = base;
  for (let i = 2; used.has(result.toLowerCase()); i++) result = `${base.slice(0, 27)} (${i})`;
  used.add(result.toLowerCase());
  return result;
}

/**
 * sheet: {
 *   name, title, meta: [[label, nilai]], rows: [{ kolom: nilai }],
 *   statusColumns: kolom yang diwarnai sesuai status,
 *   centerColumns: kolom rata tengah,
 *   numFmt: { kolom: format angka Excel },
 *   boldRows: (row) => boolean, untuk baris total
 * }
 * Nilai sel boleh berupa { text, hyperlink }.
 */
function addStyledSheet(wb, sheet, usedNames) {
  const { name, title, meta = [], statusColumns = [], centerColumns = [], numFmt = {}, boldRows } = sheet;
  const rows = sheet.rows || [];
  const columns = rows.length ? Object.keys(rows[0]) : ['Keterangan'];
  const colCount = columns.length;

  const ws = wb.addWorksheet(safeSheetName(name || title, usedNames), {
    pageSetup: {
      paperSize: 9,
      orientation: colCount > 5 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: '&L&8SILINK - PT PLN (Persero)&R&8Halaman &P dari &N' },
  });

  // Lebar kolom mengikuti isi, teks panjang dibungkus ke baris berikutnya
  const widths = columns.map((col) => {
    const longest = rows.reduce((max, row) => Math.max(max, longestLine(cellText(row[col]))), col.length + 4);
    return Math.min(48, Math.max(8, longest + 2));
  });
  // Tabel sempit tetap memberi ruang untuk judul dan informasi laporan
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);
  if (totalWidth < 64) widths[colCount - 1] += 64 - totalWidth;
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  const addBanner = (text, style, height) => {
    const row = ws.addRow([text]);
    row.height = height;
    if (colCount > 1) ws.mergeCells(row.number, 1, row.number, colCount);
    Object.assign(row.getCell(1), style);
  };

  addBanner(
    title || name || 'Data',
    {
      font: { name: FONT, size: 15, bold: true, color: { argb: COLORS.white } },
      fill: solid(COLORS.brandDark),
      alignment: { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true },
    },
    32
  );

  const printedAt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
  [['Instansi', 'PT PLN (Persero)'], ...meta, ['Dicetak pada', printedAt]].forEach(([label, value]) => {
    addBanner(
      {
        richText: [
          { text: `${label}: `, font: { name: FONT, size: 10, bold: true, color: { argb: COLORS.muted } } },
          { text: cellText(value) || '-', font: { name: FONT, size: 10, color: { argb: COLORS.text } } },
        ],
      },
      { fill: solid(COLORS.brandSoft), alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } },
      17
    );
  });
  ws.addRow([]).height = 8;

  const headerRow = ws.addRow(columns);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = { name: FONT, size: 11, bold: true, color: { argb: COLORS.white } };
    cell.fill = solid(COLORS.brand);
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDER;
  });

  const dataRows = rows.length ? rows : [{ Keterangan: 'Tidak ada data' }];
  dataRows.forEach((rowData, rowIndex) => {
    const row = ws.addRow(columns.map((col) => toCellValue(rowData[col])));
    const isBold = Boolean(boldRows?.(rowData));
    let lines = 1;

    columns.forEach((col, i) => {
      const cell = row.getCell(i + 1);
      const text = cellText(rowData[col]);
      const isNumber = typeof rowData[col] === 'number';
      const isLink = Boolean(cell.hyperlink);
      const status = statusColumns.includes(col) ? STATUS_STYLES.find((s) => s.match.test(text)) : null;
      const background = status?.fill || (isBold ? COLORS.brandSoft : rowIndex % 2 ? COLORS.zebra : null);

      cell.font = {
        name: FONT,
        size: 10,
        bold: isBold || Boolean(status),
        underline: isLink,
        color: { argb: status?.font || (isLink ? COLORS.link : COLORS.text) },
      };
      if (background) cell.fill = solid(background);
      cell.border = BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: status || centerColumns.includes(col) || text === '-' ? 'center' : isNumber ? 'right' : 'left',
        wrapText: true,
      };
      if (isNumber && numFmt[col]) cell.numFmt = numFmt[col];

      const needed = text
        .split('\n')
        .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / (widths[i] - 2))), 0);
      lines = Math.max(lines, needed);
    });
    row.height = Math.min(400, Math.max(20, lines * 14 + 6));
  });

  ws.views = [{ state: 'frozen', ySplit: headerRow.number, showGridLines: false }];
  ws.pageSetup.printTitlesRow = `${headerRow.number}:${headerRow.number}`;
  if (rows.length) {
    ws.autoFilter = {
      from: { row: headerRow.number, column: 1 },
      to: { row: headerRow.number + rows.length, column: colCount },
    };
  }
}

export async function buildWorkbookBuffer(sheets) {
  // Dimuat saat diperlukan saja agar halaman tetap ringan
  const module = await import('exceljs');
  const ExcelJS = module.default || module;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SILINK';
  wb.created = new Date();
  const usedNames = new Set();
  sheets.forEach((sheet) => addStyledSheet(wb, sheet, usedNames));
  return wb.xlsx.writeBuffer();
}

export async function exportSheetsToExcel(filename, sheets) {
  const buffer = await buildWorkbookBuffer(sheets);
  const url = URL.createObjectURL(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRowsToExcel(filename, sheetName, rows, options = {}) {
  return exportSheetsToExcel(filename, [{ name: sheetName, rows, ...options }]);
}
