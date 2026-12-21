import { EventList } from "@/components/EventPages";
export const metadata = { title: "Events" };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return <EventList area="student" search={searchParams} />;
}
