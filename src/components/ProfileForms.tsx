"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "../app/actions";
import {
  removeAvatarAction,
  saveAvatarAction,
  updateNameAction,
  updateUsernameAction,
} from "../app/ubah-password/profil-actions";
import { AVATAR_PREFIX } from "../lib/avatar";
import UserAvatar from "./UserAvatar";

const initial: FormState = {};

function Msg({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {state.error}
      </p>
    );
  }
  return state.ok ? <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.ok}</p> : null;
}

/** Kecilkan foto ke 256x256 (potong tengah) dan ubah ke data URL JPEG. */
async function resizeToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  const url = canvas.toDataURL("image/jpeg", 0.82);
  if (!url.startsWith(AVATAR_PREFIX)) throw new Error("jpeg");
  return url;
}

export default function ProfileForms({
  userId,
  initials,
  name,
  username,
  canEditUsername,
  onPhotoChanged,
}: {
  userId: number;
  initials: string;
  name: string;
  username: string;
  canEditUsername: boolean;
  onPhotoChanged?: () => void;
}) {
  const [nameState, nameAction, namePending] = useActionState(updateNameAction, initial);
  const [userState, userAction, userPending] = useActionState(updateUsernameAction, initial);
  const [photoState, photoAction, photoPending] = useActionState(saveAvatarAction, initial);
  const [removeState, removeAction, removePending] = useActionState(removeAvatarAction, initial);
  const [localError, setLocalError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (photoState.ok || removeState.ok) onPhotoChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoState, removeState]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLocalError(null);
    try {
      const dataUrl = await resizeToDataUrl(file);
      const fd = new FormData();
      fd.set("avatar", dataUrl);
      startTransition(() => {
        photoAction(fd);
        setVersion((v) => v + 1);
      });
    } catch {
      setLocalError("Foto tidak bisa dibaca, coba foto lain");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <UserAvatar key={`${version}-${photoState.ok ?? ""}-${removeState.ok ?? ""}`} userId={userId} initials={initials} size={72} />
        <div className="flex flex-col gap-2">
          <input ref={fileRef} type="file" accept="image/*" onChange={onPick} className="hidden" />
          <button type="button" className="btn-ghost" disabled={photoPending} onClick={() => fileRef.current?.click()}>
            {photoPending ? "Menyimpan..." : "Ganti foto"}
          </button>
          <form action={removeAction}>
            <button type="submit" className="link-tap text-xs underline opacity-70" disabled={removePending}>
              Hapus foto
            </button>
          </form>
        </div>
      </div>
      {localError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {localError}
        </p>
      ) : null}
      <Msg state={photoState} />
      <Msg state={removeState} />

      <form action={nameAction} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Nama tampilan
          <input name="name" defaultValue={name} required minLength={2} maxLength={60} className="field" />
        </label>
        <Msg state={nameState} />
        <button type="submit" disabled={namePending} className="btn">
          {namePending ? "Menyimpan..." : "Simpan nama"}
        </button>
      </form>

      {canEditUsername ? (
        <form action={userAction} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Username
            <input name="username" defaultValue={username} required autoCapitalize="none" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Kata sandi saat ini (untuk konfirmasi)
            <input name="password" type="password" autoComplete="current-password" required className="field" />
          </label>
          <Msg state={userState} />
          <button type="submit" disabled={userPending} className="btn">
            {userPending ? "Menyimpan..." : "Simpan username"}
          </button>
        </form>
      ) : (
        <p className="text-xs opacity-70">Username akun developer tetap: @{username}</p>
      )}
    </div>
  );
}
