"use client";

import { useEffect, useState } from "react";
import ProfileForms from "./ProfileForms";
import UserAvatar from "./UserAvatar";

const KEY = "kas-kartu-akun";

/** Kartu profil dan kata sandi dalam satu. Saat diperkecil hanya foto profil yang tampil. */
export default function AccountCard({
  userId,
  initials,
  name,
  username,
  canEditUsername,
  roleLabel,
  logoutSlot,
  children,
}: {
  userId: number;
  initials: string;
  name: string;
  username: string;
  canEditUsername: boolean;
  roleLabel: string;
  logoutSlot: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "terbuka") setOpen(true);
    } catch {
      /* abaikan */
    }
  }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(KEY, next ? "terbuka" : "tertutup");
    } catch {
      /* abaikan */
    }
  }

  return (
    <section className="card flex flex-col gap-4 p-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="isi-kartu-akun"
        aria-label={open ? "Perkecil kartu profil" : "Perbesar kartu profil"}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        {open ? (
          <span className="font-semibold">Profil dan kata sandi</span>
        ) : (
          <span className="flex items-center gap-3">
            <UserAvatar key={version} userId={userId} initials={initials} size={56} version={version} />
            <span className="font-semibold">Profil dan kata sandi</span>
          </span>
        )}
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .2s" }}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="isi-kartu-akun" className={open ? "flex flex-col gap-5" : "hidden"}>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm opacity-70">
            {name} · @{username} · {roleLabel}
          </p>
          {logoutSlot}
        </div>
        <ProfileForms
          userId={userId}
          initials={initials}
          name={name}
          username={username}
          canEditUsername={canEditUsername}
          onPhotoChanged={() => setVersion((v) => v + 1)}
        />
        <div className="flex flex-col gap-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <h2 className="text-sm font-semibold">Ubah kata sandi</h2>
          {children}
        </div>
      </div>
    </section>
  );
}
