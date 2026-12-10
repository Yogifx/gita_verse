import { redirect } from "next/navigation";
import { AppLayout } from "@/components/layout";
import { getCurrentUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function ShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return <AppLayout>{children}</AppLayout>;
}
