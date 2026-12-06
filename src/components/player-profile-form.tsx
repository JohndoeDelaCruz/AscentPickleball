"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { Pencil, Plus, Settings } from "lucide-react";
import { savePlayerProfile } from "@/app/profile/actions";
import { playerAccountPath, playerHands, playerSkills, type PlayerProfile } from "@/lib/player";
import { PlayerIdentity } from "./player-identity";
import styles from "./player.module.css";

type PhotoDraft = { blob: Blob; preview: string };

async function preparePhoto(file: File): Promise<PhotoDraft | null> {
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
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!blob) return null;
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? { blob, preview: reader.result } : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PlayerProfileForm({ name, joined, member, profile, available }: {
  name?: string;
  joined: string;
  member: boolean;
  profile: PlayerProfile;
  available: boolean;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<PhotoDraft | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const [preparingPhoto, startPreparingPhoto] = useTransition();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const disabled = !ready || pending || preparingPhoto || !available;
  const avatar = photo?.preview ?? (removePhoto ? null : profile.avatar_data);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || disabled) return;
    setFeedback(undefined);
    startPreparingPhoto(async () => {
      const nextPhoto = await preparePhoto(file);
      if (!nextPhoto) {
        setFeedback({ text: "We couldn’t open that photo. Try a JPEG, PNG, or WebP image.", error: true });
        return;
      }
      setPhoto(nextPhoto);
      setRemovePhoto(false);
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const fields = new FormData(event.currentTarget);
    if (photo) fields.set("photo", photo.blob, "profile-photo");
    setFeedback(undefined);
    startTransition(async () => {
      try {
        const result = await savePlayerProfile(fields);
        if (result.error) {
          setFeedback({ text: result.error, error: true });
          return;
        }
        setPhoto(null);
        setRemovePhoto(false);
        setFeedback({ text: "Profile saved." });
      } catch {
        setFeedback({ text: "We couldn’t save your profile. Please try again.", error: true });
      }
    });
  }

  return (
    <form className={styles.profileEditor} method="post" onSubmit={submit}>
      <PlayerIdentity name={name} joined={joined} member={member} profile={{ ...profile, avatar_data: avatar }}
        coverAction={
          <Link href={playerAccountPath} className={styles.roundShortcut} aria-label="Account settings" title="Account settings">
            <Settings size={20} aria-hidden="true" />
          </Link>
        }
        avatarControl={available && (
          <button type="button" className={styles.avatarButton} disabled={disabled}
            aria-label={avatar ? "Change profile photo" : "Add profile photo"}
            onClick={() => photoInput.current?.click()}>
            <span aria-hidden="true">{avatar ? <Pencil size={14} /> : <Plus size={17} />}</span>
          </button>
        )} />
      <section className={styles.panel} id="edit-player-profile" aria-labelledby="edit-player-profile-heading">
        <h2 id="edit-player-profile-heading">Edit player profile</h2>
        {available ? (
          <div className={styles.editor}>
            <input ref={photoInput} name="photo" type="file" accept="image/*" hidden disabled={disabled} onChange={choosePhoto} />
            {photo && <div className={styles.photoStatus}>
              <p role="status">Save your profile to apply the photo.</p>
              <button type="button" className="button button-small" disabled={disabled} onClick={() => {
                setPhoto(null);
                setFeedback(undefined);
              }}>Discard photo change</button>
            </div>}
            <fieldset disabled={disabled}>
              {profile.avatar_data && !photo && <label className={styles.removePhoto}>
                <input type="checkbox" name="removePhoto" value="true" checked={removePhoto}
                  onChange={(event) => setRemovePhoto(event.target.checked)} /> Remove profile photo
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
          </div>
        ) : <p role="alert">Your player profile couldn’t load. Refresh to try again.</p>}
      </section>
    </form>
  );
}
