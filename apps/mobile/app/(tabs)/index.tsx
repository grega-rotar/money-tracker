import { formatMonth, monthOf } from "@money/core";
import { Body, Heading, Screen } from "../../components/ui";

export default function HomeScreen() {
  const month = monthOf();
  return (
    <Screen>
      <Heading>{formatMonth(month)}</Heading>
      <Body muted>No transactions yet</Body>
    </Screen>
  );
}
