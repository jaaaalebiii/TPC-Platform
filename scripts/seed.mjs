import { identity, profile, rest } from "./synthetic.mjs";
import { database } from "./db.mjs";
const db = database();
await db.connect();
try {
  for (let i = 0; i < 3; i++) {
    const user = await identity();
    if (
      !(
        await rest("profiles", user.token, {
          ...profile(user.id),
          visibility: ["private", "campus", "public"][i],
        })
      ).ok
    )
      throw Error("Seeding failed");
    console.log("Synthetic student", user.email, user.id);
  }
} finally {
  await db.end();
}
