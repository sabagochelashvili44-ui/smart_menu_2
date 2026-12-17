import { AuthPageShell } from "@/components/admin/auth-page-shell";
import { InviteOnlyRegister } from "@/components/admin/invite-only-register";

export default function RegisterPage() {
  return (
    <AuthPageShell titleKey="inviteOnlyTitle" hintKey="inviteOnlyBody">
      <InviteOnlyRegister />
    </AuthPageShell>
  );
}
