import { loadAdminAiPrompts } from "@/app/admin/ai-prompts/actions";
import { loadAdminBranding } from "@/app/admin/actions";
import { loadFeatureSettings } from "@/app/admin/features-actions";
import { FeaturesSettings } from "@/components/admin/features-settings";
import { AdminEmptyRestaurant } from "@/components/admin/admin-empty-restaurant";
import { AdminPageIntro } from "@/components/admin/admin-page-intro";
import { AdminSectionFallback } from "@/components/admin/admin-section-fallback";
import { AiPromptsManager } from "@/components/admin/ai-prompts-manager";
import { BrandingSettings } from "@/components/admin/branding-settings";
import { ServiceFeeSettings } from "@/components/admin/service-fee-settings";
import { requireTenantRestaurant } from "@/lib/tenant";
import { Suspense } from "react";

export default async function AdminSettingsPage() {
  const access = await requireTenantRestaurant();
  const canEditBrand = access.isSuperAdmin || access.staffRole === "owner";

  return (
    <section className="space-y-4">
      <AdminPageIntro titleKey="settings" subtitleKey="settingsSubtitle" />
      {access.restaurant ? (
        <Suspense fallback={<AdminSectionFallback />}>
          <SettingsSection canEditBrand={canEditBrand} />
        </Suspense>
      ) : (
        <AdminEmptyRestaurant />
      )}
    </section>
  );
}

async function SettingsSection({ canEditBrand }: { canEditBrand: boolean }) {
  const [{ restaurant }, prompts, features] = await Promise.all([
    loadAdminBranding(),
    loadAdminAiPrompts(),
    loadFeatureSettings(),
  ]);
  if (!restaurant) return <AdminEmptyRestaurant />;
  return (
    <div className="space-y-6">
      {canEditBrand ? (
        <ServiceFeeSettings initialPercent={restaurant.service_fee_percent ?? 0} />
      ) : null}
      {features ? <FeaturesSettings data={features} /> : null}
      {canEditBrand ? <BrandingSettings restaurant={restaurant} /> : null}
      <AiPromptsManager
        prompts={prompts.prompts}
        tableReady={prompts.tableReady}
      />
    </div>
  );
}
