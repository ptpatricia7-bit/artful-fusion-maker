import { supabaseAdmin } from "@/integrations/supabase/client.server";

const ROW_ID = 1;

function displayMessage(message: string) {
  return message === "Not enough credits"
    ? "Not enough credits — Os créditos de inteligência artificial acabaram. Adicione créditos para continuar."
    : message;
}

export async function pausedAiMessage(): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("ai_gateway_control")
    .select("paused_message")
    .eq("id", ROW_ID)
    .maybeSingle();
  if (error)
    throw new Error("Não foi possível verificar a disponibilidade da inteligência artificial.");
  return data?.paused_message ? displayMessage(data.paused_message) : null;
}
