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
          Signed in as{" "}
          <span className="text-[#F5EBD6]">{userEmail ?? "unknown"}</span>, which
          is not on the Alexandria invite list.
        </p>
        <p className="mt-2 text-xs text-[#B8A88A]/80">
          Ask the library keeper to add your Gmail address to{" "}
          <code className="text-[#F4C44E]">ALLOWED_EMAILS</code>.
        </p>
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: "/" })}
          className="pixel-btn mt-6 w-full bg-[#9E2A2B] px-4 py-3 font-pixel text-[10px] text-[#F5EBD6]"
        >
          SIGN OUT &amp; SWITCH ACCOUNT
        </button>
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
      <div className="mb-3 inline-block border border-[#9C7828] bg-[#2A1B12] px-3 py-1 font-pixel text-[9px] text-[#F4C44E]">
        PRIVATE STANDARD EBOOKS VAULT
      </div>
      <h1 className="font-pixel text-lg tracking-wider text-[#F4C44E] sm:text-xl">
        ALEXANDRIA
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[#F5EBD6]/90">
        Browse{" "}
        <strong className="text-[#F4C44E]">
          {catalogCount > 0 ? catalogCount.toLocaleString() : "1,500+"}
        </strong>{" "}
        beautifully typeset public-domain books and send any title to your
        Kindle or Google Drive in one tap.
      </p>
      <p className="mt-2 text-xs text-[#B8A88A]">
        Invite-only access. Your reading tastes, TBR list, and sent history live
        privately in your own Google Drive.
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
