import { useCallback, useEffect, useRef } from "react";
import { AlertButton } from "../components/CustomAlertModal";
import { useAlert } from "../context/AlertContext";
import { t } from "../i18n";

export function buildValidationAlertButtons(
  onDiscard?: () => void
): AlertButton[] {
  if (!onDiscard) {
    return [{ text: t("common.ok"), style: "default" }];
  }
  return [
    {
      text: t("common.discard"),
      style: "destructive",
      onPress: onDiscard,
    },
    { text: t("common.ok"), style: "default" },
  ];
}

export interface BeforeRemoveEventLike {
  preventDefault: () => void;
  data: {
    action: any;
  };
}

export interface NavigationGuardLike {
  addListener?: (
    event: "beforeRemove",
    callback: (event: BeforeRemoveEventLike) => void
  ) => () => void;
  dispatch?: (action: any) => void;
  goBack: () => void;
}

export interface SaveOnBackContext {
  onDiscard: () => void;
}

interface UseUnsavedChangesGuardOptions {
  navigation: NavigationGuardLike;
  hasUnsavedChanges: boolean;
  onSave: (context?: SaveOnBackContext) => Promise<boolean> | boolean;
  autoSaveOnBack?: boolean;
  onBackExit?: () => Promise<void> | void;
}

export function useUnsavedChangesGuard({
  navigation,
  hasUnsavedChanges,
  onSave,
  autoSaveOnBack = false,
  onBackExit,
}: UseUnsavedChangesGuardOptions) {
  const { showAlert } = useAlert();
  const allowNextExitRef = useRef(false);
  const isAutoSavingRef = useRef(false);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;
  const autoSaveOnBackRef = useRef(autoSaveOnBack);
  autoSaveOnBackRef.current = autoSaveOnBack;
  const onBackExitRef = useRef(onBackExit);
  onBackExitRef.current = onBackExit;

  const allowNextExit = useCallback(() => {
    allowNextExitRef.current = true;
  }, []);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") {
      return;
    }

    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (allowNextExitRef.current) {
        allowNextExitRef.current = false;
        return;
      }

      const actionType = e.data?.action?.type;
      const isBackAction =
        !actionType || actionType === "GO_BACK" || actionType === "POP";

      if (onBackExitRef.current && isBackAction) {
        e.preventDefault();
        if (isAutoSavingRef.current) {
          return;
        }
        isAutoSavingRef.current = true;
        void Promise.resolve(onBackExitRef.current()).finally(() => {
          isAutoSavingRef.current = false;
        });
        return;
      }

      if (!hasUnsavedChangesRef.current) {
        return;
      }

      e.preventDefault();

      const proceedWithExit = () => {
        allowNextExitRef.current = true;
        if (typeof navigation.dispatch === "function") {
          navigation.dispatch(e.data.action);
        } else {
          navigation.goBack();
        }
      };

      if (autoSaveOnBackRef.current) {
        if (isAutoSavingRef.current) {
          return;
        }
        isAutoSavingRef.current = true;
        void Promise.resolve(onSaveRef.current({ onDiscard: proceedWithExit }))
          .then((didSave) => {
            if (didSave) {
              proceedWithExit();
            }
          })
          .finally(() => {
            isAutoSavingRef.current = false;
          });
        return;
      }

      showAlert({
        title: t("common.unsavedChangesTitle"),
        message: t("common.unsavedChangesMessage"),
        icon: "warning",
        showCloseButton: true,
        cancelable: true,
        buttons: [
          {
            text: t("common.discard"),
            style: "destructive",
            onPress: proceedWithExit,
          },
          {
            text: t("common.save"),
            style: "default",
            onPress: () => {
              void Promise.resolve(onSaveRef.current()).then((didSave) => {
                if (didSave) {
                  proceedWithExit();
                }
              });
            },
          },
        ],
      });
    });

    return unsubscribe;
  }, [navigation, showAlert]);

  return { allowNextExit };
}
