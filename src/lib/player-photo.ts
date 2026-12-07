export type PhotoDraft = { blob: Blob; preview: string };

export async function encodePhotoDraft(canvas: HTMLCanvasElement, maxUploadBytes: number): Promise<PhotoDraft | null> {
  for (const quality of [0.86, 0.65, 0.45, 0.25, 0.1]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob) return null;
    if (blob.size > maxUploadBytes) continue;
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? { blob, preview: reader.result } : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  return null;
}
