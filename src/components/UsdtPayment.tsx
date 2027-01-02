import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, MessageCircle, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function UsdtPayment({ plano, preco }: { plano: string; preco: string }) {
  const [open, setOpen] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const payment = useQuery({
    queryKey: ["public-payment-settings"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("payment_settings")
        .select("usdt_wallet, usdt_network, whatsapp").eq("id", 1).maybeSingle();
      if (error) throw new Error("Não foi possível carregar o pagamento.");
      return data;
    },
  });
  const wallet = payment.data?.usdt_wallet?.trim();
  const network = payment.data?.usdt_network;
  const phone = payment.data?.whatsapp?.replace(/\D/g, "") ?? "";
  const whatsapp = phone ? `https://wa.me/${phone.length <= 11 ? `55${phone}` : phone}?text=${encodeURIComponent(`Olá! Quero pagar o plano ${plano} da Auriluna (${preco}) em USDT pela rede BEP20. Qual o valor em USDT? Vou enviar o comprovante e o e-mail da minha conta para liberar o acesso.`)}` : "";

  async function copyWallet() {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet);
      setCopyMessage("Endereço copiado.");
    } catch {
      setCopyMessage("Não foi possível copiar. Selecione o endereço abaixo e copie.");
    }
  }

  return (
    <>
      <Button variant="outline" className="mt-3 w-full" onClick={() => { setCopyMessage(""); setOpen(true); }}>
        <Wallet /> Pagar com USDT
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
          <DialogHeader>
            <DialogTitle>Pagamento em USDT — {plano}</DialogTitle>
            <DialogDescription>Plano {plano}: {preco}. Liberação manual após conferência do pagamento.</DialogDescription>
          </DialogHeader>
          {payment.isPending ? <p role="status">Carregando dados de pagamento…</p> : payment.isError ? (
            <div><p role="alert" className="text-destructive">Não foi possível carregar os dados de USDT.</p><Button variant="outline" className="mt-3" onClick={() => void payment.refetch()}>Tentar novamente</Button></div>
          ) : !wallet || network !== "BEP20" ? (
            <p role="status" className="text-muted-foreground">O recebimento em USDT ainda não está disponível. A administradora precisa salvar a carteira na rede BEP20.</p>
          ) : (
            <div className="min-w-0 space-y-4">
              <p className="font-semibold">Rede: BEP20 (BNB Smart Chain)</p>
              <label className="block text-sm">Endereço da carteira USDT
                <textarea aria-label="Endereço da carteira USDT" readOnly value={wallet} rows={3} className="mt-2 w-full resize-none rounded-md border border-border bg-muted p-3 text-sm break-all" />
              </label>
              <Button variant="outline" onClick={() => void copyWallet()}><Copy /> Copiar carteira</Button>
              {copyMessage && <p role="status" className="text-sm text-muted-foreground">{copyMessage}</p>}
              <p className="text-sm text-muted-foreground">Envie somente USDT pela rede BEP20. O preço do plano está em reais: confirme o valor em USDT antes de transferir.</p>
              {whatsapp ? (
                <Button asChild className="h-auto w-full whitespace-normal py-3 text-center"><a href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle /> Confirmar valor e enviar comprovante</a></Button>
              ) : <p className="text-sm text-muted-foreground">Confirme o valor em USDT com a administradora antes de pagar.</p>}
              <p className="text-sm text-muted-foreground">Informe o mesmo e-mail da sua conta na Auriluna ao enviar o comprovante. A transferência não libera o acesso automaticamente.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}