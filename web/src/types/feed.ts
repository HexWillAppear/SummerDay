export type Platform = "bilibili" | "xiaoyuzhou";
export type Subscription = {
  id: string;
  sourceId: string;
  name: string;
  platform: Platform;
  url: string;
  enabled: boolean;
  addedAt?: string;
  tags?: string[];
  avatar?: string;
  bio?: string;
};
export type Creator = Subscription & {
  subscriptionId?: string;
  latestPublishedAt?: string;
  itemCount: number;
};
export type Item = {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar: string;
  platform: Platform;
  title: string;
  url: string;
  cover: string;
  sourceId: string;
  publishedAt: string;
  durationSeconds: number;
  fetchedAt: string;
  audioUrl?: string | null;
  sourceQuality:
    | "official_subtitle"
    | "imported_subtitle"
    | "asr_transcript"
    | "shownotes_only";
  sourceIssue?:
    | ""
    | "preview"
    | "multipart"
    | "no_transcript"
    | "disabled"
    | "duration"
    | "incomplete_subtitle";
  sourceQualityLabel: string;
  rawShownotes: string;
  transcriptExcerpt: string;
  generatedBy: "model" | "extract";
  summary: {
    tldr: string;
    keyTakeaways: string[];
    chapters: {
      timestamp: string;
      seconds: number;
      title: string;
      summary: string;
    }[];
    quotes: string[];
    insight: string;
    tags: string[];
    analysis?: {
      topic: string;
      evidence: string;
      explanation: string;
      implication: string;
      caveat: string;
      timestamp: string;
      seconds: number | null;
    }[];
    watchFor?: string[];
  };
};
export type Briefing = {
  date: string;
  headline: string;
  overview: string;
  itemCount: number;
  generatedAt: string;
  generatedBy: "extract" | "model";
  highlights: {
    topic: string;
    summary: string;
    relatedItemIds: string[];
    whyItMatters?: string;
    watchFor?: string;
  }[];
};
export type Feed = {
  schemaVersion: 1;
  generatedAt: string | null;
  creators: Creator[];
  items: Item[];
  dailyBriefings: Briefing[];
  archiveMonths: string[];
};
export type Health = {
  generatedAt: string | null;
  updates: number;
  failed: number;
  notesOnly: number;
  extractOnly: number;
  events: {
    platform: Platform;
    creatorId: string;
    state: "ok" | "error";
    count: number;
  }[];
};
export type Binding = { repo: string; branch: string; token: string };
export type Modal =
  "add" | "batch" | "manage" | "settings" | "pair" | "filters" | "tools" | null;
