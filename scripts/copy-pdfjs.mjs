// 도면 보기가 실행 중에 불러오는 파일(pdf.js, DWG 읽기)을 public으로 복사해요. dev·build 앞에 자동으로 돌아요.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const from = path.join(import.meta.dirname, "..", "node_modules", "pdfjs-dist");
const to = path.join(import.meta.dirname, "..", "public", "pdfjs");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const f of ["pdf.worker.min.mjs", "pdf.renderer.min.mjs"]) cpSync(path.join(from, "legacy", "build", f), path.join(to, f));
for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(path.join(from, d), path.join(to, d), { recursive: true });

// DWG 읽기(dwg-render, MIT)의 WebAssembly만 꺼내 public/cad로. 도면이 새어 나갈 길이 없도록,
// 밖에서 받는 함수(네트워크 같은 것)가 하나라도 생긴 버전이면 빌드를 멈춰요.
const dwg = path.join(import.meta.dirname, "..", "node_modules", "dwg-render");
const cad = path.join(import.meta.dirname, "..", "public", "cad");
const wasm = Buffer.from((await import(pathToFileURL(path.join(dwg, "wasm.js")).href)).default, "base64");
if (WebAssembly.Module.imports(new WebAssembly.Module(wasm)).length) throw new Error("dwg-render가 밖의 함수를 불러요. 새 버전을 확인한 뒤 쓰세요.");
rmSync(cad, { recursive: true, force: true });
mkdirSync(cad, { recursive: true });
writeFileSync(path.join(cad, "dwg.wasm"), wasm);
cpSync(path.join(dwg, "LICENSE"), path.join(cad, "LICENSE"));
