import { Monitor, Moon, Sun } from "lucide-react";
import { type Theme, useApplyTheme, useTheme } from "../theme";
import { Button } from "../ui/Button";

const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Theme, string> = {
  system: "Theme: match the system",
  light: "Theme: light",
  dark: "Theme: dark",
};
const ICON = { system: Monitor, light: Sun, dark: Moon };

/** Cycles the colour theme: system, light, dark. */
export function ThemeToggle() {
  useApplyTheme();
  const theme = useTheme((state) => state.theme);
  const setTheme = useTheme((state) => state.setTheme);
  const Icon = ICON[theme];
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={LABEL[theme]}
      title={`${LABEL[theme]} (click to change)`}
      onClick={() => setTheme(NEXT[theme])}
    >
      <Icon aria-hidden />
    </Button>
  );
}
