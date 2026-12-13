"use client";

import { signIn, signOut } from "next-auth/react";

interface AuthGateCardProps {
  mode: "unauthenticated" | "forbidden" | "refresh_error";
  userEmail?: string | null;
  catalogCount: number;
}

export function AuthGateCard({
  mode,
  userEmail,
  catalogCount,
}: AuthGateCardProps) {
  if (mode === "forbidden") {
    return (
      <section className="pixel-panel mx-auto w-full max-w-md p-6 text-center sm:p-8">
        <div className="mb-3 inline-block border-2 border-[#9E2A2B] bg-[#3B1212] px-3 py-1 font-pixel text-[10px] text-[#F4C44E]">
          403 INVITE ONLY
        </div>
        <h1 className="font-pixel text-sm leading-relaxed text-[#F5EBD6] sm:text-base">
          THE ARCHIVE GATES ARE SEALED
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#B8A88A]">
          {userEmail ? (
            <>
              Signed in as <span className="text-[#F5EBD6]">{userEmail}</span>,
              which is not on the Alexandria invite list.
            </>
          ) : (
            "That Google account is not on the Alexandria invite list."
          )}
        </p>
        <p className="mt-2 text-xs text-[#B8A88A]/80">
          Ask the library keeper to add your Gmail address to{" "}
          <code className="text-[#F4C44E]">ALLOWED_EMAILS</code>.
        </p>
        {userEmail ? (
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/" })}
            className="pixel-btn mt-6 w-full bg-[#9E2A2B] px-4 py-3 font-pixel text-[10px] text-[#F5EBD6]"
          >
            SIGN OUT &amp; SWITCH ACCOUNT
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              void signIn(
                "google",
                { callbackUrl: "/" },
                { prompt: "select_account consent" }
              )
            }
            className="pixel-btn mt-6 w-full bg-[#9E2A2B] px-4 py-3 font-pixel text-[10px] text-[#F5EBD6]"
          >
            TRY ANOTHER GOOGLE ACCOUNT
          </button>
        )}
      </section>
    );
  }

  if (mode === "refresh_error") {
    return (
      <section className="pixel-panel mx-auto w-full max-w-md p-6 text-center sm:p-8">
        <div className="mb-3 inline-block border-2 border-[#9C7828] bg-[#2A1B12] px-3 py-1 font-pixel text-[10px] text-[#F4C44E]">
          SESSION EXPIRED
        </div>
        <h1 className="font-pixel text-sm leading-relaxed text-[#F5EBD6]">
          RECONNECT GOOGLE DRIVE
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#B8A88A]">
          Your Google Drive access token expired. Sign in again to resume
          syncing your personal library state.
        </p>
        <button
          type="button"
          onClick={() => void signIn("google")}
          className="pixel-btn mt-6 w-full bg-[#2D6A4F] px-4 py-3 font-pixel text-[10px] text-[#F5EBD6]"
        >
          CONTINUE WITH GOOGLE
        </button>
      </section>
    );
  }

  return (
    <section className="pixel-panel mx-auto w-full max-w-md p-6 text-center sm:p-8">
      <div className="mx-auto mb-4 h-20 w-20 overflow-hidden border-2 border-[#F4C44E] bg-[#120D0A] shadow-[0_0_24px_rgba(244,196,78,0.4)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/alexandria-logo.png"
          alt="Alexandria Lighthouse Logo"
          width={80}
          height={80}
          className="h-full w-full object-cover"
        />
      </div>
      <div className="mb-3 inline-block border border-[#9C7828] bg-[#2A1B12] px-3 py-1 font-pixel text-[9px] text-[#F4C44E]">
        THE GRAND PUBLIC DOMAIN LIBRARY
      </div>
      <h1 className="font-pixel text-lg tracking-wider text-[#F4C44E] sm:text-xl">
        ALEXANDRIA
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[#F5EBD6]/90">
        Explore the public domain across{" "}
        <strong className="text-[#F4C44E]">Literature</strong> (
        {catalogCount > 0 ? catalogCount.toLocaleString() : "1,500+"} curated
        books, 70k+ Deep Stacks &amp; 20k+ audiobooks),{" "}
        <strong className="text-[#F4C44E]">Fine Art</strong>, and{" "}
        <strong className="text-[#F4C44E]">Music</strong>—all synced privately
        to your Google Drive and Kindle.
      </p>
      <p className="mt-2 text-xs text-[#B8A88A]">
        Invite-only access. Your tastes, exhibits, TBR list, and saved works
        live privately in your own Google Drive.
      </p>
      <button
        type="button"
        onClick={() => void signIn("google")}
        className="pixel-btn mt-6 flex w-full items-center justify-center gap-3 bg-[#9E2A2B] px-4 py-3.5 font-pixel text-[10px] text-[#F5EBD6] sm:text-[11px]"
      >
        <span>CONTINUE WITH GOOGLE</span>
      </button>
    </section>
  );
}
