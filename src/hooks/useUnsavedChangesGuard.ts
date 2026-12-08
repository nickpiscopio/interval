import { useCallback, useEffect, useRef } from "react";
import { useAlert } from "../context/AlertContext";
import { t } from "../i18n";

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

interface UseUnsavedChangesGuardOptions {
  navigation: NavigationGuardLike;
  hasUnsavedChanges: boolean;
  onSave: () => Promise<boolean> | boolean;
}

export function useUnsavedChangesGuard({
  navigation,
  hasUnsavedChanges,
  onSave,
}: UseUnsavedChangesGuardOptions) {
  const { showAlert } = useAlert();
  const allowNextExitRef = useRef(false);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;

  const allowNextExit = useCallback(() => {
    allowNextExitRef.current = true;
  }, []);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") {
      return;
    }

    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (allowNextExitRef.current || !hasUnsavedChangesRef.current) {
        allowNextExitRef.current = false;
        return;
      }

      e.preventDefault();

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
            onPress: () => {
              allowNextExitRef.current = true;
              if (typeof navigation.dispatch === "function") {
                navigation.dispatch(e.data.action);
              } else {
                navigation.goBack();
              }
            },
          },
          {
            text: t("common.save"),
            style: "default",
            onPress: () => {
              void Promise.resolve(onSaveRef.current()).then((didSave) => {
                if (didSave) {
                  allowNextExitRef.current = true;
                  if (typeof navigation.dispatch === "function") {
                    navigation.dispatch(e.data.action);
                  } else {
                    navigation.goBack();
                  }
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
