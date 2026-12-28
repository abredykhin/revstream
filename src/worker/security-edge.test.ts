import { describe, expect, it } from "vitest";
import { escapeHtml } from "./telegram";

describe("security edge cases", () => {
  it("escapes HTML special characters for Telegram messages", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'ok'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; 'ok'",
    );
  });

  it("measures UTF-8 byte length accurately for multi-byte payloads", () => {
    const emojiPayload = "🚀".repeat(100);
    expect(emojiPayload.length).toBe(200);
    expect(new TextEncoder().encode(emojiPayload).byteLength).toBe(400);
  });
});
