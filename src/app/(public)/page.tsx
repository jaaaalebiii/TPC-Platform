import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/Hero";
import { feed } from "@/server/photo-data";
import { PostCard } from "@/components/PhotoFeed";
import { editorial, editorialPhotograph } from "@/server/editorial";
import { upcomingEvents } from "@/server/event-data";
import { EventCards } from "@/components/EventPages";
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
        <div className="sectionTitle">
          <h2>
            Featured <em>captures</em>
          </h2>
          <Link href="/explore">
            View all <ArrowUpRight size={18} />
          </Link>
        </div>
        {selections.some((item) => item.post) ? (
          <div className="prints">
            {selections.map(
              (item) =>
                item.post && (
                  <div key={item.post.id}>
                    {item.kind === "capture" && <h3>Capture of the Day</h3>}
                    <PostCard post={item.post} signedIn={false} />
                  </div>
                ),
            )}
          </div>
        ) : (
          <p className="note">No featured photographs yet.</p>
        )}
        <h2>Recent public photographs</h2>
        <div className="prints">
          {posts.slice(0, 3).map((post) => (
            <PostCard key={post.id} post={post} signedIn={false} />
          ))}
        </div>
        <h2>Announcements</h2>
        {content.announcements.slice(0, 5).map((item) => (
          <article key={item.id}>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </article>
        ))}
        <h2>Upcoming events</h2>
        {events.length ? (
          <EventCards area="public" events={events} />
        ) : (
          <p>No upcoming events currently scheduled.</p>
        )}
        <Link href="/events" className="text-link">
          View all events
        </Link>
        <h2>Published contest results</h2>
        <ul>
          {content.results.map((item) => (
            <li key={item.id}>
              <Link href={`/contests/${item.id}`}>{item.name}</Link>
            </li>
          ))}
        </ul>
        <Link className="more" href="/about">
          About the club & committee <ArrowUpRight />
        </Link>
      </div>
    </>
  );
}
