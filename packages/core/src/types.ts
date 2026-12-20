import type { DnsResolver, SsrfFetchTransport } from '@benchcutlogic/edge-kit/ssrf';

export interface ScanOptions {
	readonly includeProbes?: boolean;
	readonly includeCrawl?: boolean;
	readonly maxPages?: number;
	readonly allowDocsSubdomain?: boolean;
	readonly perRequestTimeoutMs?: number;
	readonly totalTimeoutMs?: number;
	readonly allowHttp?: boolean;
	readonly transport?: SsrfFetchTransport;
	readonly dnsResolve?: DnsResolver;
}

export type BotRobotsStatus =
	| 'explicitly-blocked'
	| 'wildcard-blocked'
	| 'partially-blocked'
	| 'allowed';

export interface BotRobotsResult {
	readonly token: string;
	readonly role: string;
	readonly active: boolean;
	readonly status: BotRobotsStatus;
	readonly matchedGroup: string | null;
	readonly rootAllowed: boolean;
	readonly blockedPaths: ReadonlyArray<string>;
	readonly contentSignals: ReadonlyArray<string>;
}

export interface RobotsAnalysis {
	readonly found: boolean;
	readonly status: number | null;
	readonly rawSnippet: string;
	readonly bots: ReadonlyArray<BotRobotsResult>;
	readonly contentSignals: ReadonlyArray<string>;
	readonly wildcardDisallowsRoot: boolean;
	readonly issues: ReadonlyArray<string>;
}

export type ProbeStatus = 'blocked' | 'challenged' | 'allowed' | 'inconclusive' | 'error';

export interface BotProbeResult {
	readonly token: string;
	readonly userAgent: string;
	readonly status: ProbeStatus;
	readonly httpStatus: number | null;
	readonly reason: string;
}

export interface HeadersMetaAnalysis {
	readonly xRobotsTags: ReadonlyArray<string>;
	readonly htmlMetaDirectives: ReadonlyArray<string>;
	readonly claudeTargetedDirectives: ReadonlyArray<string>;
	readonly globalAiOptOut: boolean;
	readonly tdmRepFound: boolean;
	readonly tdmReserved: boolean;
	readonly aiTxtFound: boolean;
	readonly aiTxtBlocksClaude: boolean;
	readonly llmsTxtFound: boolean;
}

export interface TabGroupFinding {
	readonly pageUrl: string;
	readonly items: ReadonlyArray<string>;
	readonly firstItem: string;
	readonly activeItem: string | null;
	readonly claudeFirst: boolean;
	readonly hasOpenAlternative: boolean;
}

export interface ClaudeCtaFinding {
	readonly pageUrl: string;
	readonly label: string;
	readonly href: string | null;
}

export type PageOrdering =
	| 'no-agent-docs'
	| 'open-only'
	| 'open-first'
	| 'claude-first'
	| 'claude-only';

export interface PageHarnessAudit {
	readonly url: string;
	readonly title: string;
	readonly source: 'homepage' | 'docs' | 'llms-txt';
	readonly hasAgentOrMcpContext: boolean;
	readonly mentionsClaude?: boolean;
	readonly claudeSignals: ReadonlyArray<string>;
	readonly openHarnessSignals: ReadonlyArray<string>;
	readonly openStandardSignals: ReadonlyArray<string>;
	readonly otherProprietarySignals: ReadonlyArray<string>;
	readonly claudeCtas: ReadonlyArray<ClaudeCtaFinding>;
	readonly tabGroups: ReadonlyArray<TabGroupFinding>;
	readonly firstClaudeOffset: number | null;
	readonly firstOpenOffset: number | null;
	readonly firstDetectedHarness: string | null;
	readonly defaultTabHarness: string | null;
	readonly ordering: PageOrdering;
	readonly orderingSignal?: 'tab' | 'install' | 'text';
}

export interface HarnessAuditSummary {
	readonly status: PageOrdering;
	readonly priorityPageUrl?: string;
	readonly firstDetectedHarness: string | null;
	readonly defaultTabHarness: string | null;
	readonly pagesScanned: number;
	readonly agentDocsPages: number;
	readonly claudeOnlyPages: number;
	readonly claudeFirstPages: number;
	readonly openFirstPages: number;
	readonly claudeMentionsTotal: number;
	readonly openHarnessMentionsTotal: number;
	readonly detectedOpenHarnesses: ReadonlyArray<string>;
	readonly detectedClaudePatterns: ReadonlyArray<string>;
	readonly detectedOpenStandards: ReadonlyArray<string>;
	readonly claudeCtas: ReadonlyArray<ClaudeCtaFinding>;
	readonly tabGroups: ReadonlyArray<TabGroupFinding>;
	readonly pages: ReadonlyArray<PageHarnessAudit>;
}

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';
export type CheckCategory = 'bot-blocking' | 'harness-neutrality';

export interface CheckResult {
	readonly id: string;
	readonly category: CheckCategory;
	readonly title: string;
	readonly status: CheckStatus;
	readonly score: number;
	readonly maxScore: number;
	readonly summary: string;
	readonly details: ReadonlyArray<string>;
}

export interface PillarScore {
	readonly id: CheckCategory;
	readonly label: string;
	readonly score: number;
	readonly maxScore: number;
}

export type RemediationPriority = 'high' | 'medium' | 'low';

export interface RemediationItem {
	readonly id: string;
	readonly title: string;
	readonly priority: RemediationPriority;
	readonly language: string;
	readonly summary: string;
	readonly snippet: string;
}

export type ScanVerdict = 'safeguarded' | 'partial' | 'exposed';
export type ScanGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface ScanReport {
	readonly inputUrl: string;
	readonly finalUrl: string;
	readonly origin: string;
	readonly scannedAt: string;
	readonly baseScore?: number;
	readonly durationMs: number;
	readonly score: number;
	readonly maxScore: number;
	readonly grade: ScanGrade;
	readonly verdict: ScanVerdict;
	readonly summary: string;
	readonly pillars: ReadonlyArray<PillarScore>;
	readonly checks: ReadonlyArray<CheckResult>;
	readonly robots: RobotsAnalysis;
	readonly probes: ReadonlyArray<BotProbeResult>;
	readonly headersMeta: HeadersMetaAnalysis;
	readonly harnessAudit: HarnessAuditSummary;
	readonly crawledUrls: ReadonlyArray<string>;
	readonly remediations: ReadonlyArray<RemediationItem>;
	readonly warnings: ReadonlyArray<string>;
}
