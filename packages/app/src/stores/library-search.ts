import { create } from "zustand";

export type LibraryTab = "games" | "projects" | "assets" | "bundle" | "prompts";
export type LibraryGameSort = "title" | "recent" | "added";
export type LibraryGameFilter = "all" | "favorites" | "updates" | "unplayed" | "hidden" | `collection:${string}`;
export type LibraryProjectSort = "title" | "recent" | "releaseDate";
export type LibraryProjectSection = "drafts" | "inReview" | "rejected" | "published";

const LIBRARY_TABS: readonly LibraryTab[] = ["games", "projects", "assets", "bundle", "prompts"];
const REMEMBERED_TAB_KEY = "yumina:library-tab";

/** The Library tab this browser last picked by hand ("games" until one is). */
export function rememberedLibraryTab(): LibraryTab {
  try {
    const saved = globalThis.localStorage?.getItem(REMEMBERED_TAB_KEY);
    return LIBRARY_TABS.includes(saved as LibraryTab) ? (saved as LibraryTab) : "games";
  } catch {
    return "games";
  }
}

function rememberLibraryTab(tab: LibraryTab): void {
  try {
    globalThis.localStorage?.setItem(REMEMBERED_TAB_KEY, tab);
  } catch {
    // private mode or storage full: the tab still opens, it just isn't remembered
  }
}

interface LibrarySearchStore {
  query: string;
  activeTab: LibraryTab;
  gameSort: LibraryGameSort;
  gameFilter: LibraryGameFilter;
  projectSort: LibraryProjectSort;
  /** 我的项目 sections the creator expanded past two rows (kept while the app is open). */
  projectSectionsOpen: Partial<Record<LibraryProjectSection, boolean>>;
  defaultViewRequestId: number;
  setQuery: (query: string) => void;
  setActiveTab: (activeTab: LibraryTab) => void;
  /** A tab the player clicked: opens it and makes it where the Library opens next time. */
  chooseTab: (activeTab: LibraryTab) => void;
  setGameSort: (gameSort: LibraryGameSort) => void;
  setGameFilter: (gameFilter: LibraryGameFilter) => void;
  setProjectSort: (projectSort: LibraryProjectSort) => void;
  setProjectSectionOpen: (section: LibraryProjectSection, open: boolean) => void;
  reset: () => void;
  requestDefaultView: () => void;
}

export const useLibrarySearchStore = create<LibrarySearchStore>((set) => ({
  query: "",
  activeTab: rememberedLibraryTab(),
  gameSort: "recent",
  gameFilter: "all",
  projectSort: "title",
  projectSectionsOpen: {},
  defaultViewRequestId: 0,
  setQuery: (query) => set({ query }),
  setActiveTab: (activeTab) => set({ activeTab }),
  chooseTab: (activeTab) => {
    rememberLibraryTab(activeTab);
    set({ activeTab });
  },
  setGameSort: (gameSort) => set({ gameSort }),
  setGameFilter: (gameFilter) => set({ gameFilter }),
  setProjectSort: (projectSort) => set({ projectSort }),
  setProjectSectionOpen: (section, open) =>
    set((state) => ({ projectSectionsOpen: { ...state.projectSectionsOpen, [section]: open } })),
  reset: () => set({ query: "" }),
  requestDefaultView: () =>
    set((state) => ({
      query: "",
      activeTab: rememberedLibraryTab(),
      gameFilter: "all",
      defaultViewRequestId: state.defaultViewRequestId + 1,
    })),
}));
