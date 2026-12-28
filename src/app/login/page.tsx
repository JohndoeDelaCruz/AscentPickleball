import type { Metadata } from "next";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/brand";
import { getSession } from "@/lib/data";
import { authRedirect } from "@/lib/redirect";
export const metadata: Metadata = { title: "Your account" };
const googleSans = localFont({
  src: "./google-sans-medium.woff2",
  weight: "500",
  display: "swap",
  adjustFontFallback: false,
  variable: "--font-google-button",
});

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    recovery?: string;
    error?: string;
    deleted?: string;
  }>;
}) {
  const params = await searchParams;
  const recovery = params.recovery === "true";
  const googleError = params.error === "google-cancelled"
    ? "Google sign-in was canceled. Try again when you’re ready."
    : params.error === "google"
      ? "We couldn’t finish signing in with Google. Try again or use your email."
      : undefined;
  const { user, staff } = await getSession();
  if (user && !recovery && !params.error)
    redirect(authRedirect(params.next, staff));
  return (
    <main id="main" className={`auth-section ${googleSans.variable}`}>
      <div className="auth-layout">
        <div className="auth-visual">
          <div className="auth-visual-photo">
            <Image
              src="/pickleball-equipment.jpg"
              alt=""
              fill
              sizes="(min-width: 850px) 50vw, 100vw"
              loading="eager"
            />
          </div>
          <div className="auth-visual-brand auth-brand">
            <Brand compact />
            <span aria-hidden="true">Ascent Pickleball</span>
          </div>
          <p>Book your<br />next match.</p>
        </div>
        <div className="auth-card">
          <AuthForm
            next={typeof params.next === "string" ? params.next : undefined}
            recovery={recovery}
            initialGoogleError={googleError}
            initialMessage={params.deleted === "1" && !recovery && !params.error ? "Your account has been deleted." : undefined}
            initialError={
              params.error === "access"
                ? "You’re signed in, but we couldn’t load your account access. Please try again."
                : params.error === "confirmation"
                  ? "This email confirmation link couldn’t be verified. If you already confirmed your email, log in below."
                  : params.error && !googleError
                    ? "That sign-in link couldn’t restore your session. If you just confirmed your email, try logging in below with your email and password."
                    : undefined
            }
          />
          <footer className="auth-panel-footer">
            <span>© {new Date().getFullYear()} Ascent Pickleball</span>
            <div>
              <Link href="/book">Browse courts</Link>
              <Link href="/privacy">Privacy policy</Link>
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
