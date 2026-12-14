import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/Hero";
import { Featured } from "@/components/Gallery";
import { Programme } from "@/components/Programme";
export default function Home() {
  return (
    <>
      <Hero />
      <div className="wrap space">
        <div className="sectionTitle">
          <h2>
            Featured <em>captures</em>
          </h2>
          <Link href="/explore">
            View all <ArrowUpRight size={18} />
          </Link>
        </div>
        <Featured />
        <h2>
          Club <em>calendar</em>
        </h2>
        <Programme />
        <Link className="more" href="/about">
          About the club & committee <ArrowUpRight />
        </Link>
      </div>
    </>
  );
}
