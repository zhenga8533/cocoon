import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { Button } from "./Button";
import { Card } from "./Card";
import { ConfirmDialog } from "./ConfirmDialog";
import { Field } from "./Field";
import { InfoTip } from "./InfoTip";
import { NumberInput } from "./NumberInput";
import { Select } from "./Select";

function ControlledNumber({ min, max }: { min: number; max: number }) {
  const [value, setValue] = useState(3);
  return (
    <Field label="Builders">
      <NumberInput value={value} onValueChange={setValue} min={min} max={max} />
    </Field>
  );
}

describe("NumberInput", () => {
  it("is labelled by its field and steps within its range", async () => {
    const screen = await render(<ControlledNumber min={1} max={4} />);
    const input = screen.getByRole("textbox", { name: "Builders" });
    await expect.element(input).toHaveValue("3");
    await screen.getByRole("button", { name: "Increase" }).click();
    await expect.element(input).toHaveValue("4");
    await expect.element(screen.getByRole("button", { name: "Increase" })).toBeDisabled();
  });

  it("clamps typed values when leaving the field", async () => {
    const screen = await render(<ControlledNumber min={1} max={4} />);
    const input = screen.getByRole("textbox", { name: "Builders" });
    await input.fill("99");
    await userEvent.tab();
    await expect.element(input).toHaveValue("4");
  });
});

describe("Select", () => {
  it("shows the label of the value and reports a new choice", async () => {
    const onValueChange = vi.fn();
    const screen = await render(
      <Field label="Town Hall">
        <Select
          value={14}
          onValueChange={onValueChange}
          options={[
            { value: 14, label: "Town Hall 14" },
            { value: 15, label: "Town Hall 15" },
          ]}
        />
      </Field>,
    );
    const trigger = screen.getByRole("combobox", { name: "Town Hall" });
    await expect.element(trigger).toHaveTextContent("Town Hall 14");
    await trigger.click();
    await screen.getByRole("option", { name: "Town Hall 15" }).click();
    expect(onValueChange).toHaveBeenCalledWith(15);
  });
});

describe("ConfirmDialog", () => {
  it("only confirms when asked", async () => {
    const onConfirm = vi.fn();
    const screen = await render(
      <ConfirmDialog
        trigger={<Button>Remove</Button>}
        title="Remove it?"
        description="Gone for good."
        confirmLabel="Yes, remove"
        onConfirm={onConfirm}
      />,
    );
    await screen.getByRole("button", { name: "Remove" }).click();
    await expect.element(screen.getByRole("alertdialog", { name: "Remove it?" })).toBeVisible();
    await screen.getByRole("button", { name: "Cancel" }).click();
    expect(onConfirm).not.toHaveBeenCalled();

    await screen.getByRole("button", { name: "Remove" }).click();
    await screen.getByRole("button", { name: "Yes, remove" }).click();
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe("InfoTip", () => {
  const tip = (
    <Card title="Loot" info="A share of each storage.">
      <InfoTip label="About spells">Hits once.</InfoTip>
    </Card>
  );

  it("opens when pressed, and closes with Escape", async () => {
    const screen = await render(tip);
    // The card and its heading are still named by the title alone.
    await expect.element(screen.getByRole("region", { name: "Loot", exact: true })).toBeVisible();
    await expect.element(screen.getByText("A share of each storage.")).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "About Loot" }))
      .toHaveAttribute("aria-haspopup");
    screen.getByRole("button", { name: "About Loot" }).element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByRole("dialog", { name: "About Loot" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(screen.getByText("A share of each storage.")).not.toBeInTheDocument();
  });

  it("opens when hovered", async () => {
    const screen = await render(tip);
    const button = screen.getByRole("button", { name: "About spells" });
    await expect.element(button).toHaveAttribute("aria-haspopup");
    await button.hover();
    await expect.element(screen.getByText("Hits once.")).toBeVisible();
  });
});

describe("Field", () => {
  it("lines controls up in a list, however long the labels are", async () => {
    const field = (label: string) => (
      <Field label={label} aligned>
        <NumberInput value={1} onValueChange={() => {}} />
      </Field>
    );
    const screen = await render(
      <div style={{ width: 260 }}>
        {field("Pets")}
        {field("A label too long to fit beside its control")}
        <Field label="Level" aligned>
          <Select
            value={1}
            onValueChange={() => {}}
            options={[{ value: 1, label: "Level 1 (from export)", short: "Level 1" }]}
          />
        </Field>
      </div>,
    );
    await expect
      .element(screen.getByRole("combobox", { name: "Level" }))
      .toHaveTextContent("Level 1");
    const boxes = [
      ...screen.getByRole("group").elements(),
      screen.getByRole("combobox", { name: "Level" }).element(),
    ].map((el) => el.getBoundingClientRect());
    expect(boxes).toHaveLength(3);
    expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(1);
    expect(new Set(boxes.map((b) => Math.round(b.right))).size).toBe(1);
  });
});
