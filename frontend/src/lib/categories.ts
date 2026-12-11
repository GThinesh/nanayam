import type { Category, CategoryKind } from "../types";

const PALETTE = ["#2e6a4d", "#1d5a6b", "#a9762a", "#9e3f2c", "#52615c"];

export function categoryColor(category: Category | undefined): string {
  if (!category) return "#52615c";
  if (category.color) return category.color;
  let hash = 0;
  for (const character of category.id) {
    hash = (hash * 31 + character.charCodeAt(0)) % 1000;
  }
  return PALETTE[hash % PALETTE.length];
}

export function categoryKindLabel(kind: CategoryKind): string {
  if (kind === "INCOME") return "Income";
  if (kind === "EXPENSE") return "Expense";
  return "Transfer";
}
