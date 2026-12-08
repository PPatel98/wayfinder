import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

export default function SignInPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 pb-16">
      <div className="mb-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-brand-700">Wayfinder</h1>
        <p className="mt-2 text-slate-600">Find your own way.</p>
      </div>
      <Suspense fallback={null}>
        <SignIn
          routing="hash"
          forceRedirectUrl="/parent"
          appearance={{
            variables: {
              colorPrimary: "#0d9488",
              borderRadius: "0.75rem",
            },
            elements: {
              card: "shadow-lg border border-slate-200",
            },
          }}
        />
      </Suspense>
      <p className="mt-6 max-w-sm text-center text-sm text-slate-500">
        Wayfinder is invite-only for now. Sign in with the email you were invited with.
      </p>
    </main>
  );
}