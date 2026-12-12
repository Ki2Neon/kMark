import { t } from "../../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelAppExit,
  completeAppExit,
  completeWindowClose,
  type ExitRequestKind,
  listenForAppExitRequests,
  listenForWindowCloseRequests,
  revealAppExitConfirmation,
} from "../../infra/appExit";
import { isTauri } from "../../runtime/runtime";

type UseConfirmSaveOnExitOptions = {
  readonly enabled: boolean;
  readonly isDirty: boolean;
  readonly onAutoSaveBeforeExit?: () => Promise<boolean>;
  readonly onDiscardConfirmed?: (request: ExitRequestKind) => void;
  readonly onBeforeExit?: () => Promise<void>;
  readonly onErrorRaise: (message: string) => void;
  readonly onSaveDocument: () => Promise<boolean>;
};

export type ConfirmSaveOnExitState = {
  readonly isOpen: boolean;
  readonly isSaving: boolean;
  readonly onCancel: () => void;
  readonly onDiscard: () => void;
  readonly onSave: () => void;
};

function toExitErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.length > 0
    ? error.message
    : t("終了処理に失敗しました。");
}

export function useConfirmSaveOnExit({
  enabled,
  isDirty,
  onAutoSaveBeforeExit,
  onDiscardConfirmed,
  onBeforeExit,
  onErrorRaise,
  onSaveDocument,
}: UseConfirmSaveOnExitOptions): ConfirmSaveOnExitState {
  const [pendingRequest, setPendingRequest] = useState<ExitRequestKind | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const enabledRef = useRef(enabled);
  const isDirtyRef = useRef(isDirty);
  const isSavingRef = useRef(isSaving);
  const onErrorRaiseRef = useRef(onErrorRaise);
  const onDiscardConfirmedRef = useRef(onDiscardConfirmed);
  const onBeforeExitRef = useRef(onBeforeExit);
  const onAutoSaveBeforeExitRef = useRef(onAutoSaveBeforeExit);
  const onSaveDocumentRef = useRef(onSaveDocument);
  const pendingRequestRef = useRef<ExitRequestKind | null>(pendingRequest);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);

  useEffect(() => {
    onErrorRaiseRef.current = onErrorRaise;
  }, [onErrorRaise]);

  useEffect(() => {
    onDiscardConfirmedRef.current = onDiscardConfirmed;
  }, [onDiscardConfirmed]);

  useEffect(() => {
    onBeforeExitRef.current = onBeforeExit;
  }, [onBeforeExit]);

  useEffect(() => {
    onAutoSaveBeforeExitRef.current = onAutoSaveBeforeExit;
  }, [onAutoSaveBeforeExit]);

  useEffect(() => {
    onSaveDocumentRef.current = onSaveDocument;
  }, [onSaveDocument]);

  useEffect(() => {
    pendingRequestRef.current = pendingRequest;
  }, [pendingRequest]);

  const completeExitRequest = useCallback(async (request: ExitRequestKind) => {
    await onBeforeExitRef.current?.();
    if (request === "app-exit") {
      await completeAppExit();
      return;
    }

    await completeWindowClose();
  }, []);

  const showExitConfirmation = useCallback((request: ExitRequestKind) => {
    pendingRequestRef.current = request;
    setPendingRequest(request);

    if (request === "app-exit") {
      void revealAppExitConfirmation().catch((error) => {
        onErrorRaiseRef.current(toExitErrorMessage(error));
      });
    }
  }, []);

  const handleExitRequest = useCallback((request: ExitRequestKind) => {
    if (!enabledRef.current || pendingRequestRef.current !== null) {
      return;
    }

    const autoSave = onAutoSaveBeforeExitRef.current;
    if (autoSave !== undefined) {
      pendingRequestRef.current = request;
      void (async () => {
        try {
          if (await autoSave()) {
            await completeExitRequest(request);
            pendingRequestRef.current = null;
            return;
          }
        } catch (error) {
          onErrorRaiseRef.current(toExitErrorMessage(error));
        }
        showExitConfirmation(request);
      })();
      return;
    }

    if (isDirtyRef.current) {
      showExitConfirmation(request);
      return;
    }

    void completeExitRequest(request).catch((error) => {
      onErrorRaiseRef.current(toExitErrorMessage(error));
    });
  }, [completeExitRequest, showExitConfirmation]);

  useEffect(() => {
    let disposed = false;
    let unlistenAppExit: (() => void) | null = null;
    let unlistenWindowClose: (() => void) | null = null;

    void listenForAppExitRequests(() => {
      handleExitRequest("app-exit");
    }).then((unlisten) => {
      if (disposed) {
        unlisten();
        return;
      }

      unlistenAppExit = unlisten;
    }).catch((error) => {
      onErrorRaiseRef.current(toExitErrorMessage(error));
    });

    void listenForWindowCloseRequests(() => {
      handleExitRequest("window-close");
    }).then((unlisten) => {
      if (disposed) {
        unlisten();
        return;
      }

      unlistenWindowClose = unlisten;
    }).catch((error) => {
      onErrorRaiseRef.current(toExitErrorMessage(error));
    });

    return () => {
      disposed = true;
      unlistenAppExit?.();
      unlistenWindowClose?.();
    };
  }, [handleExitRequest]);

  useEffect(() => {
    if (isTauri()) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!enabledRef.current || !isDirtyRef.current) {
        return;
      }

      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  const handleCancel = useCallback(() => {
    if (isSavingRef.current) {
      return;
    }

    const request = pendingRequestRef.current;
    pendingRequestRef.current = null;
    setPendingRequest(null);

    if (request === "app-exit") {
      void cancelAppExit().catch((error) => {
        onErrorRaiseRef.current(toExitErrorMessage(error));
      });
    }
  }, []);

  const handleDiscard = useCallback(() => {
    const request = pendingRequestRef.current;

    if (request === null || isSavingRef.current) {
      return;
    }

    pendingRequestRef.current = null;
    isDirtyRef.current = false;
    setPendingRequest(null);
    onDiscardConfirmedRef.current?.(request);
    void completeExitRequest(request).catch((error) => {
      onErrorRaiseRef.current(toExitErrorMessage(error));
    });
  }, [completeExitRequest]);

  const handleSave = useCallback(() => {
    const request = pendingRequestRef.current;

    if (request === null || isSavingRef.current) {
      return;
    }

    setIsSaving(true);
    isSavingRef.current = true;

    void onSaveDocumentRef.current()
      .then((saved) => {
        if (!saved) {
          return;
        }

        pendingRequestRef.current = null;
        setPendingRequest(null);
        void completeExitRequest(request).catch((error) => {
          onErrorRaiseRef.current(toExitErrorMessage(error));
        });
      })
      .catch((error) => {
        onErrorRaiseRef.current(toExitErrorMessage(error));
      })
      .finally(() => {
        isSavingRef.current = false;
        setIsSaving(false);
      });
  }, [completeExitRequest]);

  return {
    isOpen: pendingRequest !== null,
    isSaving,
    onCancel: handleCancel,
    onDiscard: handleDiscard,
    onSave: handleSave,
  };
}
