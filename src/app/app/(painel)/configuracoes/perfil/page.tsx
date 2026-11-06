import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/web/components/ui/button";
import { requireAppContext } from "@/web/lib/session";
import { formatPhone } from "@/shared/format";
import { PasswordForm, ProfileForm, ThemeForm } from "@/web/features/profile/components/profile-forms";

export const metadata: Metadata = { title: "Meu perfil" };

export default async function ProfilePage() {
  const ctx = await requireAppContext({ permission: "profile.edit" });
  const { user } = ctx;

  return (
    <>
      <div className="grid max-w-3xl gap-6">
        {ctx.staffMember && (
          <div>
            <Button asChild variant="outline">
              <Link href={`/app/equipe/${ctx.staffMember.id}`}>
                <CalendarClock className="size-4" /> Minha jornada e folgas
              </Link>
            </Button>
          </div>
        )}
        <ProfileForm
          initial={{ fullName: user.fullName, phone: user.phone ? formatPhone(user.phone) : "" }}
          email={user.email}
          avatarUrl={user.avatarUrl}
        />
        <PasswordForm />
        <ThemeForm />
      </div>
    </>
  );
}
