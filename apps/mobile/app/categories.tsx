import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { TileGrid } from "../components/CategoryGrid";
import { CategoryTile } from "../components/CategoryTile";
import { FadeIn } from "../components/motion";
import { InlineRetry, SkeletonRows } from "../components/States";
import { useToast } from "../components/Toast";
import { Body, Button, ErrorText, Heading, Screen, SectionLabel, TextField } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useCategories } from "../lib/queries";
import type { Category } from "../lib/types";

export default function CategoriesScreen() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const categories = useCategories();
  const windowWidth = useWindowDimensions().width;
  const cols = windowWidth >= 600 ? 6 : windowWidth < 360 ? 3 : 4;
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

  function submit() {
    setError(null);
    if (!name.trim()) return setError("Name is required");
    add.mutate(name.trim());
  }

  return (
    <Screen safeTop={false} divider>
      <Heading>Categories</Heading>
      <Body muted>Every transaction gets one. Tap one when adding a transaction.</Body>
      <View style={{ gap: 8 }}>
        <TextField label="New category" value={name} onChangeText={setName} maxLength={40} onSubmitEditing={submit} placeholder="e.g. Pets" />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button title="Add category" icon="add" variant="secondary" onPress={submit} loading={add.isPending} />
      </View>
      <SectionLabel>Your categories</SectionLabel>
      {categories.isPending ? (
        <SkeletonRows count={6} />
      ) : categories.isError ? (
        <InlineRetry what="categories" onRetry={() => categories.refetch()} />
      ) : (
        <TileGrid
          cols={cols}
          items={categories.data.map((cat, i) => ({ cat, i }))}
          render={({ cat, i }, width) => (
            <FadeIn key={cat.id} index={i} style={{ width }}>
              <CategoryTile testID="category-row" name={cat.name} icon={cat.icon} color={cat.color} />
            </FadeIn>
          )}
        />
      )}
    </Screen>
  );
}
