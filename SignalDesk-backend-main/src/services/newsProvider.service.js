const FeedItem = require("../models/FeedItem");
const Company = require("../models/Company");
const { analyzeFeedItem } = require("./manipulationGuard.service");

const GOOGLE_NEWS_RSS_BASE = "https://news.google.com/rss/search";

function decodeXmlEntities(text = "") {
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripHtmlTags(text = "") {
  return String(text)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]).trim() : "";
}

/**
 * Parse Google News RSS XML into normalized news items.
 */
function parseGoogleNewsRss(xml, symbol, limit = 5) {
  const items = [];
  const itemMatches = String(xml || "").match(/<item>[\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches.slice(0, limit)) {
    const rawTitle = extractTag(block, "title");
    const link = extractTag(block, "link");
    const pubDate = extractTag(block, "pubDate");
    const sourceName = stripHtmlTags(extractTag(block, "source")) || "Google News India";
    const description = stripHtmlTags(extractTag(block, "description"));

    if (!rawTitle) continue;

    // Google News titles often end with " - SourceName"
    const suffix = ` - ${sourceName}`;
    const title = rawTitle.endsWith(suffix)
      ? rawTitle.slice(0, -suffix.length).trim()
      : rawTitle;

    items.push({
      companySymbol: String(symbol).trim().toUpperCase(),
      title,
      content: description || title,
      sourceName,
      sourceUrl: link || undefined,
      sourceType: "news",
      publishedAt: pubDate && !Number.isNaN(new Date(pubDate).getTime()) ? new Date(pubDate) : new Date(),
      isVerifiedSource: false, // Screened by manipulationGuard based on source reputation & content
      isJudgeInjected: false,
    });
  }

  return items;
}

function createNewsProvider({
  fetchImpl = global.fetch,
  FeedItemModel = FeedItem,
  CompanyModel = Company,
} = {}) {
  /**
   * Fetch recent India/NSE news via Google News RSS, screen with manipulationGuard,
   * and persist deduplicated items into FeedItem.
   */
  async function syncLiveNews(symbol, { limit = 5 } = {}) {
    const upperSymbol = String(symbol || "").trim().toUpperCase();
    if (!upperSymbol) return [];

    try {
      const company = await CompanyModel.findOne({ symbol: upperSymbol }).lean().catch(() => null);
      const queryTerm = company?.name
        ? `"${company.name}" OR ${upperSymbol} NSE`
        : `${upperSymbol} NSE stock`;

      const url = `${GOOGLE_NEWS_RSS_BASE}?q=${encodeURIComponent(
        `${queryTerm} when:7d`
      )}&hl=en-IN&gl=IN&ceid=IN:en`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);

      let xml;
      try {
        const res = await fetchImpl(url, {
          headers: { "User-Agent": "SignalDesk/1.0" },
          signal: controller.signal,
        });
        if (!res.ok) {
          return [];
        }
        xml = await res.text();
      } finally {
        clearTimeout(timer);
      }

      const parsedItems = parseGoogleNewsRss(xml, upperSymbol, limit);
      const saved = [];

      for (const item of parsedItems) {
        const existing = await FeedItemModel.findOne({
          companySymbol: upperSymbol,
          title: item.title,
        }).lean();

        if (existing) {
          saved.push(existing);
          continue;
        }

        const manipulationAnalysis = analyzeFeedItem(item);
        const created = await FeedItemModel.create({
          ...item,
          manipulationAnalysis,
        });
        saved.push(created.toObject ? created.toObject() : created);
      }

      return saved;
    } catch (_err) {
      // Fail gracefully so offline runs still succeed using stored FeedItems + MarketData
      return [];
    }
  }

  return {
    syncLiveNews,
  };
}

const defaultNewsProvider = createNewsProvider();

module.exports = {
  parseGoogleNewsRss,
  createNewsProvider,
  ...defaultNewsProvider,
};
