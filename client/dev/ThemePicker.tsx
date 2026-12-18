import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// "shadcn" is the plain light default. "tactical" is CritUI's default theme, which
// lives in `.dark`. The rest are CritUI styles applied with `data-style`.
const themes = ["shadcn", "tactical", "voxel", "storm", "heist", "brick", "rune", "neon", "arcade"] as const;
type Theme = typeof themes[number];
const storageKey = "prompt-fighter:theme";

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "tactical");
  if (theme === "shadcn" || theme === "tactical") delete document.body.dataset.style;
  else document.body.dataset.style = theme;
}

/** Dev-only switcher to compare the installed CritUI themes live. */
export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(storageKey);
    return themes.includes(saved as Theme) ? saved as Theme : "shadcn";
  });

  useEffect(() => {
    apply(theme);
    localStorage.setItem(storageKey, theme);
  }, [theme]);

  return (
    <Select value={theme} onValueChange={(value) => setTheme(value as Theme)}>
      <SelectTrigger size="sm" aria-label="Theme (dev)">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {themes.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
