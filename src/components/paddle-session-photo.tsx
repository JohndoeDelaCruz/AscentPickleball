"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ImagePlus, Share2, X } from "lucide-react";
import { formatDate } from "@/lib/booking";
import { createPaddlePoster, posterHeight, posterPages, type PosterData, type PosterFormat } from "@/lib/paddle-session-poster";
import { Modal } from "./modal";
import { useAnimatedModal } from "./use-animated-modal";
import app from "./player-app.module.css";
import stack from "./paddle-stack.module.css";
import styles from "./paddle-rankings-panel.module.css";

type Preview = { file: File; url: string; shareable: boolean };

type RankingsPhotoProps = {
  board: PosterData;
  reconnecting?: boolean;
  avatars: Record<string, string>;
  loadingAvatars?: boolean;
};

export function RankingsPhotoButton(props: RankingsPhotoProps) {
  const [open, setOpen, closing] = useAnimatedModal<true>();
  if (!posterPages(props.board)) return null;

  return (
    <>
      <button type="button" className={app.action} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Download size={16} aria-hidden="true" /> Save photo
      </button>
      {open && <Modal icon={ImagePlus} title={"month" in props.board ? "Monthly rankings photo" : "Session photo"}
        placement="right" className={stack.rankingsPanel} closing={closing} onClose={() => setOpen(null)}>
        <RankingsPhoto {...props} />
      </Modal>}
    </>
  );
}

export function RankingsPhoto({ board, reconnecting, avatars, loadingAvatars, onBack }: RankingsPhotoProps & { onBack?: () => void }) {
  const monthly = "month" in board;
  const input = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<PosterFormat>("feed");
  const [photo, setPhoto] = useState<File>();
  const [showNames, setShowNames] = useState(() => posterPages(board) > 0);
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, retry] = useState(0);
  const pages = posterPages(board);
  const selected = showNames && pages ? Math.min(page, pages - 1) : null;
  const picture = selected === null ? photo : undefined;
  const portraits = selected === null ? undefined : avatars;
  const waitingForPhotos = selected !== null && loadingAvatars;
  // Polling produces a fresh board object every three seconds. Render only when poster data changes.
  const snapshot = JSON.stringify(monthly ? board : {
    play_date: board.play_date, start_hour: board.start_hour, end_hour: board.end_hour,
    status: board.status, rankings: selected === null ? undefined : board.rankings,
  } satisfies PosterData);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    setPreview(undefined);
    setError("");
    setMessage("");
    if (waitingForPhotos) return;
    createPaddlePoster(JSON.parse(snapshot), format, selected, picture, portraits).then(file => {
      if (cancelled) return;
      url = URL.createObjectURL(file);
      const shareable = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
      setPreview({ file, url, shareable });
    }).catch(() => {
      if (!cancelled) setError(picture ? "Couldn’t read this photo. Try a JPEG or PNG." : "Couldn’t create the image. Please retry.");
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot, format, selected, picture, portraits, waitingForPhotos, attempt]);

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === "AbortError")) setMessage("Sharing is unavailable. Save the PNG and post it from your device.");
    }
  }
  return (
    <>
      <div className={styles.editor}>
        {onBack && <button className={styles.back} onClick={onBack}><ArrowLeft size={16} /> Back to rankings</button>}
        <div className={styles.options} role="group" aria-label="Image size">
          {(["feed", "story"] as const).map(size => (
            <button key={size} aria-pressed={size === format} onClick={() => setFormat(size)}>
              {size === "feed" ? "Feed · 4:5" : "Story · 9:16"}
            </button>
          ))}
        </div>
        <div className={styles.preview} data-story={format === "story"}>
          {error ? <div role="alert">{error} <button className="button button-small" onClick={() => retry(n => n + 1)}>Retry</button></div>
            : preview ? <img src={preview.url} alt={`Ascent Open Play ${selected === null ? "photo" : "standings"} for ${monthly ? formatDate(board.month, { month: "long", year: "numeric" }) : board.play_date}`}
              width={1080} height={posterHeight[format]} />
              : <span role="status">{waitingForPhotos ? "Loading profile photos…" : "Creating preview…"}</span>}
        </div>
        {selected !== null && pages > 1 && (
          <nav className={styles.month} aria-label="Standings image pages">
            <button className="icon-button" aria-label="Previous image" disabled={!selected} onClick={() => setPage(selected - 1)}><ChevronLeft size={18} /></button>
            <span aria-live="polite">Image {selected + 1} of {pages}</span>
            <button className="icon-button" aria-label="Next image" disabled={selected === pages - 1} onClick={() => setPage(selected + 1)}><ChevronRight size={18} /></button>
          </nav>
        )}
        {!monthly && <div className={styles.editorActions}>
          <input hidden type="file" accept="image/jpeg,image/png,image/webp" ref={input} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
              setMessage("Choose a JPEG, PNG or WebP photo.");
              return;
            }
            setPhoto(file);
            setShowNames(false);
          }} />
          <button className="button button-small" onClick={() => input.current?.click()}>
            <ImagePlus size={17} /> {photo ? "Change photo" : "Add group photo"}
          </button>
          {photo && <button className="icon-button" aria-label="Remove group photo" onClick={() => setPhoto(undefined)}><X size={17} /></button>}
        </div>}
        {!monthly && pages > 0 && <label className={styles.include}>
          <input type="checkbox" checked={showNames} onChange={event => setShowNames(event.target.checked)} />
          Show standings with names and profile photos
        </label>}
        <p>{selected !== null && pages > 1 ? "Save each image for a multi-photo post." : "Ready for Facebook or Instagram."}{!monthly && " Photos stay on this device."}</p>
        {reconnecting && selected !== null && <p role="status">Reconnecting. Standings may be out of date.</p>}
        {message && <p role="status">{message}</p>}
      </div>
      <div className={styles.footer}>
        {preview ? <a className="button button-dark" download={preview.file.name} href={preview.url}>
          <Download size={18} /> Save PNG
        </a> : <button className="button button-dark" disabled>Save PNG</button>}
        {preview?.shareable && <button className="button" onClick={() => void share(preview.file)}><Share2 size={17} /> Share</button>}
      </div>
    </>
  );
}
