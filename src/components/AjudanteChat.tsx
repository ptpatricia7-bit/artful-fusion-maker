import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MessageCircle, Send, X } from "lucide-react";
import { perguntarAjudante } from "@/lib/ajudante.functions";
import type { AjudanteMessage } from "@/lib/ajudante";

const BOAS_VINDAS =
  "Oi! Sou a ajudante da Auriluna. Posso explicar os planos, os créditos e como usar as ferramentas. Qual é a sua dúvida?";

export function AjudanteChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AjudanteMessage[]>([
    { role: "assistant", content: BOAS_VINDAS },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const perguntar = useServerFn(perguntarAjudante);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open, loading]);

  async function send() {
    const texto = input.trim();
    if (!texto || loading) return;
    const next: AjudanteMessage[] = [...messages, { role: "user", content: texto }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const result = await perguntar({ data: { messages: next } });
      setMessages([
        ...next,
        {
          role: "assistant",
          content:
            result.texto ||
            result.erro ||
            "Não consegui responder agora. Tente novamente em alguns minutos.",
        },
      ]);
    } catch {
      setMessages([
        ...next,
        {
          role: "assistant",
          content: "Não consegui responder agora. Tente novamente em alguns minutos.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Fechar ajuda" : "Falar com a ajudante"}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg transition hover:opacity-90"
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
        {open ? "Fechar" : "Ajuda"}
      </button>

      {open && (
        <section
          aria-label="Ajudante da Auriluna"
          className="fixed bottom-20 right-5 z-50 flex h-[min(520px,70vh)] w-[min(360px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
        >
          <header className="border-b border-border px-4 py-3">
            <p className="font-display font-semibold">Ajudante da Auriluna</p>
            <p className="text-xs text-muted-foreground">
              Respostas automáticas. Nunca envie senha ou código aqui.
            </p>
          </header>
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={
                  m.role === "user"
                    ? "ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground"
                    : "w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-muted px-3 py-2 text-sm"
                }
              >
                {m.content}
              </div>
            ))}
            {loading && (
              <p className="text-sm text-muted-foreground">A ajudante está escrevendo…</p>
            )}
          </div>
          <form
            className="flex items-center gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 600))}
              placeholder="Escreva sua dúvida…"
              aria-label="Sua dúvida"
              className="min-w-0 flex-1 rounded-full border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar"
              className="rounded-full bg-primary p-2.5 text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
