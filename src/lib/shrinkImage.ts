/** 사진을 긴 변 max(px)의 JPEG로 줄입니다. 브라우저가 못 여는 사진이면 null */
export async function shrinkImage(file: File, max: number, quality: number): Promise<File | null> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return null;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // 투명한 PNG가 검게 나오지 않게
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
  return blob && new File([blob], "page.jpg", { type: "image/jpeg" });
}

/** 글자를 읽을 문서 사진들을 limit(바이트) 안으로 줄입니다. PDF는 그대로 둡니다. */
export async function fitFiles(files: File[], limit: number): Promise<File[] | "unreadable" | "too-big"> {
  for (const [max, q] of [[2400, 0.82], [2000, 0.78], [1600, 0.74]]) {
    const out: File[] = [];
    for (const f of files) {
      const r = f.type === "application/pdf" ? f : await shrinkImage(f, max, q);
      if (!r) return "unreadable";
      out.push(r);
    }
    if (out.reduce((n, f) => n + f.size, 0) <= limit) return out;
  }
  return "too-big";
}
