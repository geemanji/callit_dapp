import { createFileRoute } from "@tanstack/react-router";

// No og:image here, so serve-time hosting can inject the project's social preview.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "callit: the server behind the phone app" },
      { name: "description", content: "This address serves the callit phone app. Open callit on your phone to bet on sports." },
      { property: "og:title", content: "callit: the server behind the phone app" },
      { property: "og:description", content: "This address serves the callit phone app. Open callit on your phone to bet on sports." },
    ],
  }),
  component: Index,
});

// Status page for the phone app's backend: it renders no app data. See
// ./README.md for where the phone API lives.
function Index() {
  return (
    <main className="bg-background flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-foreground text-xl font-semibold">Backend for the phone app</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          This web app serves the phone app's API from routes under <code>/api/public</code>. It has no pages of its
          own.
        </p>
      </div>
    </main>
  );
}
