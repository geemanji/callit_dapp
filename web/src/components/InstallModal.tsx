import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { Apple, Download, Smartphone } from "lucide-react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const dismissalKey = "callit.install.dismissed";

export function InstallModal({ active = true }: { active?: boolean }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent>();
  const [ios, setIos] = useState(false);
  const [busy, setBusy] = useState(false);
  function dismiss() {
    setOpen(false);
    try {
      sessionStorage.setItem(dismissalKey, "1");
    } catch {
      // Keep the in-memory dismissal when storage is blocked.
    }
  }
  useEffect(() => {
    if (
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      ("standalone" in navigator && navigator.standalone)
    )
      return;
    try {
      if (sessionStorage.getItem(dismissalKey)) return;
    } catch {
      // Private browsing can disable session storage.
    }
    setOpen(true);
    setIos(
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
    function capture(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallEvent);
    }
    function installed() {
      dismiss();
      setPrompt(undefined);
    }
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  async function install() {
    if (!prompt || busy) return;
    setBusy(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
      dismiss();
    } catch {
      // A stale browser prompt falls back to manual installation instructions.
      setPrompt(undefined);
    } finally {
      setPrompt(undefined);
      setBusy(false);
    }
  }
  if (!active || !open) return null;
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-3xl border-[#303944] bg-[#10141b] text-white sm:rounded-3xl">
        <DialogHeader className="items-center sm:text-center">
          <img src="/icon-192.png" alt="" className="mb-3 size-16 rounded-2xl" />
          <DialogTitle className="text-2xl font-bold">Install Callit</DialogTitle>
          <DialogDescription className="text-slate-300">
            Open live predictions and quiz calls directly from your home screen.
          </DialogDescription>
        </DialogHeader>
        <div
          role="group"
          aria-label="Phone platform"
          className="grid grid-cols-2 gap-1 rounded-2xl bg-[#070a10] p-1"
        >
          {(["Android", "iOS"] as const).map((platform) => {
            const Icon = platform === "iOS" ? Apple : Smartphone;
            return (
              <button
                key={platform}
                type="button"
                aria-pressed={ios === (platform === "iOS")}
                onClick={() => setIos(platform === "iOS")}
                className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-slate-300 aria-pressed:bg-[#eef20a] aria-pressed:text-black"
              >
                <Icon size={18} aria-hidden />
                {platform}
              </button>
            );
          })}
        </div>
        {prompt && !ios ? (
          <button
            className="flex items-center justify-center gap-2 rounded-full bg-[#eef20a] p-3 font-semibold text-black"
            disabled={busy}
            onClick={install}
          >
            <Download size={18} aria-hidden /> Install Callit
          </button>
        ) : (
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-200 marker:text-[#eef20a]">
            <li>
              Open Callit in{" "}
              {ios ? "Safari on your iPhone or iPad" : "Chrome on your Android phone"}.
            </li>
            <li>
              {ios ? "Tap Share" : "Open the three-dot menu"} and choose{" "}
              <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>{ios ? "Add" : "Install or Add"}</strong> to confirm.
            </li>
          </ol>
        )}
        <DialogClose className="py-2 text-sm text-slate-300">Maybe later</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
