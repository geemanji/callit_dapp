export function LogoLoader({ size = 36 }: { size?: number }) {
  return (
    <span role="status" className="flex items-center justify-center">
      <img
        className="motion-safe:animate-pulse"
        src="/logo.png"
        alt=""
        width={size}
        height={size}
      />
      <span className="sr-only">Loading Callit</span>
    </span>
  );
}

export function LoadingPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-[#07090d] text-[#eef20a]">
      <LogoLoader size={96} />
    </main>
  );
}
