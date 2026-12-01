export interface DefaultCategory {
  name: string;
  icon: string;
  color: string;
}

/**
 * The 11 categories every new user starts with (PRD US-007), in display order. Colours
 * come from a categorical palette checked for colour-blind separation; colour follows
 * the category, never its rank in a chart.
 */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { name: "Groceries", icon: "cart", color: "#008a17" },
  { name: "Eating out", icon: "restaurant", color: "#f47230" },
  { name: "Transport", icon: "car", color: "#257de0" },
  { name: "Housing", icon: "home", color: "#6a4ce2" },
  { name: "Subscriptions", icon: "repeat", color: "#ec4647" },
  { name: "Shopping", icon: "bag", color: "#00b894" },
  { name: "Health", icon: "heart", color: "#ee7fac" },
  { name: "Entertainment", icon: "film", color: "#f2a600" },
  { name: "Travel", icon: "airplane", color: "#1b64be" },
  { name: "Income", icon: "cash", color: "#006c10" },
  { name: "Other", icon: "ellipsis", color: "#757575" },
];

export const UNCATEGORISED_LABEL = "Uncategorised";
