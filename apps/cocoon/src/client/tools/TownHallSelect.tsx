import { Field } from "../ui/Field";
import { Select } from "../ui/Select";

/** Picks the Town Hall level a calculator works for (or another hall's, named by `label`). */
export function TownHallSelect({
  value,
  max,
  onValueChange,
  label = "Town Hall",
}: {
  value: number;
  max: number;
  onValueChange: (level: number) => void;
  label?: string;
}) {
  const options = Array.from({ length: max }, (_, i) => ({
    value: max - i,
    label: `${label} ${max - i}`,
  }));
  return (
    <Field label={label}>
      <Select value={value} onValueChange={onValueChange} options={options} />
    </Field>
  );
}
