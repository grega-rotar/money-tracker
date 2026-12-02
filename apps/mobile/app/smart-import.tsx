import Ionicons from "@expo/vector-icons/Ionicons";
import { formatSignedMoney } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, ZoomIn } from "react-native-reanimated";
import Svg, { Line } from "react-native-svg";
import { AiConsent } from "../components/ai/AiConsent";
import { Badge } from "../components/Badge";
import { AiMark } from "../components/brand/AiMark";
import { Clink } from "../components/brand/Clink";
import { Confetti } from "../components/brand/Confetti";
import { BottomSheet } from "../components/BottomSheet";
import { CategoryGrid } from "../components/CategoryGrid";
import { DropZone } from "../components/import/DropZone";
import { ReviewRowItem } from "../components/import/ReviewRowItem";
import { RowEditorSheet } from "../components/import/RowEditorSheet";
import { MerchantAvatar } from "../components/MerchantAvatar";
import { FadeIn, PressableScale, Thinking } from "../components/motion";
import { AccountPills } from "../components/Pill";
import { SegmentedControl } from "../components/SegmentedControl";
import { EmptyState, InlineRetry, SkeletonCard } from "../components/States";
import { Body, Button, Card, ErrorText, LinkText, ListGroup, MODAL_SAFE_TOP, Screen, SectionLabel, SheetHeader } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { easings, haptics, useMotionEnabled } from "../lib/motion";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useAiStatus, useCategories } from "../lib/queries";
import {
  applyAccount,
  checkFile,
  commitEdits,
  detectedAccountId,
  mainMonth,
  merchantKey,
  needsCheck,
  PICKER_TYPES,
  toReviewRows,
  type PickedFile,
  type ReviewRow,
  takeHandoff,
} from "../lib/smart-import";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import type { Account, Category, SmartImportDraft } from "../lib/types";

type Result = { imported: number; duplicates: number; skipped: number; left: number; month: string | null };
type Filter = "all" | "check" | "dupes";

const ANALYSE_STEPS = ["Reading your file", "Finding transactions", "Sorting into categories"];
/** The active path node's pulse (PRD UI-012): scale 1 → 1.06 and back, one loop every 900 ms. */
const ANALYSE_PULSE = { scale: 1.06, loop: 900 } as const;

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function fileIcon(name: string, fileType?: string) {
  const t = (fileType ?? name).toLowerCase();
  if (/pdf/.test(t)) return "document-text-outline" as const;
  if (/png|jpe?g|webp|gif|image/.test(t)) return "image-outline" as const;
  return "grid-outline" as const;
}

function FileChip({ name, fileType }: { name: string; fileType?: string }) {
  const c = useColors();
  return (
    <View style={[styles.fileChip, { backgroundColor: c.surface2 }]}>
      <Ionicons name={fileIcon(name, fileType)} size={18} color={c.muted} />
      <Text numberOfLines={1} style={[type.callout, { color: c.text, flexShrink: 1 }]}>
        {name}
      </Text>
    </View>
  );
}

/* ------------------------------ Step 2 ------------------------------ */

