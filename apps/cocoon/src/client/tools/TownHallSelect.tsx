import { Field } from "../ui/Field";
import { Select } from "../ui/Select";

/** Picks the Town Hall level a calculator works for. */
export function TownHallSelect({
  value,
  max,
  onValueChange,
}: {
  value: number;
  max: number;
  onValueChange: (level: number) => void;
}) {
  const options = Array.from({ length: max }, (_, i) => ({
    value: max - i,
    label: `Town Hall ${max - i}`,
  }));
  return (
    <Field label="Town Hall">
      <Select value={value} onValueChange={onValueChange} options={options} />
    </Field>
  );
}
