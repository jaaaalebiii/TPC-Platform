import { activities } from "@/fixtures/demo";
export function Programme({
  type,
}: {
  type?: (typeof activities)[number]["type"];
}) {
  const Heading = type ? "h2" : "h3";
  return (
    <>
      <p className="note">Synthetic programme · No entries or registrations</p>
      {activities
        .filter((item) => !type || type === item.type)
        .map((item) => (
          <article className="row" key={item.name}>
            <span>{item.date}</span>
            <div>
              <Heading>{item.name}</Heading>
              <p>{item.detail}</p>
            </div>
          </article>
        ))}
    </>
  );
}
