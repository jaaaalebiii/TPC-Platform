"use client";
import { useActionState, type ReactNode } from "react";
import { saveEditorial } from "@/server/editorial-action";

export function EditorialForm({
  action,
  label,
  children,
  handler = saveEditorial,
}: {
  action: string;
  label: string;
  children?: ReactNode;
  handler?: typeof saveEditorial;
}) {
  const [message, submit, pending] = useActionState(
    handler.bind(null, action),
    "",
  );
  return (
    <form className="identity" action={submit}>
      <fieldset disabled={pending}>
        {children}
        <button type="submit">{pending ? "Saving…" : label}</button>
      </fieldset>
      {message && (
        <p role={message === "Saved." ? "status" : "alert"}>{message}</p>
      )}
    </form>
  );
}
export function ReportContent({
  post,
  comment,
}: {
  post: string;
  comment?: string;
}) {
  return (
    <details>
      <summary>{comment ? "Report comment" : "Report photograph"}</summary>
      <EditorialForm action="report" label="Send report">
        <input type="hidden" name="post" value={post} />
        {comment && <input type="hidden" name="comment" value={comment} />}
        <label>
          Reason
          <textarea name="reason" required maxLength={500} />
        </label>
      </EditorialForm>
    </details>
  );
}
