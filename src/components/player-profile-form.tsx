"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { savePlayerProfile } from "@/app/profile/actions";
import { playerHands, playerSkills, type PlayerProfile } from "@/lib/player";
import styles from "./player.module.css";

async function preparePhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size, 0, 0, 320, 320);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PlayerProfileForm({ profile }: { profile: PlayerProfile }) {
  const photoInput = useRef<HTMLInputElement>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const disabled = !ready || pending;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const fields = new FormData(event.currentTarget);
    const file = photoInput.current?.files?.[0];
    setFeedback(undefined);
    startTransition(async () => {
      if (file) {
        const photo = await preparePhoto(file);
        if (!photo) {
          setFeedback({ text: "We couldn’t open that photo. Try a JPEG, PNG, or WebP image.", error: true });
          return;
        }
        fields.set("photo", photo, "profile-photo");
      }
      try {
        const result = await savePlayerProfile(fields);
        if (result.error) {
          setFeedback({ text: result.error, error: true });
          return;
        }
        if (photoInput.current) photoInput.current.value = "";
        setRemovePhoto(false);
        setFeedback({ text: "Profile saved." });
      } catch {
        setFeedback({ text: "We couldn’t save your profile. Please try again.", error: true });
      }
    });
  }

  return (
    <form className={styles.editor} method="post" onSubmit={submit}>
      <fieldset disabled={disabled}>
        <label className="field">
          <span>Profile photo</span>
          <input ref={photoInput} type="file" accept="image/*" name="photo" onChange={() => setRemovePhoto(false)} />
        </label>
        {profile.avatar_data && <label className={styles.removePhoto}>
          <input type="checkbox" name="removePhoto" value="true" checked={removePhoto} onChange={(event) => {
            setRemovePhoto(event.target.checked);
            if (event.target.checked && photoInput.current) photoInput.current.value = "";
          }} /> Remove profile photo
        </label>}
        <label className="field">
          <span>Nickname</span><input name="nickname" defaultValue={profile.nickname} maxLength={24} autoComplete="nickname" />
        </label>
        <label className="field">
          <span>Bio</span><textarea name="bio" defaultValue={profile.bio} maxLength={120} rows={2} />
        </label>
        <div className={styles.profileFields}>
          <label className="field">
            <span>Skill level</span>
            <select name="skill_level" defaultValue={profile.skill_level ?? ""}>
              <option value="">Select a level</option>
              {Object.entries(playerSkills).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Playing hand</span>
            <select name="playing_hand" defaultValue={profile.playing_hand ?? ""}>
              <option value="">Select a hand</option>
              {Object.entries(playerHands).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      {feedback && <p className={feedback.error ? "error-message" : "success-message"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      <button type="submit" className="button button-dark button-small" disabled={disabled}>{pending ? "Saving…" : "Save profile"}</button>
    </form>
  );
}
