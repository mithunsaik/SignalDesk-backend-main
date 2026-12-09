const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { parseGoogleNewsRss } = require("../src/services/newsProvider.service");

describe("newsProvider.service", () => {
  it("parses Google News RSS XML into clean FeedItem payloads", () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title>Reliance Industries posts steady Q3 numbers - Economic Times</title>
            <link>https://economictimes.indiatimes.com/sample</link>
            <pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate>
            <description><![CDATA[<a href="https://example.com">Reliance Industries</a> reported steady growth.]]></description>
            <source url="https://economictimes.indiatimes.com">Economic Times</source>
          </item>
        </channel>
      </rss>`;

    const items = parseGoogleNewsRss(sampleXml, "reliance", 5);
    assert.equal(items.length, 1);
    assert.equal(items[0].companySymbol, "RELIANCE");
    assert.equal(items[0].title, "Reliance Industries posts steady Q3 numbers");
    assert.equal(items[0].sourceName, "Economic Times");
    assert.equal(items[0].content, "Reliance Industries reported steady growth.");
  });
});
