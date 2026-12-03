// Общий конструктор документов Word для проекта (ТЗ и инструкции)
const fs = require('fs');
const d = require('docx');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType,
  HeadingLevel, LevelFormat, PageBreak, ImageRun, Header, Footer, PageNumber, TableOfContents, BorderStyle, VerticalAlign } = d;

const FONT = 'Times New Roman';
const PAGE_W = 11906, MARG_L = 1701, MARG_R = 850; // A4, поля 30/15 мм
const CONTENT_W = PAGE_W - MARG_L - MARG_R;      // 9355 DXA

function runs(text, opts = {}) {
  // **жирный** внутри строки
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map(p => p.startsWith('**') ? new TextRun({ text: p.slice(2, -2), bold: true, font: FONT, size: opts.size || 24, color: opts.color })
    : new TextRun({ text: p, font: FONT, size: opts.size || 24, italics: opts.italics, color: opts.color, bold: opts.bold }));
}
const P = (t, o = {}) => new Paragraph({ children: runs(t, o), alignment: o.align || AlignmentType.JUSTIFIED,
  spacing: { after: o.after != null ? o.after : 120, line: 300 }, indent: o.noIndent ? undefined : { firstLine: o.firstLine != null ? o.firstLine : 567 }, keepNext: o.keepNext });
const H = (level, t) => new Paragraph({ heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][level - 1], children: [new TextRun({ text: t, font: FONT })] });
const bullets = (items, ref = 'bul') => items.map(t => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 60, line: 300 } }));
const numbered = (items, ref) => items.map(t => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 60, line: 300 } }));

const border = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
const borders = { top: border, bottom: border, left: border, right: border };
function table(head, rows, widthsPct) {
  const total = CONTENT_W;
  const w = widthsPct.map(x => Math.round(total * x / 100));
  w[w.length - 1] = total - w.slice(0, -1).reduce((a, b) => a + b, 0);
  const cell = (t, i, isHead) => new TableCell({ width: { size: w[i], type: WidthType.DXA }, borders,
    shading: isHead ? { fill: 'E7EFEA', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 }, verticalAlign: VerticalAlign.TOP,
    children: String(t).split('\n').map(line => new Paragraph({ children: runs(line, { size: 20, bold: isHead }), spacing: { after: 0, line: 260 } })) });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: w,
    rows: [new TableRow({ tableHeader: true, children: head.map((t, i) => cell(t, i, true)) }), ...rows.map(r => new TableRow({ children: r.map((t, i) => cell(t, i, false)) }))] });
}
function image(path, widthPx, caption) {
  const buf = fs.readFileSync(path);
  // размеры PNG из заголовка
  const wpx = buf.readUInt32BE(16), hpx = buf.readUInt32BE(20);
  const W = Math.min(widthPx || 600, 620), Hh = Math.round(W * hpx / wpx);
  const out = [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, keepNext: true,
    children: [new ImageRun({ type: 'png', data: buf, transformation: { width: W, height: Hh }, altText: { title: caption || 'Рисунок', description: caption || '', name: 'img' } })] })];
  if (caption) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: runs(caption, { size: 20, italics: true }) }));
  return out;
}
const note = (t) => new Paragraph({ children: runs(t, { size: 22 }), spacing: { before: 60, after: 120, line: 280 }, indent: { left: 340 },
  border: { left: { style: BorderStyle.SINGLE, size: 18, color: '16725B', space: 8 } }, shading: { fill: 'F2F7F4', type: ShadingType.CLEAR, color: 'auto' } });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
const toc = () => new TableOfContents('Содержание', { hyperlink: true, headingStyleRange: '1-3' });
const center = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: o.after || 120 }, children: runs(t, { size: o.size || 24, bold: o.bold }) });
const right = (t, o = {}) => new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: o.after || 60 }, children: runs(t, { size: o.size || 24, bold: o.bold }) });

function numberingConfig(extraRefs) {
  const cfg = [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 851, hanging: 284 } } } }] }];
  (extraRefs || []).forEach(r => cfg.push({ reference: r, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1)', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 851, hanging: 340 } } } }] }));
  return { config: cfg };
}

function build(file, { title, headerText, children, numRefs, titlePage }) {
  const doc = new Document({
    creator: 'Лаборатория Вектор', title,
    styles: {
      default: { document: { run: { font: FONT, size: 24 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 30, bold: true, color: '1B302F' }, paragraph: { spacing: { before: 360, after: 180 }, outlineLevel: 0, keepNext: true } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: '1B302F' }, paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1, keepNext: true } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 24, bold: true, italics: true, color: '1B302F' }, paragraph: { spacing: { before: 180, after: 90 }, outlineLevel: 2, keepNext: true } },
      ]
    },
    numbering: numberingConfig(numRefs),
    features: { updateFields: true },
    sections: [
      ...(titlePage ? [{ properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: 1134, bottom: 1134, left: MARG_L, right: MARG_R } } }, children: titlePage }] : []),
      { properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: 1134, bottom: 1134, left: MARG_L, right: MARG_R } } },
        headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: headerText, font: FONT, size: 18, color: '808080' })] })] }) },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 })] })] }) },
        children }
    ]
  });
  return Packer.toBuffer(doc).then(b => fs.writeFileSync(file, b));
}
module.exports = { P, H, bullets, numbered, table, image, note, pageBreak, toc, center, right, build, runs, CONTENT_W };