/** One node of the analysing path: done (Grape with a check), active (pulsing ai ring) or pending. */
function StepNode({ index, state }: { index: number; state: "done" | "active" | "pending" }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const scale = useSharedValue(1);
  const active = state === "active";
  useEffect(() => {
    cancelAnimation(scale);
    scale.value = 1;
    if (!motion || !active) return;
    const half = ANALYSE_PULSE.loop / 2;
    scale.value = withRepeat(
      withSequence(
        withTiming(ANALYSE_PULSE.scale, { duration: half, easing: easings.inOut }),
        withTiming(1, { duration: half, easing: easings.inOut }),
      ),
      -1,
    );
    return () => cancelAnimation(scale);
  }, [motion, active, scale]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const look =
    state === "done"
      ? { backgroundColor: c.primary, borderColor: c.primary, borderWidth: 3 }
      : active
        ? { backgroundColor: c.surface, borderColor: c.ai, borderWidth: 3 }
        : { backgroundColor: c.surface, borderColor: c.outline, borderWidth: 3 };
  return (
    <Animated.View testID={`analyse-node-${index}`} style={[styles.node, look, motion && active ? pulse : null]}>
      {state === "done" ? (
        <Animated.View entering={motion ? ZoomIn.duration(200) : undefined}>
          <Ionicons testID="analyse-check" name="checkmark" size={22} color={c.onPrimary} />
        </Animated.View>
      ) : active ? (
        <View style={[styles.nodeDot, { backgroundColor: c.ai }]} />
      ) : null}
    </Animated.View>
  );
}

/** The 4 px dashed `outline` track between two path nodes. */
function PathTrack() {
  const c = useColors();
  return (
    <View testID="analyse-track" style={styles.track}>
      <Svg width={4} height={20}>
        <Line testID="analyse-track-line" x1={2} y1={0} x2={2} y2={20} stroke={c.outline} strokeWidth={4} strokeDasharray="4 4" />
      </Svg>
    </View>
  );
}

export function Analysing({ fileName, fileType, onCancel }: { fileName: string; fileType?: string; onCancel: () => void }) {
  const c = useColors();
  const [done, setDone] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setDone(1), 1500);
    const b = setTimeout(() => setDone(2), 4000);
    const s = setTimeout(() => setSlow(true), 10_000);
    return () => [a, b, s].forEach(clearTimeout);
  }, []);
  return (
    <View testID="smart-import-analysing" style={styles.centre}>
      <Thinking size={56} label="Reading your file…" />
      <View style={{ alignItems: "center", alignSelf: "stretch" }}>
        <FileChip name={fileName} fileType={fileType} />
      </View>
      <Card style={{ alignSelf: "stretch" }}>
        {ANALYSE_STEPS.map((label, i) => (
          <Fragment key={label}>
            {i > 0 ? <PathTrack /> : null}
            <View style={styles.stepRow}>
              <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
                <StepNode index={i} state={i < done ? "done" : i === done ? "active" : "pending"} />
              </View>
              <Text style={[type.body, { color: i <= done ? c.text : c.muted, fontWeight: i === done ? "600" : "400", flex: 1 }]}>{label}</Text>
            </View>
          </Fragment>
        ))}
      </Card>
      <Text style={[type.caption, { color: c.muted, textAlign: "center" }]}>
        {slow ? "Still working. Long statements are read in parts and can take a few minutes." : "This can take a minute, longer for long statements."}
      </Text>
      <Button title="Cancel" variant="ghost" onPress={onCancel} />
    </View>
  );
}

/* ------------------------------ Step 3 ------------------------------ */

