import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return (
    <main className="bg-background flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-foreground text-3xl font-bold">callit</h1>
        <p className="text-muted-foreground mt-3 text-sm">
          Bet on sports, play quiz calls, and win real money.
        </p>
      </div>
    </main>
  );
}
