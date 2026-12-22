-- Emergency stop. Keeps memberships and history intact.
revoke execute on function public.cs_console_v1(uuid,uuid,text,jsonb) from service_role;
-- Restore only after review using GRANT EXECUTE ON FUNCTION public.cs_console_v1(uuid,uuid,text,jsonb) TO service_role;
