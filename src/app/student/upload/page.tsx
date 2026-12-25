import { Preview } from "@/components/Preview";
import { UploadPhotos } from "@/components/PhotoEditor";
import { requireAccount } from "@/server/access";
import styles from "./upload.module.css";

const title = "Upload";
export const metadata = { title: title + " · Student community" };
export default async function Page() {
  const { id } = await requireAccount("student");
  return (
    <Preview area="student" title={title} live className={styles.page ?? ""}>
      <header className={styles.intro}>
        <span>THE STUDENT DARKROOM</span>
        <p>Choose your frames, add a little context, and decide who gets to see them.</p>
      </header>
      <UploadPhotos key={id} account={id} />
    </Preview>
  );
}
