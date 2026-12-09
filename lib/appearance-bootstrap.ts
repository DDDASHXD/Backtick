import { brandVariables, themeModes, type ThemeMode } from "@/lib/appearance"
import {
  appearanceStorageKey,
  defaultPersonalAppearance,
  mobileNavigationPositions,
  textSizes,
  type AppearanceSnapshot,
} from "@/lib/personal-appearance"

export const brandProperties = Object.keys(
  brandVariables("#000000")
) as (keyof ReturnType<typeof brandVariables>)[]

const literal = (value: unknown) =>
  JSON.stringify(value).replaceAll("<", "\\u003c")

// Runs in the signed-in layout's HTML before React can read browser storage.
export const getAppearanceBootScript = ({
  userId,
  snapshot,
  defaultMode,
  brandColor,
  systemDarkQuery,
}: {
  userId: string
  snapshot: AppearanceSnapshot
  defaultMode: ThemeMode
  brandColor: string | null
  systemDarkQuery: string
}) => `(()=>{
  const root=document.documentElement;
  let settings=${literal(snapshot.preferences)};
  try {
    const saved=JSON.parse(localStorage.getItem(${literal(appearanceStorageKey(userId))}));
    const p=saved?.preferences;
    if(Number.isSafeInteger(saved?.revision)&&saved.revision>=0&&p&&
       ${literal(["inherit", ...themeModes])}.includes(p.theme)&&
       ${literal(textSizes)}.includes(p.textSize)&&
       ${literal([...mobileNavigationPositions, "auto"])}.includes(p.mobileNavigation)&&
       typeof p.editorLineNumbers==="boolean") settings=p;
  } catch {}
  const mode=settings.theme==="inherit"?${literal(defaultMode)}:settings.theme;
  root.dataset.appAppearance=mode==="system"?(matchMedia(${literal(systemDarkQuery)}).matches?"dark":"light"):mode;
  root.dataset.appTextSize=settings.textSize;
  root.dataset.appMobileNavigation=settings.mobileNavigation==="auto"
    ?${literal(defaultPersonalAppearance.mobileNavigation)}:settings.mobileNavigation;
  root.dataset.appEditorLineNumbers=String(settings.editorLineNumbers);
  const tokens=${literal(brandVariables(brandColor))};
  for(const key of ${literal(brandProperties)}){
    if(tokens[key]) root.style.setProperty(key,tokens[key]); else root.style.removeProperty(key);
  }
})()`
