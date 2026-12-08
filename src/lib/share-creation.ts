export async function creationFile(url: string, filename: string, fallbackType: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Não foi possível preparar o arquivo.");
  const blob = await response.blob();
  if (!blob.size) throw new Error("O arquivo está vazio.");
  return new File([blob], filename, { type: blob.type || fallbackType });
}

export async function shareCreationFile(file: File, title: string): Promise<"shared" | "downloaded" | "cancelled"> {
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}