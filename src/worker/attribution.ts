import type { ProjectMeta } from "./projects";

export type SourceKind =
  | "cross_app"
  | "meta_ad"
  | "apple_ads"
  | "campaign"
  | "promo"
  | "organic";

export interface AttributionSummary {
  kind: SourceKind;
  label: string;
  detail: string | null;
  hasMetaCapi: boolean;
  offeringId: string | null;
  offeringLabel: string | null;
  offerCode: string | null;
  discountId: string | null;
  discountPct: number | null;
}

export interface TransactionInsights {
  source: AttributionSummary;
  device: string | null;
  renewalNumber: number | null;
  isFamilyShare: boolean;
  attStatus: string | null;
  posthogUserId: string | null;
  posthogUrl: string | null;
  taxPct: number | null;
  commissionPct: number | null;
  takehomePct: number | null;
}

interface RawAttributeValue {
  value?: unknown;
  updated_at_ms?: unknown;
}

interface RawEventShape {
  presented_offering_id?: unknown;
  offer_code?: unknown;
  discount_identifier?: unknown;
  discount_percentage?: unknown;
  renewal_number?: unknown;
  is_family_share?: unknown;
  tax_percentage?: unknown;
  commission_percentage?: unknown;
  takehome_percentage?: unknown;
  subscriber_attributes?: Record<string, RawAttributeValue | undefined>;
}

const IPHONE_MODELS: Record<string, string> = {
  "iPhone14,2": "iPhone 13 Pro",
  "iPhone14,3": "iPhone 13 Pro Max",
  "iPhone14,4": "iPhone 13 mini",
  "iPhone14,5": "iPhone 13",
  "iPhone14,6": "iPhone SE (3rd gen)",
  "iPhone14,7": "iPhone 14",
  "iPhone14,8": "iPhone 14 Plus",
  "iPhone15,2": "iPhone 14 Pro",
  "iPhone15,3": "iPhone 14 Pro Max",
  "iPhone15,4": "iPhone 15",
  "iPhone15,5": "iPhone 15 Plus",
  "iPhone16,1": "iPhone 15 Pro",
  "iPhone16,2": "iPhone 15 Pro Max",
  "iPhone17,1": "iPhone 16 Pro",
  "iPhone17,2": "iPhone 16 Pro Max",
  "iPhone17,3": "iPhone 16",
  "iPhone17,4": "iPhone 16 Plus",
  "iPhone17,5": "iPhone 16e",
  "iPhone18,1": "iPhone 17 Pro",
  "iPhone18,2": "iPhone 17 Pro Max",
  "iPhone18,3": "iPhone 17",
  "iPhone18,4": "iPhone 17 Air",
};

function readString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function getAttr(
  attrs: Record<string, RawAttributeValue | undefined> | undefined,
  ...keys: string[]
): string | null {
  if (!attrs) return null;
  for (const key of keys) {
    const entry = attrs[key];
    const v = readString(entry?.value);
    if (v) return v;
  }
  return null;
}

function buildProjectTokenMap(projects: readonly ProjectMeta[]): Map<string, string> {
  return new Map<string, string>(
    projects.flatMap((p) => {
      const slug = p.slug.toLowerCase();
      return [
        [slug, p.name],
        [p.name.toLowerCase(), p.name],
        [`cross_app_${slug}`, p.name],
        [`suite_${slug}`, p.name],
      ];
    }),
  );
}

