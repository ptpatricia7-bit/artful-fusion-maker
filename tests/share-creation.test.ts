import { afterEach, describe, expect, it, vi } from "vitest";
import { creationFile, shareCreationFile } from "../src/lib/share-creation";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Envio de criações", () => {
  it("prepara o conteúdo do arquivo com nome e formato", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("conteúdo", { headers: { "Content-Type": "image/png" } })));
    const file = await creationFile("https://example.com/art.png", "tarte-arte.png", "image/png");
    expect(file.name).toBe("tarte-arte.png");
    expect(file.type).toBe("image/png");
    expect(await file.text()).toBe("conteúdo");
  });
  it("não compartilha uma resposta de erro como arquivo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("erro", { status: 403 })));
    await expect(creationFile("https://example.com/art.png", "arte.png", "image/png")).rejects.toThrow();
  });
  it("entrega o arquivo ao menu nativo quando suportado", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { canShare: () => true, share });
    const file = new File(["vídeo"], "tarte.mp4", { type: "video/mp4" });
    expect(await shareCreationFile(file, "Vídeo")).toBe("shared");
    expect(share).toHaveBeenCalledWith({ files: [file], title: "Vídeo" });
  });
  it("cancelar o envio não baixa nem reenvia o arquivo", async () => {
    vi.stubGlobal("navigator", { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException("Cancelado", "AbortError")) });
    expect(await shareCreationFile(new File(["arte"], "arte.png"), "Arte")).toBe("cancelled");
  });
  it("baixa o arquivo quando o navegador não oferece compartilhamento", async () => {
    vi.stubGlobal("navigator", {});
    const click = vi.fn();
    const anchor = { href: "", download: "", click };
    vi.stubGlobal("document", { createElement: () => anchor });
    vi.stubGlobal("window", { setTimeout: vi.fn() });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:teste");
    expect(await shareCreationFile(new File(["áudio"], "tarte.wav"), "Áudio")).toBe("downloaded");
    expect(anchor.download).toBe("tarte.wav");
    expect(click).toHaveBeenCalledOnce();
  });
});