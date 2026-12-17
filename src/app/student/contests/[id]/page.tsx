import { ContestDetail } from "@/components/ContestPages";
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ContestDetail area="student" params={params} />;
}
