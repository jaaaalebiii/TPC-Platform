import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/Hero";
import { feed } from "@/server/photo-data";
import { PostCard } from "@/components/PhotoFeed";
import { editorial, editorialPhotograph } from "@/server/editorial";
import { upcomingEvents } from "@/server/event-data";
import { EventCards } from "@/components/EventPages";
import { formatIST } from "@/time";
export default async function Home() {
  const [content, events] = await Promise.all([
    editorial("public"),
    upcomingEvents(),
  ]);
  const selections = await Promise.all(
    content.features.map(async (feature) => ({
      ...feature,
      post: await editorialPhotograph(feature.post),
    })),
  );
  const posts = (await feed({}, { publicOnly: true })).posts;
  return (
    <>
      <Hero />
      <div className="wrap space">
        {selections.some((item) => item.post) && <section className="home-section" aria-label="Featured captures">
          <div className="sectionTitle"><h2>Featured <em>captures</em></h2><Link href="/explore">View all <ArrowUpRight size={18} /></Link></div>
          <div className="prints">{selections.map((item) => item.post &&
            <div key={item.post.id}>{item.kind === "capture" && <p className="eyebrow">Capture of the Day</p>}<PostCard post={item.post} signedIn={false} /></div>)}</div>
        </section>}
        <section className="home-section" aria-label="Recent public photographs">
          <div className="sectionTitle"><h2>Recent <em>photographs</em></h2><Link href="/explore">Explore gallery <ArrowUpRight size={18} /></Link></div>
          {posts.length ? <div className="prints">{posts.slice(0, 3).map((post) => <PostCard key={post.id} post={post} signedIn={false} />)}</div>
            : <p className="note">No public photographs yet. The gallery will grow as members publish.</p>}
        </section>
        {content.announcements.length > 0 && <section className="home-section" aria-label="Announcements">
          <h2>From the <em>club</em></h2>
          <div className="home-notices">{content.announcements.slice(0, 3).map((item) => <article key={item.id}>
            <p className="eyebrow">Announcement · {formatIST(item.publish_at)}</p><h3>{item.title}</h3><p>{item.body}</p>
          </article>)}</div>
        </section>}
        {events.length > 0 && <section className="home-section" aria-label="Upcoming events">
          <div className="sectionTitle"><h2>Coming <em>up</em></h2><Link href="/events">All events <ArrowUpRight size={18} /></Link></div>
          <EventCards area="public" events={events} />
        </section>}
        {content.results.length > 0 && <section className="home-section" aria-label="Published contest results">
          <h2>Competition <em>results</em></h2>
          <div className="result-links">{content.results.map((item) => <Link key={item.id} href={`/contests/${item.id}`}>
            <span>{item.name}</span><ArrowUpRight size={18} />
          </Link>)}</div>
        </section>}
        <Link className="more" href="/about">
          About the club & committee <ArrowUpRight />
        </Link>
      </div>
    </>
  );
}
