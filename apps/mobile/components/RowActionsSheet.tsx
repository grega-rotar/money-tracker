import { useState } from "react";
import type { Transaction } from "../lib/types";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./ui";

/**
 * Quick actions for one transaction (PRD playful redesign UI-009a, §8.6): opened by a
 * long-press, or a right-click on web. Bank rows cannot be deleted, so they get no Delete.
 */
export function RowActionsSheet({
  tx,
  onClose,
  onEdit,
  onChangeCategory,
  onDelete,
}: {
  tx: Transaction | null;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onChangeCategory: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}) {
  // Keep the last row while the sheet slides away, so the title doesn't blank out.
  const [last, setLast] = useState(tx);
  if (tx && tx !== last) setLast(tx);
  const shown = tx ?? last;
  return (
    <BottomSheet visible={Boolean(tx)} onClose={onClose} title={shown?.description ?? ""} titleLines={1} testID="row-actions">
      {shown ? (
        <>
          <Button title="Edit" variant="secondary" onPress={() => onEdit(shown)} />
          <Button title="Change category" variant="secondary" onPress={() => onChangeCategory(shown)} />
          {shown.source === "bank" ? null : <Button title="Delete" variant="danger" onPress={() => onDelete(shown)} />}
        </>
      ) : null}
    </BottomSheet>
  );
}
