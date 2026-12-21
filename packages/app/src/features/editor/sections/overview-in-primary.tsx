import { useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { useEditorStore } from "@/stores/editor";

/**
 * Card settings on a second version of the same language (副). The outward
 * settings belong to the language's main version (主), so this page only says
 * so and opens that version. It used to vanish from the list on a 副, which
 * read as the page having disappeared.
 */
export function OverviewInPrimaryNote() {
  const { t } = useTranslation("editor");
  const router = useRouter();
  const serverWorldId = useEditorStore((s) => s.serverWorldId);
  const variants = useEditorStore((s) => s.variants);
  const readOnlyInspect = useEditorStore((s) => s.readOnlyInspect);
  const current = variants.find((v) => v.id === serverWorldId);
  const primary = current
    ? variants.find((v) => v.isPrimaryVariant && (v.language ?? "") === (current.language ?? ""))
    : undefined;

  const openPrimary = async () => {
    if (!primary) return;
    const store = useEditorStore.getState();
    if (store.loadingWorld || store.saving) return;
    if (store.isDirty && !(await store.saveDraft())) return;
    router.navigate({ to: "/app/worlds/$worldId/edit", params: { worldId: primary.id } });
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-10 text-center" data-testid="overview-in-primary">
      <div>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent">
          <FileText className="h-5 w-5 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{t("shell.overviewInPrimary")}</p>
        {primary && !readOnlyInspect && (
          <button
            type="button"
            onClick={() => void openPrimary()}
            className="mt-4 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("shell.openPrimary")}
          </button>
        )}
      </div>
    </div>
  );
}
