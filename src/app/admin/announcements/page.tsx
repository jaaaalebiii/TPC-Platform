import { EditorialAdmin } from "@/components/EditorialAdmin";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = Math.max(
    0,
    Math.min(10000, Number.parseInt((await searchParams).page ?? "0", 10) || 0),
  );
  return <EditorialAdmin section="announcements" page={page} />;
}
