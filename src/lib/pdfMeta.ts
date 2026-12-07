import { pdfjs } from './pdf';

export interface PdfGuess {
  title: string;
  authors: string;
  year: number;
}

const JUNK_TITLE = /untitled|microsoft word|\.dvi|\.tex$|\.pdf$|^document\d*$|^paper$|^slides?$|^title$/i;
const VENUE_YEAR =
  /(?:NeurIPS|NIPS|ICML|ICLR|CVPR|ICCV|ECCV|ACL|EMNLP|NAACL|COLING|AAAI|IJCAI|KDD|WWW|SIGIR|SIGGRAPH|CHI|UIST|ISCA|OSDI|SOSP|Proceedings|Conference|Symposium|Workshop|Journal|Transactions|©|Copyright|Published)\D{0,50}?((?:19[6-9]|20[0-4])\d)/i;

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s([,.:;])/g, '$1').trim();

function fromFileName(name: string) {
  return tidy(name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/(\d{4})\.(\d{4,5})(v\d+)?/, '')) || 'Untitled paper';
}

/**
 * Best-effort guess of title, authors and year from a PDF, so adding a paper is mostly
 * confirming. Uses the arXiv stamp, the biggest text on page 1, and the PDF's own metadata.
 */
export async function guessPdfMeta(file: File): Promise<PdfGuess> {
  const fallback: PdfGuess = { title: fromFileName(file.name), authors: '', year: new Date().getFullYear() };
  let task: ReturnType<typeof pdfjs.getDocument> | null = null;
  try {
    task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await task.promise;
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    const page = await doc.getPage(1);
    const pageHeight = page.getViewport({ scale: 1 }).height;
    const content = await page.getTextContent();
    const items = content.items.flatMap((it) =>
      'str' in it && it.str.trim()
        ? [{ str: it.str, size: Math.abs(Number(it.transform[3])) || Number(it.height) || 0, x: Number(it.transform[4]), y: Number(it.transform[5]) }]
        : [],
    );
    const fullText = tidy(items.map((i) => i.str).join(' '));

    // Year
    let year = 0;
    const arxiv = /arXiv:\s?(\d{2})(\d{2})\.\d{4,5}/i.exec(fullText);
    if (arxiv) year = 2000 + Number(arxiv[1]);
    if (!year) {
      const venue = VENUE_YEAR.exec(fullText);
      if (venue) year = Number(venue[1]);
    }
    if (!year && typeof info.CreationDate === 'string') {
      const d = /D:(\d{4})/.exec(info.CreationDate);
      if (d) year = Number(d[1]);
    }
    if (!year || year < 1900 || year > 2100) year = fallback.year;

    // Title: the largest text in the top part of page 1
    const top = items.filter((i) => i.y > pageHeight * 0.45 && i.str.trim().length > 1 && !/arxiv/i.test(i.str));
    let title = '';
    let biggest = 0;
    let titleBottom = 0;
    if (top.length) {
      biggest = Math.max(...top.map((i) => i.size));
      const lines = top
        .filter((i) => i.size >= biggest * 0.9)
        .sort((a, b) => b.y - a.y || a.x - b.x);
      title = tidy(lines.map((i) => i.str).join(' '));
      titleBottom = Math.min(...lines.map((i) => i.y));
    }
    const metaTitle = typeof info.Title === 'string' ? tidy(info.Title) : '';
    const metaOk = metaTitle.length >= 8 && !JUNK_TITLE.test(metaTitle);
    if (metaOk && (!title || title.length < 8 || title.length > 250)) title = metaTitle;
    if (!title || title.length < 6 || title.length > 300) title = metaOk ? metaTitle : fallback.title;

    const author = typeof info.Author === 'string' ? tidy(info.Author) : '';
    let authors = author.length > 3 && /\s/.test(author) ? author : '';

    // Otherwise: the first line of smaller text just under the title is usually the authors.
    if (!authors && titleBottom) {
      const below = items.filter((i) => i.y < titleBottom - 2 && i.y > titleBottom - 90 && i.size < biggest * 0.9 && !/arxiv/i.test(i.str));
      if (below.length) {
        const firstY = Math.max(...below.map((i) => i.y));
        const line = below
          .filter((i) => Math.abs(i.y - firstY) < 2)
          .sort((a, b) => a.x - b.x)
          .map((i) => i.str)
          .join(' ');
        const cleaned = tidy(line.replace(/[*†‡§¶∗]/g, '').replace(/\S+@\S+/g, '').replace(/(\p{L})\d+(?=[\s,]|$)/gu, '$1')).replace(/[,;]\s*$/, '');
        const looksLikeNames = /\p{Lu}\p{Ll}+/u.test(cleaned) && !/abstract|introduction|universit|institut|department|laborator|school of|college|\binc\b|corporation/i.test(cleaned);
        if (cleaned.length >= 4 && cleaned.length <= 240 && looksLikeNames) authors = cleaned;
      }
    }

    return { title, authors, year };
  } catch {
    return fallback;
  } finally {
    task?.destroy();
  }
}
