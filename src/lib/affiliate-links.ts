import { supabase } from "@/integrations/supabase/client";

export function validateAffiliateLink(title: string, url: string) {
  if (!title.trim() || title.trim().length > 120) throw new Error("Informe o nome do produto (até 120 caracteres).");
  let parsed: URL;
  try { parsed = new URL(url.trim()); } catch { throw new Error("Informe um link de compra válido, começando com https://."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || url.trim().length > 500) {
    throw new Error("Informe um link de compra válido, começando com https://.");
  }
  return { title: title.trim(), url: url.trim() };
}

export const affiliateLinksQuery = {
  queryKey: ["featured-affiliate-links"],
  queryFn: async () => {
    const { data, error } = await supabase.from("featured_affiliate_links").select("id,title,url,position").order("position").order("created_at");
    if (error) throw new Error("Não foi possível carregar os produtos.");
    return data;
  },
};