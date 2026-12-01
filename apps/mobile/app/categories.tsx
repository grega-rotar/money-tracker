import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { InlineRetry, SkeletonRows } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ErrorText, Heading, Screen, TextField } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useCategories } from "../lib/queries";
import { useColors } from "../lib/theme";
import type { Category } from "../lib/types";

export default function CategoriesScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const toast = useToast();
  const categories = useCategories();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: (n: string) => api<Category>("/categories", { method: "POST", body: { name: n } }),
    onSuccess: async () => {
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast("Category added");
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });

  return (
    <Screen>
      <Heading>Categories</Heading>
      <TextField label="New category" value={name} onChangeText={setName} maxLength={40} onSubmitEditing={() => add.mutate(name)} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button
        title="Add category"
        onPress={() => {
          setError(null);
          if (!name.trim()) return setError("Name is required");
          add.mutate(name.trim());
        }}
        loading={add.isPending}
      />
      {categories.isPending ? (
        <SkeletonRows count={6} />
      ) : categories.isError ? (
        <InlineRetry what="categories" onRetry={() => categories.refetch()} />
      ) : (
        <View style={[styles.list, { borderColor: c.border }]}>
          {categories.data.map((cat) => (
            <View key={cat.id} testID="category-row" style={[styles.row, { borderColor: c.border }]}>
              <View style={[styles.dot, { backgroundColor: cat.color }]} />
              <Text style={{ color: c.text, fontSize: 16 }}>{cat.name}</Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
