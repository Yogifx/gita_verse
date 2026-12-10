import { ProfileSettingsCard } from "@/features/settings/components/ProfileSettingsCard";
import { WorkspacePreferencesCard } from "@/features/settings/components/WorkspacePreferencesCard";
import { AppearanceLinkCard } from "@/features/settings/components/AppearanceLinkCard";
import { AccountSessionCard } from "@/features/settings/components/AccountSessionCard";
import { AiProviderSettingsCard } from "@/features/settings/components/AiProviderSettingsCard";

export function SettingsView() {
  return (
    <div className="flex flex-col gap-5">
      <AiProviderSettingsCard />
      <AccountSessionCard />
      <ProfileSettingsCard />
      <WorkspacePreferencesCard />
      <AppearanceLinkCard />
    </div>
  );
}