function Review({
  draft,
  rows,
  setRows,
  accounts,
  categories,
  filter,
  setFilter,
}: {
  draft: SmartImportDraft;
  rows: ReviewRow[];
  setRows: (fn: (rows: ReviewRow[]) => ReviewRow[]) => void;
  accounts: Account[];
  categories: Category[];
  filter: Filter;
  setFilter: (f: Filter) => void;
}) {
  const c = useColors();
  const [editing, setEditing] = useState<ReviewRow | null>(null);
  const [picking, setPicking] = useState<ReviewRow | null>(null);
  const [bulk, setBulk] = useState<{ key: string; name: string; categoryId: string; count: number } | null>(null);
  const byId = useMemo(() => new Map(categories.map((cat) => [cat.id, cat])), [categories]);
  const detected = useMemo(() => detectedAccountId(draft.rows ?? []), [draft.rows]);
  const chosen = detectedAccountId(rows);
  const chosenAccount = accounts.find((a) => a.id === chosen);
  const toCheck = rows.filter(needsCheck).length;
  const dupes = rows.filter((r) => r.duplicate).length;
  const transfers = rows.filter((r) => r.isTransfer).length;
  const shown = rows.filter((r) => (filter === "check" ? needsCheck(r) : filter === "dupes" ? Boolean(r.duplicate) : true));
  const update = (i: number, patch: Partial<ReviewRow>) => setRows((rs) => rs.map((r) => (r.i === i ? { ...r, ...patch } : r)));

  function pickCategory(row: ReviewRow, categoryId: string) {
    haptics.selection();
    update(row.i, { categoryId, categorySource: categoryId !== row.categoryId ? null : row.categorySource, edited: true });
    setPicking(null);
    const key = merchantKey(row);
    const same = rows.filter((r) => merchantKey(r) === key);
    if (same.length > 1 && same.some((r) => r.i !== row.i && r.categoryId !== categoryId)) {
      setBulk({ key, name: row.merchant || row.description, categoryId, count: same.length });
    } else setBulk(null);
  }

  const docLine = [draft.document?.institution, draft.document?.accountLabel].filter(Boolean).join(" · ");
  return (
    <View testID="smart-import-review" style={{ gap: 16 }}>
      <FadeIn style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={[type.title2, { color: c.text }]}>
          {`${plural(rows.length, "transaction")} found`}
        </Text>
        <View style={styles.badges}>
          {docLine ? <Badge label={docLine} tone="ai" art={<AiMark size={14} decorative />} /> : null}
          {toCheck ? <Badge label={`${toCheck} to check`} tone="warning" /> : null}
          {dupes ? <Badge label={`${dupes} already added`} /> : null}
          {transfers ? <Badge label={plural(transfers, "transfer")} /> : null}
        </View>
        <FileChip name={draft.filename} fileType={draft.fileType} />
      </FadeIn>

      {draft.warnings.map((w) => (
        <View key={w} style={[styles.note, { backgroundColor: c.warningSoft }]}>
          <Ionicons name="alert-circle-outline" size={18} color={c.warning} />
          <Text style={[type.callout, { color: c.text, flex: 1, fontWeight: "400" }]}>{w}</Text>
        </View>
      ))}
      {draft.skipped ? <Text style={[type.caption, { color: c.muted }]}>{`${plural(draft.skipped, "row")} skipped (pending or reverted)`}</Text> : null}

      <View style={{ gap: 8 }}>
        <View style={styles.badges}>
          <Text style={[type.caption, { color: c.muted }]}>Account</Text>
          {chosen && chosen === detected ? <Badge label="Detected" tone="ai" art={<AiMark size={14} decorative />} /> : null}
        </View>
        <AccountPills
          accounts={accounts}
          value={chosen}
          showLabel={false}
          scroll
          onChange={(id) => {
            const a = accounts.find((x) => x.id === id);
            if (a) setRows((rs) => applyAccount(rs, a));
          }}
        />
        {chosenAccount && draft.document?.currency && draft.document.currency !== chosenAccount.currency ? (
          <Text style={[type.caption, { color: c.muted }]}>
            {`This file is in ${draft.document.currency}, ${chosenAccount.name} is in ${chosenAccount.currency}.`}
          </Text>
        ) : null}
      </View>

      <SegmentedControl<Filter>
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "check", label: `To check (${toCheck})` },
          { value: "dupes", label: `Duplicates (${dupes})` },
        ]}
      />

      {bulk ? (
        <FadeIn>
          <Button
            title={`Set category for all ${bulk.name} (${bulk.count})`}
            icon="color-wand-outline"
            variant="secondary"
            onPress={() => {
              setRows((rs) => rs.map((r) => (merchantKey(r) === bulk.key ? { ...r, categoryId: bulk.categoryId, categorySource: r.categoryId === bulk.categoryId ? r.categorySource : null, edited: true } : r)));
              setBulk(null);
            }}
          />
        </FadeIn>
      ) : null}

      {shown.length ? (
        <ListGroup inset={16}>
          {shown.map((r, index) => (
            <ReviewRowItem
              key={r.i}
              row={r}
              index={index}
              category={r.categoryId ? byId.get(r.categoryId) : undefined}
              onToggle={() => update(r.i, { include: !r.include })}
              onEdit={() => setEditing(r)}
              onPickCategory={() => setPicking(r)}
            />
          ))}
        </ListGroup>
      ) : (
        <View style={[styles.note, { backgroundColor: c.incomeSoft }]}>
          <Ionicons name="checkmark-circle" size={18} color={c.income} />
          <Text style={[type.callout, { color: c.text, flex: 1 }]}>{filter === "check" ? "Nothing left to check." : "No duplicates."}</Text>
        </View>
      )}

      <BottomSheet visible={Boolean(picking)} onClose={() => setPicking(null)} title="Pick a category" testID="category-sheet">
        {picking ? (
          <CategoryGrid categories={categories} value={picking.categoryId} showLabel={false} limit={99} onChange={(id) => pickCategory(picking, id)} />
        ) : null}
      </BottomSheet>
      <RowEditorSheet
        row={editing}
        categories={categories}
        accounts={accounts}
        onClose={() => setEditing(null)}
        onSave={(r) => {
          setRows((rs) => rs.map((x) => (x.i === r.i ? r : x)));
          setEditing(null);
        }}
      />
    </View>
  );
}

