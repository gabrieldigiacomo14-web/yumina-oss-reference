---
name: play-settings
description: The Settings button every card interface needs, and creator-designed settings pages. Use when building or rebuilding a card's interface, navigation, game menu or fullscreen composer, or when the creator asks for a model shortcut or a custom settings page.
---

# Player settings

When creating a card frontend or rebuilding its navigation, add or reuse one Settings button directly on the gameplay screen; one press opens the shared panel. No intermediate menu for platform controls, and never a floating injected button. Keep card-specific actions (e.g. Case notes) reachable on their own. During unrelated edits, preserve the existing navigation and shortcuts. Memory and Model stay inside Settings unless the creator asks for a separate shortcut. A themed button still opens the shared panel unless the creator explicitly asks for a custom page or chooses one in Studio.

**Visual document.** For a new interface use `edit_ui_doc` with `{"op":"set_play_settings","mode":"shared"}` and give the button the `open-play-settings` action. Use mode `custom` (an existing page id, or a new starter page) only on an explicit request or when the creator chose Custom page in Studio. Keep the saved choice during unrelated edits.

**Hand-written TSX.** The button calls `api.openPlaySettings()` for the shared panel, or `api.openCardSettings()` for a creator-chosen custom page. Keep it reachable on phone and desktop.

```tsx
export default function SettingsButton() {
  const api = useYumina();
  return <button type="button" data-yumina-settings-button="" disabled={!api.capabilities?.canUseSessionApis || api.readOnly}
    onClick={() => api.openPlaySettings()}>Settings</button>;
}
```

**Custom page (explicit request only).** The creator may design the whole page in their own style. To open a hand-written page from the card's own button, listen for `yumina:open-card-settings` on `window` in a React effect (remove it on unmount), call `event.preventDefault()`, then show the page with the scene still mounted. `api.playSettings` is the session's ordered list of `{id,label}`: use it for labels and availability, and let each row call `api.openPlaySetting(id)`. Every Change model button, themed or not, calls `api.openModelPicker()`; Yumina handles the picker, provider, pricing, favorites and eligibility. A fully hand-written page keeps an **All Play settings** button wired to `api.openPlaySettings()`; on a page designated in the visual document, the platform supplies that link and Close.

```tsx
export default function CardSettings() {
  const api = useYumina();
  const sizes = ["small", "default", "large", "x-large", "xx-large"] as const;
  const size = sizes.indexOf(api.playFontSize ?? "default");
  return <fieldset disabled={!api.capabilities?.canUseSessionApis || api.readOnly}>
    <legend>Reading room</legend>
    <button type="button" onClick={() => api.openModelPicker()}>
      Storyteller · {api.selectedModel}
    </button>
    <button type="button" aria-label="Smaller text" disabled={size <= 0}
      onClick={() => api.setWorldFontSize(sizes[size - 1]!)}>A−</button>
    <button type="button" aria-label="Larger text" disabled={size >= sizes.length - 1}
      onClick={() => api.setWorldFontSize(sizes[size + 1]!)}>A+</button>
    <button type="button" onClick={() => api.openPlaySettings()}>All Play settings</button>
  </fieldset>;
}
```

The shared panel already holds every platform setting (model, memory, persona, reading, sound, voice and the rest); a custom page links to it instead of copying it. Player preferences go through the SDK; card-specific choices such as difficulty are card variables. Opening the page must not change a preference.

Check the button on the starting screen and during play with `screenshot_ui` (press it and look at what opens). The model picker cannot open there and `playtest` only types, so ask the creator to try Change model once with an unsent draft. Canvas previews show the layout with session actions disabled.
