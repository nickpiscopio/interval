import { Platform, Share } from "react-native";
import * as Sharing from "expo-sharing";
import ReactNativeBlobUtil from "react-native-blob-util";
import type { AlertOptions } from "../components/CustomAlertModal";
import { t } from "../i18n";
import { recordNonFatalError } from "./crashlyticsService";
import {
  INTERVAL_FILE_MIME_TYPE,
  buildIntervalFileName,
} from "../utils/timerSharing";

export interface WrittenIntervalFile {
  filePath: string;
  fileUri: string;
}

export interface ShareIntervalFileOptions {
  title: string;
  message: string;
  fileName: string;
  fileContent: string;
}

function normalizeFilePathForRead(uri: string): string {
  if (uri.startsWith("content://")) {
    return uri;
  }
  const stripped = uri.startsWith("file://") ? uri.slice("file://".length) : uri;
  try {
    return decodeURIComponent(stripped);
  } catch {
    return stripped;
  }
}

function buildEncodedFileUri(filePath: string): string {
  const withoutScheme = filePath.startsWith("file://")
    ? filePath.slice("file://".length)
    : filePath;
  const encodedPath = withoutScheme
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `file://${encodedPath}`;
}

export async function writeIntervalCacheFile(
  name: string,
  content: string
): Promise<WrittenIntervalFile> {
  const safeFileName = buildIntervalFileName(name);
  const cacheDir = ReactNativeBlobUtil.fs.dirs.CacheDir.replace(/\/+$/, "");
  const filePath = `${cacheDir}/${safeFileName}`;

  await ReactNativeBlobUtil.fs.writeFile(filePath, content, "utf8");

  const fileUri = buildEncodedFileUri(filePath);

  return { filePath, fileUri };
}

export async function readIntervalFileUri(uri: string): Promise<string> {
  const targetPath = normalizeFilePathForRead(uri);
  return ReactNativeBlobUtil.fs.readFile(targetPath, "utf8");
}

export async function shareIntervalFile({
  title,
  message,
  fileName,
  fileContent,
}: ShareIntervalFileOptions): ReturnType<typeof Share.share> {
  const { fileUri } = await writeIntervalCacheFile(fileName, fileContent);

  if (Platform.OS === "android") {
    await Sharing.shareAsync(fileUri, {
      mimeType: INTERVAL_FILE_MIME_TYPE,
      dialogTitle: title,
    });
    return {
      action: Share.sharedAction,
      activityType: undefined,
    };
  }

  return Share.share(
    {
      title,
      message,
      url: fileUri,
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
