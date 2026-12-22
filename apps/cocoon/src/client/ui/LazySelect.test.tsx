import { useState } from "react";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { Field } from "./Field";
import { ClosedSelect, LazySelect } from "./LazySelect";

const options = [13, 14, 15].map((value) => ({ value, label: `Town Hall ${value}` }));

function Picker() {
  const [hall, setHall] = useState(14);
  return (
    <Field label="Town Hall" stacked>
      <LazySelect value={hall} onValueChange={setHall} options={options} />
    </Field>
  );
}

it("becomes a working dropdown, the same size as what held its place", async () => {
  const standIn = await render(
    <div className="flex">
      <ClosedSelect value={14} onValueChange={() => {}} options={options} />
    </div>,
  );
  const box = standIn.getByText("Town Hall 14").element().getBoundingClientRect();
  await standIn.unmount();

  const screen = await render(
    <div className="flex">
      <Picker />
    </div>,
  );
  const picker = screen.getByRole("combobox", { name: "Town Hall" });
  await expect.element(picker).toBeVisible();
  const { width, height } = picker.element().getBoundingClientRect();
  expect([width, height]).toEqual([box.width, box.height]);

  await picker.click();
  await screen.getByRole("option", { name: "Town Hall 15" }).click();
  await expect.element(picker).toHaveTextContent("Town Hall 15");
});
