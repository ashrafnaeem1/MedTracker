import { unitLabel } from "./doseUnits";
import type { Medicine, MedicineStock, MedicineType } from "./medicine";

export type StockLevel = "ok" | "low" | "empty";

export function defaultLowThreshold(type: MedicineType): number {
  return type === "Syrup" || type === "Injection" ? 30 : 5;
}

export function defaultInitialStock(type: MedicineType): number {
  return type === "Syrup" || type === "Injection" ? 100 : 30;
}

export function stockUnitLabel(type: MedicineType): string {
  return unitLabel(type) || "dose(s)";
}

export function roundStock(value: number): number {
  return Math.round(Math.max(0, value) * 100) / 100;
}

export function formatStock(amount: number, type: MedicineType): string {
  return `${roundStock(amount)} ${stockUnitLabel(type)}`;
}

export function getStockLevel(stock: MedicineStock): StockLevel {
  if (stock.remaining <= 0) return "empty";
  if (stock.remaining <= stock.lowThreshold) return "low";
  return "ok";
}

export function estimatedDaysRemaining(medicine: Medicine): number | null {
  if (!medicine.stock) return null;
  if (medicine.stock.remaining <= 0) return 0;

  const dailyTotal = medicine.doses.reduce((sum, d) => sum + (d.amount > 0 ? d.amount : 0), 0);
  if (dailyTotal <= 0) return null;

  const activeDaysPerWeek =
    medicine.repeat.kind === "weekly" ? Math.max(1, medicine.repeat.days.length) : 7;
  const averagePerDay = (dailyTotal * activeDaysPerWeek) / 7;
  if (averagePerDay <= 0) return null;

  return Math.floor(medicine.stock.remaining / averagePerDay);
}

export function adjustMedicineStock(
  medicine: Medicine,
  delta: number,
  now: Date = new Date(),
): Medicine {
  if (!medicine.stock) return medicine;
  return {
    ...medicine,
    stock: {
      ...medicine.stock,
      remaining: roundStock(medicine.stock.remaining + delta),
    },
    updatedAt: now.toISOString(),
  };
}
