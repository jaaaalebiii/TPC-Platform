"use client";
import { useActionState, useState } from "react";
import { changeMember, login, saveProfile, moderateAvatar } from "@/server/actions";
import { titles, type Member, type Profile } from "@/identity";

export function SignIn() {
  const [key, reset] = useState(0);
  return <LoginForm key={key} reset={() => reset(key + 1)} />;
}
function LoginForm({ reset }: { reset: () => void }) {
  const [state, action, pending] = useActionState(login, {
    email: "",
    message: "",
    error: false,
  });
  return (
    <form className="identity" action={action} aria-busy={pending}>
      {state.email ? (
        <>
          <p>
            Enter the six-digit code for <strong>{state.email}</strong>.
          </p>
          <input name="email" type="hidden" value={state.email} />
          <label>
            Verification code
            <input
              type="text"
              autoComplete="one-time-code"
              name="code"
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]{6}"
              required
            />
          </label>
          <button
            disabled={pending}
            className="cta"
            name="intent"
            value="verify"
          >
            Verify code
          </button>
          <div className="flex flex-wrap gap-4">
            <button
              disabled={pending}
              name="intent"
              value="resend"
              formNoValidate
            >
              Resend code
            </button>
            <button type="button" disabled={pending} onClick={reset}>
              Change email
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Use your @sitpune.edu.in email to sign in or register. Local testing
            uses synthetic addresses and Mailpit only.
          </p>
          <label>
            Institutional email
            <input
              name="email"
              type="email"
              autoComplete="email"
              maxLength={80}
              required
            />
          </label>
          <button disabled={pending} name="intent" value="send" className="cta">
            Send code
          </button>
        </>
      )}
      <p role={state.error ? "alert" : "status"}>
        {pending ? "Contacting the sign-in service…" : state.message}
      </p>
    </form>
  );
}

export function ProfileForm({
  profile,
  showHeading = true,
  className,
}: {
  profile: Profile | null;
  showHeading?: boolean;
  className?: string | undefined;
}) {
  const [message, save, pending] = useActionState(saveProfile, "");
  const [fields, setFields] = useState(
    profile ?? {
      username: "",
      display_name: "",
      bio: "",
      interests: "",
      instagram: "",
      website: "",
      visibility: "private",
    },
  );
  function bind(name: keyof Profile) {
    return {
      name,
      value: fields[name],
      onChange: (
        event: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => setFields({ ...fields, [name]: event.target.value }),
    };
  }
  return (
    <form className={`identity ${className ?? ""}`} action={save} aria-busy={pending}>
      {showHeading && (profile ? <h2>Edit profile</h2> : <h1>Create your profile</h1>)}
      <fieldset>
        <legend>Personal details</legend>
      <label>
        Username
        <input
          required
          autoComplete="username"
          minLength={3}
          maxLength={30}
          {...bind("username")}
        />
        <small>
          3–30 letters, numbers or underscores. Start with a letter.
        </small>
      </label>
      <label>
        Display name
        <input required maxLength={80} {...bind("display_name")} />
      </label>
      <label>
        Biography
        <textarea maxLength={500} rows={4} {...bind("bio")} />
      </label>
      <label>
        Photography interests
        <input
          maxLength={200}
          placeholder="Street, landscape, portrait"
          {...bind("interests")}
        />
      </label>
      </fieldset>
      <fieldset>
        <legend>Links</legend>
      <label>
        Instagram handle
        <input maxLength={31} {...bind("instagram")} />
      </label>
      <label>
        Social or portfolio URL
        <input
          type="url"
          maxLength={300}
          placeholder="https://example.org/gallery"
          {...bind("website")}
        />
      </label>
      </fieldset>
      <fieldset>
        <legend>Privacy</legend>
      <label>
        Who can see your profile?
        <select {...bind("visibility")}>
          <option value="private">Only me</option>
          <option value="campus">Verified members</option>
          <option value="public">Anyone with the link</option>
        </select>
        <small>
          Includes your name, bio, interests and links. Your institutional email
          stays out of your profile.
        </small>
      </label>
      </fieldset>
      <button disabled={pending} className="cta">
        {pending ? "Saving…" : profile ? "Save profile" : "Create profile"}
      </button>
      <p role={message && message !== "Profile saved." ? "alert" : "status"}>
        {message}
      </p>
    </form>
  );
}

export function MemberForm({
  member,
  self,
}: {
  member: Member;
  self: boolean;
}) {
  const [message, save, pending] = useActionState(changeMember, "");
  return (
    <form
      className="member identity"
      action={save}
      aria-label={member.email}
      aria-busy={pending}
    >
      <h2>
        {member.email}
        {self ? " (you)" : ""}
      </h2>
      <input type="hidden" name="target" value={member.id} />
      <input type="hidden" name="title" value={member.title} />
      <input type="hidden" name="status" value={member.status} />
      <label>
        Role
        <select name="newTitle" defaultValue={member.title}>
          {titles
            .filter(
              (role) => !self || role === member.title || role === "student",
            )
            .map((role) => (
              <option value={role} key={role}>
                {role.charAt(0).toUpperCase() + role.slice(1)}
              </option>
            ))}
        </select>
      </label>
      <label>
        Account status
        <select name="newStatus" defaultValue={member.status}>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </label>
      <label className="confirm">
        <input type="checkbox" name="confirm" required />
        Confirm change for this member
      </label>
      <button disabled={pending} className="cta">
        {pending ? "Updating…" : "Update member"}
      </button>
      <span role={message === "Membership updated." ? "status" : "alert"}>
        {message}
      </span>
    </form>
  );
}

export function AvatarModeration({ member }: { member: Member }) {
  const [message, save, pending] = useActionState(moderateAvatar, "");
  if (!member.avatar_present) return null;
  return <form className="identity avatar-moderation" action={save} aria-busy={pending}>
    <h3>Profile picture · {member.avatar_hidden ? "Hidden" : "Visible to permitted viewers"}</h3>
    <input type="hidden" name="member" value={member.id} />
    <input type="hidden" name="hidden" value={member.avatar_hidden ? "false" : "true"} />
    <label>Moderation reason<input name="reason" required maxLength={500} /></label>
    <button type="submit" disabled={pending}>{member.avatar_hidden ? "Restore profile picture" : "Hide profile picture"}</button>
    <p role={message.includes(".") && !message.startsWith("Could not") ? "status" : "alert"}>{message}</p>
  </form>;
}
