import { SignIn } from "@/components/IdentityForms";
import { session } from "@/server/access";
import { redirect } from "next/navigation";
export const metadata = { title: "Sign in" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ logout?: string }>;
}) {
  if (await session()) redirect("/student");
  return (
    <div className="wrap space">
      <p className="tag">TPC · Institutional access</p>
      <h1>Sign in</h1>
      {(await searchParams).logout === "incomplete" && (
        <p role="alert">
          Signed out locally. Server revocation could not be confirmed.
        </p>
      )}
      <SignIn />
    </div>
  );
}
