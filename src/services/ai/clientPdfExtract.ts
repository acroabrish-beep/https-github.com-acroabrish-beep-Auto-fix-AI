/**
 * Client-side PDF text extraction for the Instructor Exercise Studio.
 *
 * PDF.js is loaded lazily (and its worker is emitted as a Vite asset) so the
 * main workshop bundle stays lean and extraction works in static deployments
 * such as Vercel, where the Express PDF endpoint is not available.
 */
export async function extractPdfTextFromFile(file: File): Promise<string> {
  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const document = await loadingTask.promise;

  const pages: string[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      if (pageText.trim()) pages.push(pageText.trim());
    }
  } finally {
    await loadingTask.destroy();
  }

  return pages
    .join('\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
