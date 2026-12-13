import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const url = process.env['SUPABASE_DB_URL'];
if (!url) throw new Error("Database test connection unavailable");
const sql = postgres(url, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("Privacidade dos vídeos animados", () => {
  it("permite consulta autenticada, mas não permite consulta anônima", async () => {
    const [row] = await sql`select has_table_privilege('authenticated','public.video_motion_jobs','SELECT') as owner_read, has_table_privilege('anon','public.video_motion_jobs','SELECT') as public_read`;
    expect(row?.['owner_read']).toBe(true);
    expect(row?.['public_read']).toBe(false);
  });
  it("impede o navegador de registrar ou alterar pedidos de geração", async () => {
    const [row] = await sql`select has_table_privilege('authenticated','public.video_motion_jobs','INSERT') as browser_insert, has_table_privilege('authenticated','public.video_motion_jobs','UPDATE') as browser_update, has_table_privilege('authenticated','public.video_motion_jobs','DELETE') as browser_delete`;
    expect(row?.['browser_insert']).toBe(false);
    expect(row?.['browser_update']).toBe(false);
    expect(row?.['browser_delete']).toBe(false);
  });
  it("aplica segurança por proprietário aos pedidos", async () => {
    const [row] = await sql`select relrowsecurity from pg_class where oid='public.video_motion_jobs'::regclass`;
    expect(row?.['relrowsecurity']).toBe(true);
    const policies = await sql`select cmd, qual from pg_policies where schemaname='public' and tablename='video_motion_jobs'`;
    expect(policies).toHaveLength(1);
    expect(policies[0]?.['cmd']).toBe("SELECT");
    expect(policies[0]?.['qual']).toContain("user_id");
    expect(policies[0]?.['qual']).toContain("auth.uid()");
  });
  it("não expõe arquivos em um armazenamento público", async () => {
    const [row] = await sql`select public from storage.buckets where id='motion-videos'`;
    expect(row?.['public']).toBe(false);
  });
});