import { EventDetail } from "@/components/EventPages";
export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  return <EventDetail area="student" params={params} search={searchParams} />;
}
