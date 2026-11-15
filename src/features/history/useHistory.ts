import { useCallback, useEffect, useState } from "react";
import { toIsoDate } from "../../domain/date";
import type { SlotRef } from "../../domain/doseLog";
import {
  buildHistoryItems,
  groupHistoryByDate,
  type ResolvedHistoryItem,
} from "../../domain/history";
import { appActions } from "../../shared/actions";
import { subscribe } from "../../shared/events";
import { doseLogRepository } from "../../storage/doseLogRepository";
import { medicineRepository } from "../../storage/medicineRepository";

export function useHistory(now: Date) {
  const [items, setItems] = useState<ResolvedHistoryItem[]>([]);
  const [query, setQuery] = useState("");

  const refresh = useCallback(() => {
    const logs = doseLogRepository.list();
    const medicines = medicineRepository.list();
    setItems(buildHistoryItems(logs, medicines));
  }, []);

  useEffect(() => {
    refresh();
    const unsubscribe = subscribe(() => {
      refresh();
    });
    return unsubscribe;
  }, [refresh]);

  const filteredItems = items.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase().trim();
    return (
      item.medicineName.toLowerCase().includes(q) ||
      item.medicineFormula.toLowerCase().includes(q) ||
      (item.label && item.label.toLowerCase().includes(q))
    );
  });

  const today = toIsoDate(now);
  const grouped = groupHistoryByDate(filteredItems, today);

  function undo(ref: SlotRef) {
    appActions.undoDose(ref);
    refresh();
  }

  return {
    items: filteredItems,
    totalCount: items.length,
    todayCount: items.filter((i) => i.date === today).length,
    grouped,
    query,
    setQuery,
    undo,
    refresh,
  };
}
