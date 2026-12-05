import { useTranslation } from "react-i18next";
import { enGB, hr, type Locale } from "date-fns/locale";

/** date-fns locale matching the active i18n language. */
export function useDateLocale(): Locale {
    const { i18n } = useTranslation();
    return i18n.language?.startsWith("hr") ? hr : enGB;
}
