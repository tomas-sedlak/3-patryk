export type Appearance = "system" | "light" | "dark";
export const appearanceStorageKey = "daypath-appearance";

export function parseAppearance(value: unknown): Appearance {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveAppearance(preference: Appearance, systemDark: boolean): "light" | "dark" {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}

// Static script runs before the body is painted; no user data is interpolated.
export const appearanceBootstrap = `(function(){var p='system';try{var v=localStorage.getItem('daypath-appearance');if(v==='light'||v==='dark')p=v}catch(e){}var t=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;document.documentElement.dataset.appearance=p;document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==='dark'?'#161617':'#f5f5f7'})()`;