export function formatOfferingLabel(offeringId: string | null): string | null {
  if (!offeringId) return null;
  if (offeringId === "default") return "Default paywall";
  const promoMatch = offeringId.match(/^promo_(\d+)_(\d+)$/i);
  if (promoMatch) {
    const m = (Number(promoMatch[1]) / 100).toFixed(2);
    const y = (Number(promoMatch[2]) / 100).toFixed(2);
    return `Promo ($${m} / $${y})`;
  }
  const stdMatch = offeringId.match(/^standard_(\d+)_(\d+)$/i);
  if (stdMatch) {
    const m = (Number(stdMatch[1]) / 100).toFixed(2);
    const y = (Number(stdMatch[2]) / 100).toFixed(2);
    return `Standard ($${m} / $${y})`;
  }
  return offeringId
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDeviceVersion(raw: string | null): string | null {
  if (!raw) return null;
  // Format from RevenueCat SDK: "iPhone15,3-iOS-Version 18.2 (Build 22C150)"
  const match = raw.match(/^([A-Za-z0-9,]+)-([A-Za-z]+)-Version\s+([0-9.]+)/);
  if (!match) return raw;
  const [, hwId, osName, osVersion] = match;
  const friendlyHw = IPHONE_MODELS[hwId] || hwId;
  return `${friendlyHw} · ${osName} ${osVersion}`;
}

export function formatAttStatus(raw: string | null): string | null {
  if (!raw) return null;
  switch (raw) {
    case "authorized":
      return "Authorized";
    case "denied":
      return "Denied";
    case "restricted":
      return "Restricted";
    case "notDetermined":
      return "Not asked";
    default:
      return raw;
  }
}

export function classifyAttribution(input: {
  mediaSource: string | null;
  campaign: string | null;
  adGroup: string | null;
  ad: string | null;
  keyword: string | null;
  crossAppSource: string | null;
  offerCode: string | null;
  discountId: string | null;
  discountPct: number | null;
  offeringId: string | null;
  hasMetaCapi: boolean;
  otherApps?: string[];
  projects?: readonly ProjectMeta[];
}): AttributionSummary {
  const base = {
    hasMetaCapi: input.hasMetaCapi,
    offeringId: input.offeringId,
    offeringLabel: formatOfferingLabel(input.offeringId),
    offerCode: input.offerCode,
    discountId: input.discountId,
    discountPct: input.discountPct,
  };

  const projects = input.projects ?? [];
  const tokenMap = buildProjectTokenMap(projects);

  // 1. Explicit cross-app referral attribute
  const rawCross = input.crossAppSource || input.mediaSource;
  if (rawCross) {
    const low = rawCross.toLowerCase();
    const matchedApp =
      tokenMap.get(low) ||
      projects.find(
        (p) =>
          low.includes(p.slug.toLowerCase()) &&
          (low.includes("cross") || low.includes("suite") || low.includes("ref")),
      )?.name;
    if (matchedApp || low.startsWith("cross_app") || low.startsWith("cross-app")) {
      return {
        ...base,
        kind: "cross_app",
        label: matchedApp ? `Cross-App · ${matchedApp}` : "Cross-App Referral",
        detail: input.campaign || input.ad || null,
      };
    }
  }

  // 2. Explicit Meta / Facebook / Instagram ad attribution
  const srcLower = (input.mediaSource || "").toLowerCase();
  const campLower = (input.campaign || "").toLowerCase();
  if (
    srcLower.includes("meta") ||
    srcLower.includes("facebook") ||
    srcLower.includes("instagram") ||
    srcLower === "fb" ||
    srcLower === "ig" ||
    campLower.startsWith("meta_") ||
    campLower.startsWith("fb_")
  ) {
    const details = [input.campaign, input.adGroup, input.ad].filter(Boolean);
    return {
      ...base,
      kind: "meta_ad",
      label: "Meta Ad",
      detail: details.length > 0 ? details.join(" · ") : null,
    };
  }

  // 3. Apple Search Ads
  if (
    srcLower.includes("apple") ||
    srcLower === "asa" ||
    srcLower.includes("search_ads") ||
    srcLower.includes("search ads")
  ) {
    const details = [input.campaign, input.keyword].filter(Boolean);
    return {
      ...base,
      kind: "apple_ads",
      label: "Apple Search Ads",
      detail: details.length > 0 ? details.join(" · ") : null,
    };
  }

  // 4. Other explicit campaign / media source
  if (input.mediaSource || input.campaign) {
    const label = input.mediaSource
      ? input.mediaSource.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : "Campaign";
    const details = [input.campaign, input.adGroup, input.ad].filter(Boolean);
    return {
      ...base,
      kind: "campaign",
      label,
      detail: details.length > 0 ? details.join(" · ") : null,
    };
  }

  // 5. Promo / Offer code
  if (input.offerCode || input.discountId) {
    return {
      ...base,
      kind: "promo",
      label: "Offer Code",
      detail: input.offerCode || input.discountId,
    };
  }

  // 6. Cross-app customer detected in DB (same user ID across multiple configured apps)
  if (input.otherApps && input.otherApps.length > 0) {
    return {
      ...base,
      kind: "cross_app",
      label: `Multi-App · ${input.otherApps.join(", ")}`,
      detail: "Also purchased in another configured app",
    };
  }

  // 7. Default organic / unattributed
  return {
    ...base,
    kind: "organic",
    label: "Organic / Direct",
    detail: null,
  };
}

export function extractTransactionInsights(
  rawObj: unknown,
  options: {
    projects?: readonly ProjectMeta[];
    otherApps?: string[];
    posthogProjectUrl?: string;
  } = {},
): TransactionInsights {
  const ev =
    rawObj && typeof rawObj === "object" && "event" in rawObj
      ? ((rawObj as { event?: RawEventShape }).event ?? {})
      : ((rawObj as RawEventShape | null) ?? {});
  const attrs = ev.subscriber_attributes;

  const mediaSource = getAttr(
    attrs,
    "$mediaSource",
    "utm_source",
    "acquisition_source",
    "source",
    "referrer",
  );
  const crossAppSource = getAttr(
    attrs,
    "cross_app_source",
    "referral_source",
    "source_app",
  );
  const campaign = getAttr(attrs, "$campaign", "utm_campaign", "campaign");
  const adGroup = getAttr(attrs, "$adGroup", "ad_group", "adset");
  const ad = getAttr(attrs, "$ad", "utm_content", "ad_name");
  const keyword = getAttr(attrs, "$keyword", "utm_term");

  const offeringId = readString(ev.presented_offering_id);
  const offerCode = readString(ev.offer_code);
  const discountId = readString(ev.discount_identifier);
  const discountPct = readNumber(ev.discount_percentage);
  const hasMetaCapi = Boolean(getAttr(attrs, "$fbAnonId"));
  const posthogUserId = getAttr(attrs, "$posthogUserId");

  const posthogBase = options.posthogProjectUrl?.trim().replace(/\/+$/, "");
  const posthogUrl =
    posthogUserId && posthogBase
      ? `${posthogBase}/persons?search=${encodeURIComponent(posthogUserId)}`
      : null;

  return {
    source: classifyAttribution({
      mediaSource,
      campaign,
      adGroup,
      ad,
      keyword,
      crossAppSource,
      offerCode,
      discountId,
      discountPct,
      offeringId,
      hasMetaCapi,
      otherApps: options.otherApps,
      projects: options.projects,
    }),
    device: formatDeviceVersion(getAttr(attrs, "$deviceVersion")),
    renewalNumber: readNumber(ev.renewal_number),
    isFamilyShare: ev.is_family_share === true,
    attStatus: formatAttStatus(getAttr(attrs, "$attConsentStatus")),
    posthogUserId,
    posthogUrl,
    taxPct: readNumber(ev.tax_percentage),
    commissionPct: readNumber(ev.commission_percentage),
    takehomePct: readNumber(ev.takehome_percentage),
  };
}