/* ------------------------------ Step 5 ------------------------------ */

function Done({ result, onAnother }: { result: Result; onAnother: () => void }) {
  const c = useColors();
  return (
    <View testID="smart-import-result" style={styles.centre}>
      <AiMark size={72} state="done" />
      <View style={{ alignItems: "center" }}>
        <Text style={[type.displaySm, { color: c.text }]}>{result.imported}</Text>
        <Text style={[type.headline, { color: c.text }]}>{result.imported === 1 ? "transaction added" : "transactions added"}</Text>
      </View>
      <Body muted style={{ textAlign: "center" }}>
        {`${result.imported} added · ${plural(result.duplicates, "duplicate")} skipped · ${result.left} left out`}
      </Body>
      <View style={{ alignSelf: "stretch", gap: 8 }}>
        <Button
          title="See transactions"
          onPress={() => {
            if (router.canDismiss?.()) router.dismissAll();
            router.navigate({ pathname: "/transactions", params: result.month ? { month: result.month } : {} });
          }}
        />
        <Button title="Import another file" variant="secondary" onPress={onAnother} />
        <Button title="Done" variant="ghost" onPress={close} />
      </View>
    </View>
  );
}

/* ------------------------------ Screen ------------------------------ */

export default function SmartImportScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const ai = useAiStatus();
  const accounts = useAccounts();
  const categories = useCategories();
  // A CSV the Revolut quick import couldn't read arrives here and starts straight away.
  const [handoff] = useState(takeHandoff);
  const [preferred, setPreferred] = useState<string | null>(handoff?.accountId ?? null);
  const [file, setFile] = useState<PickedFile | null>(handoff?.file ?? null);
  const [error, setError] = useState<string | null>(null);
  const [awaitingConsent, setAwaitingConsent] = useState<PickedFile | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [rows, setRowsState] = useState<ReviewRow[] | null>(null);
  const [rowsFor, setRowsFor] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [result, setResult] = useState<Result | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const setRows = useCallback((fn: (rows: ReviewRow[]) => ReviewRow[]) => setRowsState((rs) => (rs ? fn(rs) : rs)), []);

  const drafts = useQuery({
    queryKey: ["smart-imports"],
    queryFn: () => api<{ items: { id: string; filename: string; status: string; createdAt: string; rowCount: number }[] }>("/imports/smart"),
    enabled: ai.available,
  });
  const draft = useQuery({
    queryKey: ["smart-import", draftId],
    queryFn: () => api<SmartImportDraft>(`/imports/smart/${draftId}`),
    enabled: Boolean(draftId),
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === "processing" ? 2000 : false),
  });

  // A draft that just became ready: copy its rows into local, editable state.
  const d = draft.data && draft.data.id === draftId ? draft.data : undefined;
  if (d?.status === "ready" && d.rows && rowsFor !== d.id) {
    let initial = toReviewRows(d.rows);
    const pref = accounts.data?.find((a) => a.id === preferred);
    if (pref) initial = initial.map((r) => (r.currency === pref.currency && !r.accountId ? { ...r, accountId: pref.id } : r));
    setRowsFor(d.id);
    setRowsState(initial);
    setFilter(initial.some(needsCheck) ? "check" : "all");
  }

  const upload = useMutation({
    mutationFn: async (f: PickedFile) => {
      const form = new FormData();
      if (f.file) form.append("file", f.file, f.name);
      else form.append("file", { uri: f.uri, name: f.name, type: f.mimeType ?? "application/octet-stream" } as unknown as Blob);
      // A handed-off file carries its account: state set in the same tick isn't visible here yet.
      const accountId = (f as PickedFile & { accountId?: string | null }).accountId ?? preferred;
      if (accountId) form.append("accountId", accountId);
      return api<{ id: string; status: string }>("/imports/smart", { method: "POST", form });
    },
    onSuccess: (r) => {
      setDraftId(r.id);
      void queryClient.invalidateQueries({ queryKey: ["smart-imports"] });
    },
    onError: (e, f) => {
      if (e instanceof ApiError && e.code === "AI_CONSENT_REQUIRED") {
        setAwaitingConsent(f);
        void queryClient.invalidateQueries({ queryKey: ["ai-status"] });
        return;
      }
      setFile(null);
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    },
  });

  const commit = useMutation({
    mutationFn: () => {
      const edits = commitEdits(d!.rows ?? [], rows!);
      return api<{ imported: number; duplicates: number; skipped: number }>(`/imports/smart/${d!.id}/commit`, {
        method: "POST",
        body: { rows: edits },
      });
    },
    onSuccess: async (r) => {
      haptics.success();
      setResult({ ...r, left: rows!.filter((x) => !x.include).length, month: mainMonth(rows!) });
      await Promise.all(
        [...TRANSACTION_DEPENDENT_KEYS, ["smart-imports"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });

  function start(f: PickedFile) {
    setError(null);
    const problem = checkFile(f);
    if (problem) return setError(problem);
    setFile(f);
    setAwaitingConsent(null);
    upload.mutate(f);
  }

  async function chooseDocument() {
    const picked = await DocumentPicker.getDocumentAsync({ type: PICKER_TYPES, copyToCacheDirectory: true });
    const a = picked.canceled ? undefined : picked.assets[0];
    if (!a) return;
    start({ name: a.name, size: a.size, mimeType: a.mimeType, uri: a.uri, file: Platform.OS === "web" ? a.file : undefined });
  }

  async function choosePhoto(camera: boolean) {
    setError(null);
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError("Allow camera access to take a photo.");
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8 };
    const picked = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = picked.canceled ? undefined : picked.assets[0];
    if (!a) return;
    start({ name: a.fileName ?? "photo.jpg", size: a.fileSize, mimeType: a.mimeType ?? "image/jpeg", uri: a.uri });
  }

  useEffect(() => {
    if (handoff) upload.mutate({ ...handoff.file, accountId: handoff.accountId } as PickedFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function reset() {
    setDraftId(null);
    setRowsState(null);
    setRowsFor(null);
    setResult(null);
    setFile(null);
    setError(null);
    commit.reset();
    upload.reset();
  }

  function discard() {
    if (draftId) void api(`/imports/smart/${draftId}`, { method: "DELETE" }).catch(() => undefined);
    void queryClient.invalidateQueries({ queryKey: ["smart-imports"] });
  }

  const reviewing = Boolean(d?.status === "ready" && rows && !result);
  const onClose = () => (reviewing ? setConfirmDiscard(true) : close());

  let content: ReactNode;
  let footer: ReactNode = null;
  if (ai.isPending) {
    content = <SkeletonCard lines={3} />;
  } else if (!ai.available) {
    content = (
      <EmptyState
        art={<AiMark size={56} />}
        message="Smart import isn't available right now. You can still import a Revolut CSV."
        action="Import Revolut CSV"
        onAction={() => router.replace("/import")}
      />
    );
  } else if (result) {
    content = <Done result={result} onAnother={reset} />;
  } else if (d?.status === "committed") {
    const r = d.result ?? { imported: 0, duplicates: 0, skipped: 0 };
    content = <Done result={{ ...r, left: 0, month: null }} onAnother={reset} />;
  } else if (draftId && draft.isError) {
    content = <InlineRetry what="this import" onRetry={() => draft.refetch()} />;
  } else if (upload.isPending || (draftId && (!d || d.status === "processing"))) {
    content = (
      <Analysing
        fileName={file?.name ?? d?.filename ?? "Your file"}
        fileType={d?.fileType}
        onCancel={() => {
          discard();
          reset();
        }}
      />
    );
  } else if (d?.status === "failed") {
    const csv = d.fileType === "csv" || d.fileType === "revolut_csv" || /\.csv$/i.test(d.filename);
    content = (
      <View style={{ gap: 16 }}>
        <View style={{ alignItems: "center" }}>
          <Clink mood="oops" size={96} />
        </View>
        <Card testID="smart-import-failed" style={{ backgroundColor: c.dangerSoft }}>
          <Text style={[type.headline, { color: c.text }]}>{"We couldn't read this file."}</Text>
          {d.error ? <Body>{d.error}</Body> : null}
          <FileChip name={d.filename} fileType={d.fileType} />
        </Card>
        <Button title="Try another file" onPress={reset} />
        {csv ? <Button title="Use Revolut CSV import" variant="secondary" onPress={() => router.replace("/import")} /> : null}
      </View>
    );
  } else if (reviewing && d) {
    const included = rows!.filter((r) => r.include);
    const missingAccount = included.some((r) => !r.accountId);
    const totals = new Map<string, number>();
    for (const r of included) totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amount);
    const total = [...totals].map(([cur, sum]) => formatSignedMoney(sum, cur)).join(" · ");
    content = (
      <Review
        draft={d}
        rows={rows!}
        setRows={setRows}
        accounts={accounts.data ?? []}
        categories={categories.data ?? []}
        filter={filter}
        setFilter={setFilter}
      />
    );
    footer = (
      <>
        {commit.isError ? <ErrorText>{commit.error instanceof ApiError ? commit.error.message : "Something went wrong. Try again."}</ErrorText> : null}
        <Button
          title={missingAccount ? "Pick an account first" : included.length ? `Add ${plural(included.length, "transaction")}` : "Select at least one transaction"}
          icon={missingAccount || !included.length ? undefined : "checkmark"}
          disabled={missingAccount || !included.length}
          loading={commit.isPending}
          onPress={() => commit.mutate()}
        />
        {included.length ? <Text style={[type.caption, { color: c.muted, textAlign: "center" }]}>{`Total ${total}`}</Text> : null}
      </>
    );
  } else {
    const open = (drafts.data?.items ?? []).filter((x) => x.id !== draftId);
    content = (
      <View testID="smart-import-pick" style={{ gap: 16 }}>
        <Body muted>{"Upload a bank statement or a receipt. We'll find the transactions and you check them before anything is saved."}</Body>
        {!ai.consented || awaitingConsent ? (
          <AiConsent
            title="Let Claude read your files"
            onAllowed={() => {
              if (awaitingConsent) start(awaitingConsent);
            }}
          />
        ) : null}
        <DropZone onPress={chooseDocument} onDrop={start} />
        {Platform.OS !== "web" ? (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button title="Take a photo" icon="camera-outline" variant="secondary" onPress={() => choosePhoto(true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="From photos" icon="images-outline" variant="secondary" onPress={() => choosePhoto(false)} />
            </View>
          </View>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {accounts.data?.length ? (
          <AccountPills accounts={accounts.data} value={preferred} onChange={(id) => setPreferred(id === preferred ? null : id)} hint="Optional. We'll try to detect it." scroll />
        ) : null}
        {open.length ? (
          <>
            <SectionLabel>Pick up where you left off</SectionLabel>
            <ListGroup>
              {open.map((x) => (
                <PressableScale
                  key={x.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${x.filename}`}
                  onPress={() => setDraftId(x.id)}
                  scaleTo={0.99}
                  style={styles.draftRow}
                >
                  <MerchantAvatar name={x.filename} icon={fileIcon(x.filename)} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[type.body, { color: c.text, fontWeight: "500" }]}>
                      {x.filename}
                    </Text>
                    <Text style={[type.caption, { color: c.muted }]}>
                      {x.status === "ready" ? `${plural(x.rowCount, "transaction")} to review` : x.status === "failed" ? "Couldn't read" : "Reading…"}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={c.muted} />
                </PressableScale>
              ))}
            </ListGroup>
          </>
        ) : null}
        <LinkText align="center" onPress={() => router.replace("/import")}>
          Revolut CSV? Use the quick import
        </LinkText>
      </View>
    );
  }

  return (
    <Screen
      safeTop={MODAL_SAFE_TOP}
      header={<SheetHeader title="Smart import" onClose={onClose} />}
      footer={footer}
      // FR-10: a finished commit celebrates (a resumed, already-committed draft does not).
      overlay={result ? <Confetti /> : null}
    >
      {content}
      <BottomSheet
        visible={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard this import?"
        footer={
          <>
            <Button
              title="Discard"
              variant="dangerSolid"
              onPress={() => {
                setConfirmDiscard(false);
                discard();
                close();
              }}
            />
            <Button
              title="Keep for later"
              variant="ghost"
              onPress={() => {
                setConfirmDiscard(false);
                close();
              }}
            />
          </>
        }
      >
        <Body muted>Nothing has been added yet. You can come back to it for 7 days.</Body>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: "center", gap: 20, paddingTop: 24 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  node: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  nodeDot: { width: 12, height: 12, borderRadius: 6 },
  track: { width: 40, alignItems: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  fileChip: { flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, alignSelf: "flex-start", maxWidth: "100%" },
  note: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, alignItems: "flex-start" },
  draftRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 64 },
});
