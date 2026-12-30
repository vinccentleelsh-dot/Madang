/** 브라우저에서 PDF를 열어요. names는 책갈피에 적힌 장 이름 */
export async function openPdf(file: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // 실행 파일은 scripts/copy-pdfjs.mjs가 public/pdfjs에 둬요
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  pdfjs.GlobalWorkerOptions.rendererSrc = "/pdfjs/pdf.renderer.min.mjs";
  const doc = await pdfjs.getDocument({
    data: file.slice(), // pdf.js가 가져가 버려서, 내려받기용 원본은 남겨 둬요
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  }).promise;
  // 도면집에 책갈피가 있으면 장 이름으로 써요
  const names = Array.from({ length: doc.numPages }, () => "");
  for (const o of (await doc.getOutline().catch(() => null)) ?? []) {
    const dest = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest;
    if (!dest) continue;
    const at = typeof dest[0] === "number" ? dest[0] : await doc.getPageIndex(dest[0]).catch(() => -1);
    if (at in names) names[at] ||= o.title;
  }
  return { doc, names: names.map((n) => n || "이름 없는 장") };
}
