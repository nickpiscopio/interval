import { Share } from "react-native";
import type { AlertOptions } from "../components/CustomAlertModal";
import { t } from "../i18n";
import { recordNonFatalError } from "./crashlyticsService";

export interface ShareWorkoutLinkOptions {
  title: string;
  message: string;
}

export async function shareWorkoutLink({
  title,
  message,
}: ShareWorkoutLinkOptions): ReturnType<typeof Share.share> {
  return Share.share(
    {
      title,
      message,
    },
    {
      dialogTitle: title,
      subject: title,
    }
  );
}

export function handleShareError(
  error: unknown,
  context: string,
  showAlert: (options: AlertOptions) => void
): void {
  recordNonFatalError(error, context);
  showAlert({
    title: t("common.shareErrorTitle"),
    message: t("common.shareErrorMessage"),
    buttons: [{ text: t("common.ok"), style: "default" }],
  });
}
