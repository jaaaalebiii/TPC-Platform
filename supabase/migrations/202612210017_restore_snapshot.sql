-- A restore can wait on a concurrent hide. Read the audit log from a fresh
-- statement snapshot after acquiring the content lock.
alter function editorial.restore_allowed(uuid) volatile;
alter function public.editorial_read(text,integer) volatile;
