type Read = { pdf: Uint8Array<ArrayBuffer>; /** 장마다 PDF의 1pt가 도면에서 얼마인지 */ units: number[] };

export const dwgToPdf = async (file: Uint8Array) => (await readDwg(file)).pdf;

/** DWG를 이 기기 안에서 PDF로 바꿔요. 바꿀 수 없는 파일이면 던져요. */
export async function readDwg(file: Uint8Array): Promise<Read> {
  const res = await fetch("/cad/dwg.wasm");
  if (!res.ok) throw new Error("dwg reader missing");
  const wasm = await res.arrayBuffer();
  const worker = new Worker(new URL("./cad.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((done, fail) => {
      worker.onmessage = (e: MessageEvent<Read | { error: string }>) => ("pdf" in e.data ? done(e.data) : fail(new Error(e.data.error)));
      worker.onerror = (e) => fail(new Error(e.message || "worker failed"));
      worker.postMessage({ wasm, file }, [wasm]);
    });
  } finally {
    worker.terminate(); // 읽는 데 쓴 메모리를 돌려줘요
  }
}
