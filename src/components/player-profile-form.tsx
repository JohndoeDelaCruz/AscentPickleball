"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type ComponentProps, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { savePlayerProfile } from "@/app/profile/actions";
import { playerHands, playerHomePath, playerNameMaxLength, playerPhotoSettings, playerSkills, type PlayerProfile } from "@/lib/player";
import { PlayerIdentity } from "./player-identity";
import { useToast } from "./toast";
import styles from "./player.module.css";

type PhotoDraft = { blob: Blob; preview: string };
type PhotoKind = keyof typeof playerPhotoSettings;

async function preparePhoto(file: File, width: number, height: number): Promise<PhotoDraft | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    context.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, 0, 0, width, height);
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

export function PlayerProfileForm({ name, email, joined, membership, profile, available, coverAvailable, hasChampionships }: {
  name?: string;
  email: string | undefined;
  joined: string;
  membership: ComponentProps<typeof PlayerIdentity>["membership"];
  profile: PlayerProfile;
  available: boolean;
  coverAvailable: boolean;
  hasChampionships?: boolean;
}) {
  const router = useRouter();
  const showToast = useToast();
  const photoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Partial<Record<PhotoKind, PhotoDraft | null>>>({});
  const [preparingPhoto, startPreparingPhoto] = useTransition();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const busy = !ready || pending || preparingPhoto;
  const disabled = busy || !available;
  const avatar = photos.avatar === null ? null : photos.avatar?.preview ?? profile.avatar_data;
  const removingCover = photos.cover === null;
  const cover = removingCover ? null : photos.cover?.preview ?? profile.cover_data;

  function choosePhoto(event: ChangeEvent<HTMLInputElement>, kind: PhotoKind) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || disabled) return;
    startPreparingPhoto(async () => {
      const { width, height, label } = playerPhotoSettings[kind];
      const nextPhoto = await preparePhoto(file, width, height);
      if (!nextPhoto) {
        const photoLabel = kind === "avatar" ? "photo" : label;
        showToast(`We couldn’t open that ${photoLabel}. Try a JPEG, PNG, or WebP image.`, "error");
        return;
      }
      setPhotos((current) => ({ ...current, [kind]: nextPhoto }));
    });
  }

  function updatePhotoChange(kind: PhotoKind, value: null | undefined) {
    setPhotos((current) => ({ ...current, [kind]: value }));
  }

  function cancel() {
    setPhotos({});
    router.replace(playerHomePath);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const fields = new FormData(event.currentTarget);
    if (photos.avatar) fields.set("photo", photos.avatar.blob, "profile-photo");
    if (photos.cover) fields.set("coverPhoto", photos.cover.blob, "cover-photo");
    if (removingCover) fields.set("removeCoverPhoto", "true");
    startTransition(async () => {
      try {
        const result = await savePlayerProfile(fields);
        if (result.error) {
          showToast(result.error, "error");
          return;
        }
        setPhotos({});
        showToast("Profile saved.");
      } catch {
        showToast("We couldn’t save your profile. Please try again.", "error");
      }
    });
  }

  return (
    <form className={styles.profileEditor} id="edit-player-profile" method="post" onSubmit={submit} onReset={cancel}>
      <PlayerIdentity name={name} email={email} joined={joined} membership={membership} hasChampionships={hasChampionships}
        profile={{ ...profile, avatar_data: avatar, cover_data: cover }}
        coverAction={coverAvailable && (
          <div className={styles.coverActions}>
            <button type="button" className={styles.coverEdit} disabled={disabled}
              aria-label={cover ? "Change cover photo" : "Add cover photo"}
              onClick={() => coverInput.current?.click()}>
              <Camera size={24} aria-hidden="true" />
              <Plus className={styles.coverEditPlus} size={12} aria-hidden="true" />
            </button>
            {(cover || removingCover) && (
              <button type="button" className={styles.coverRemove} disabled={disabled}
                aria-label={removingCover ? "Undo cover removal" : "Remove cover photo"}
                title={removingCover ? "Undo cover removal" : "Remove cover photo"}
                onClick={() => updatePhotoChange("cover", removingCover || !profile.cover_data ? undefined : null)}>
                {removingCover ? <Undo2 size={19} aria-hidden="true" /> : <Trash2 size={19} aria-hidden="true" />}
              </button>
            )}
          </div>
        )}
        avatarControl={available && (
          <button type="button" className={styles.avatarButton} disabled={disabled}
            aria-label={avatar ? "Change profile photo" : "Add profile photo"}
            onClick={() => photoInput.current?.click()}>
            <span aria-hidden="true">{avatar ? <Pencil size={14} /> : <Plus size={17} />}</span>
          </button>
        )} />
      <section className={styles.panel} aria-labelledby="edit-player-profile-heading">
        <h2 id="edit-player-profile-heading">Edit player profile</h2>
        {available ? (
          <div className={styles.editor}>
            <input ref={photoInput} name="photo" type="file" accept="image/*" hidden
              disabled={disabled} onChange={(event) => choosePhoto(event, "avatar")} />
            {coverAvailable && (
              <input ref={coverInput} name="coverPhoto" type="file" accept="image/*" hidden
                disabled={disabled} onChange={(event) => choosePhoto(event, "cover")} />
            )}
            {(photos.avatar || photos.cover || removingCover) && <div className={styles.photoStatus}>
              <p role="status">
                {removingCover
                  ? "Save your profile to remove the cover photo."
                  : `Save your profile to apply ${photos.avatar && photos.cover ? "both photos" : photos.cover ? "the cover photo" : "the photo"}.`}
              </p>
              {photos.avatar && <button type="button" className="button button-small" disabled={disabled}
                onClick={() => updatePhotoChange("avatar", undefined)}>Discard photo change</button>}
              {photos.cover && <button type="button" className="button button-small" disabled={disabled}
                onClick={() => updatePhotoChange("cover", undefined)}>Discard cover change</button>}
            </div>}
            <fieldset disabled={disabled}>
              {profile.avatar_data && !photos.avatar && <label className={styles.removePhoto}>
                <input type="checkbox" name="removePhoto" value="true" checked={photos.avatar === null}
                  onChange={(event) => updatePhotoChange("avatar", event.target.checked ? null : undefined)} /> Remove profile photo
              </label>}
              <label className="field">
                <span>Name</span>
                <input name="nickname" defaultValue={profile.nickname || name || ""} maxLength={playerNameMaxLength} autoComplete="name" required />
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
          </div>
        ) : <p role="alert">Your player profile couldn’t load. Refresh to try again.</p>}
        <div className={styles.editorActions}>
          {available && (
            <button type="submit" className="button button-dark button-small" disabled={disabled}>
              {pending ? "Saving…" : "Save profile"}
            </button>
          )}
          <button type="reset" className="button button-outline button-small" disabled={busy}>Cancel</button>
        </div>
      </section>
    </form>
  );
}
