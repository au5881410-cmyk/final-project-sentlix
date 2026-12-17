import { Brand } from "@/components/layout/Brand";
import { CloudIllustration } from "./CloudIllustration";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-card lg:grid-cols-2 lg:p-5">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:py-6">
        <div className="mx-auto w-full max-w-md lg:mx-0"><Brand /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10 lg:max-w-[25rem] lg:pb-20">
          {children}
        </div>
      </div>
      <aside className="hidden flex-col items-center justify-center gap-5 rounded-3xl bg-primary/5 p-10 text-center lg:flex">
        <CloudIllustration />
        <div className="max-w-md pb-6">
          <h2 className="text-balance text-3xl font-extrabold tracking-tight">Cloud security at a glance</h2>
          <p className="mx-auto mt-4 max-w-sm text-pretty text-base leading-7 text-muted-foreground">
            See which alerts need attention, check your cloud settings and track fixes in one place.
          </p>
        </div>
      </aside>
    </main>
  );
}
