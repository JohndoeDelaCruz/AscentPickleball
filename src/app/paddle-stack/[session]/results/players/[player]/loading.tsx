import styles from "@/components/player.module.css";

export default function LoadingPlayerProfile() {
  return (
    <main id="main" className={styles.profilePage}>
      <section className={styles.panel} role="status">
        <p>Loading player profile…</p>
      </section>
    </main>
  );
}
