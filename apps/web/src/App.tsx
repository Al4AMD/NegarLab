import { useEffect, useRef, useState } from "react";
import { AppShell } from "./components/AppShell";
import { useImageStore } from "./lib/imageStore";
import { useLabStore } from "./lib/labStore";
import { applyTheme, getInitialTheme, type Theme } from "./lib/theme";
import { readShareState } from "./lib/urlState";

export default function App() {
  const [initial] = useState(readShareState);
  const [theme, setTheme] = useState<Theme>(() => initial?.theme ?? getInitialTheme());
  const loadedDemo = useRef(false);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (loadedDemo.current) return;
    loadedDemo.current = true;
    const demo = useLabStore.getState().demo;
    if (demo && !useImageStore.getState().image) {
      void useImageStore.getState().loadDemo(demo);
    }
  }, []);

  return (
    <AppShell theme={theme} onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")} />
  );
}
