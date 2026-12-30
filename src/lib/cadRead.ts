/** DWG를 이 기기 안에서 PDF로 바꿔요. 바꿀 수 없는 파일이면 던져요. */
export async function dwgToPdf(file: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch("/cad/dwg.wasm");
  if (!res.ok) throw new Error("dwg reader missing");
  const wasm = await res.arrayBuffer();
  const worker = new Worker(new URL("./cad.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((done, fail) => {
      worker.onmessage = (e: MessageEvent<{ pdf?: Uint8Array<ArrayBuffer>; error?: string }>) => (e.data.pdf ? done(e.data.pdf) : fail(new Error(e.data.error)));
      worker.onerror = (e) => fail(new Error(e.message || "worker failed"));
      worker.postMessage({ wasm, file }, [wasm]);
    });
  } finally {
    worker.terminate(); // 읽는 데 쓴 메모리를 돌려줘요
  }
}
