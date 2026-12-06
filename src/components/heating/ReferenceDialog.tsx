import * as Dialog from "@radix-ui/react-dialog";
import { BookOpen, ExternalLink, FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CODE_GROUPS, MANUALS, codeText } from "@/lib/codes";
import { DEFAULT_MOISTURE, WOOD_TYPES, woodKwhPerKg, woodKwhPerStackedM3 } from "@/lib/energy";
import { formatValue } from "@/lib/format";

/** Discreet header button opening the manufacturer manuals and the code reference. */
export function ReferenceDialog() {
  const { t, i18n } = useTranslation();

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          aria-label={t("reference.open")}
          title={t("reference.open")}
          className="p-1.5 rounded text-muted-foreground/60 hover:text-muted-foreground hover:bg-secondary transition-colors"
        >
          <BookOpen className="w-4 h-4" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="glass-card fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 flex-col p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold text-foreground">{t("reference.title")}</Dialog.Title>
            <Dialog.Close asChild>
              <button aria-label={t("reference.close")} className="p-1.5 rounded hover:bg-secondary transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </Dialog.Close>
          </div>

          <div className="overflow-y-auto pr-1">
            <h4 className="mb-2 text-xs font-medium text-muted-foreground">{t("reference.manuals")}</h4>
            <ul className="mb-5 space-y-2">
              {MANUALS.map((manual) => (
                <li key={manual.id}>
                  <a
                    href={manual.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-border/60 bg-secondary/30 px-3 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-primary" />
                    <span className="flex-1">{t(`reference.${manual.id}`)}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </a>
                </li>
              ))}
            </ul>

            <h4 className="mb-2 text-xs font-medium text-muted-foreground">{t("reference.codes")}</h4>
            <div className="space-y-2">
              {CODE_GROUPS.map((group) => (
                <details key={group.id} className="group rounded-xl border border-border/60 bg-secondary/20 px-3 py-2">
                  <summary className="cursor-pointer select-none text-sm font-medium text-foreground">
                    {t(`reference.${group.id}`)}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">{Object.keys(group.codes).length}</span>
                  </summary>
                  <dl className="mt-2 space-y-1.5 pb-1">
                    {Object.entries(group.codes).map(([code, text]) => (
                      <div key={code} className="flex gap-3 text-xs">
                        <dt className="w-12 shrink-0 font-mono font-semibold text-foreground">{code}</dt>
                        <dd className="text-muted-foreground">{codeText(text, i18n.language)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ))}
              <details className="group rounded-xl border border-border/60 bg-secondary/20 px-3 py-2">
                <summary className="cursor-pointer select-none text-sm font-medium text-foreground">
                  {t("energy.woodTable")}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{WOOD_TYPES.length}</span>
                </summary>
                <table className="mt-2 w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-1 font-medium">{t("energy.wood")}</th>
                      <th className="py-1 text-right font-medium">kWh/kg</th>
                      <th className="py-1 text-right font-medium">kWh/{t("energy.stackedM3")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {WOOD_TYPES.map((wood) => (
                      <tr key={wood.id} className="border-t border-border/40">
                        <td className="py-1 font-medium text-foreground">
                          {wood.name[i18n.language.startsWith("hr") ? "hr" : "en"]}
                        </td>
                        <td className="py-1 text-right tabular-nums text-muted-foreground">
                          {formatValue(woodKwhPerKg(wood, DEFAULT_MOISTURE))}
                        </td>
                        <td className="py-1 text-right tabular-nums text-muted-foreground">
                          {Math.round(woodKwhPerStackedM3(wood, DEFAULT_MOISTURE) / 10) * 10}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 pb-1 text-[11px] leading-snug text-muted-foreground">
                  {t("energy.woodTableHint", { pct: DEFAULT_MOISTURE })}
                </p>
              </details>
            </div>
            <p className="mt-4 text-[11px] leading-snug text-muted-foreground">{t("reference.source")}</p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
