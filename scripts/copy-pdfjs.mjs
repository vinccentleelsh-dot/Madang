// 도면 보기(pdf.js)가 실행 중에 불러오는 파일을 public/pdfjs로 복사해요. dev·build 앞에 자동으로 돌아요.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const from = path.join(import.meta.dirname, "..", "node_modules", "pdfjs-dist");
const to = path.join(import.meta.dirname, "..", "public", "pdfjs");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const f of ["pdf.worker.min.mjs", "pdf.renderer.min.mjs"]) cpSync(path.join(from, "legacy", "build", f), path.join(to, f));
for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(path.join(from, d), path.join(to, d), { recursive: true });
