import { ContestList } from "@/components/ContestPages";

export const metadata = { title: "Contests" };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return <ContestList area="student" search={searchParams} />;
}
