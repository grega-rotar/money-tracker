export interface DefaultCategory {
  name: string;
  icon: string;
  color: string;
}

/** The 11 categories every new user starts with (PRD US-007), in display order. */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { name: "Groceries", icon: "cart", color: "#2E7D32" },
  { name: "Eating out", icon: "restaurant", color: "#EF6C00" },
  { name: "Transport", icon: "car", color: "#1565C0" },
  { name: "Housing", icon: "home", color: "#6A1B9A" },
  { name: "Subscriptions", icon: "repeat", color: "#C2185B" },
  { name: "Shopping", icon: "bag", color: "#00838F" },
  { name: "Health", icon: "heart", color: "#D32F2F" },
  { name: "Entertainment", icon: "film", color: "#F9A825" },
  { name: "Travel", icon: "airplane", color: "#0277BD" },
  { name: "Income", icon: "cash", color: "#388E3C" },
  { name: "Other", icon: "ellipsis", color: "#757575" },
];

export const UNCATEGORISED_LABEL = "Uncategorised";
