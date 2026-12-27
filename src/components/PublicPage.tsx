import NativeInsets from "./NativeInsets";

/** Bungkus halaman publik: memberi ruang di bawah status bar Android dan di atas navigation bar. */
export default function PublicPage({ width = "3xl", children }: { width?: "md" | "3xl"; children: React.ReactNode }) {
  return (
    <>
      <NativeInsets />
      <div className="status-scrim" aria-hidden="true" />
      <main
        className={`mx-auto flex min-h-screen ${width === "md" ? "max-w-md" : "max-w-3xl lg:max-w-5xl"} flex-col gap-4 px-4`}
        style={{ paddingTop: "calc(var(--sat) + 1.5rem)", paddingBottom: "calc(var(--sab) + 1.5rem)" }}
      >
        {children}
      </main>
    </>
  );
}
