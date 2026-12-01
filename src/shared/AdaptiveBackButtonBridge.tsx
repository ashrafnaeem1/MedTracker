import { App } from "@capacitor/app";
import { useEffect } from "react";
import { isNative } from "./nativeReminders";

export default function AdaptiveBackButtonBridge() {
  useEffect(() => {
    if (!isNative()) {
      return;
    }

    const listener = App.addListener("backButton", async () => {
      // 1. Escape topmost child overlay (Modal, ActionSheet, Alert, Popover)
      try {
        const overlays = document.querySelectorAll<
          HTMLIonModalElement | HTMLIonAlertElement | HTMLIonActionSheetElement
        >(
          "ion-modal.show-modal, ion-action-sheet.show-action-sheet, ion-alert.show-alert, ion-popover.show-popover",
        );
        if (overlays.length > 0) {
          const topOverlay = overlays[overlays.length - 1];
          if (topOverlay && typeof topOverlay.dismiss === "function") {
            void topOverlay.dismiss();
            return;
          }
        }
      } catch (e) {
        console.warn("Error dismissing overlay on back button:", e);
      }

      // 2. Return to Today's date if viewing another date on Schedule timeline
      let dateHandled = false;
      const backEvent = new CustomEvent("medtracker:back", {
        cancelable: true,
        detail: {
          onHandled: () => {
            dateHandled = true;
          },
        },
      });
      window.dispatchEvent(backEvent);

      if (backEvent.defaultPrevented || dateHandled) {
        return;
      }

      // Back is strictly an escape key (child overlay or date reset).
      // No route tab switching, no history popping, no exit confirmation popup.
    });

    return () => {
      void listener.then((h) => h.remove());
    };
  }, []);

  return null;
}
