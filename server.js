import express from "express";
import cors from "cors";

const app = express();
const port = Number(process.env.PORT || 10000);
app.disable("x-powered-by");
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map(v => v.trim()) : false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static("."));

const buckets = new Map();
function rateLimit(max = 10, windowMs = 15 * 60 * 1000) {
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    buckets.set(key, bucket);
    if (bucket.count > max) return res.status(429).json({ error: "Too many translation requests. Please wait and try again." });
    next();
  };
}

app.get("/", (_req, res) => res.sendFile("index.html", { root: process.cwd() }));
app.get("/health", (_req, res) => res.json({ ok: true, service: "AI Dashboard Platform" }));

app.post("/api/translate", rateLimit(10), async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang.trim().slice(0, 80) : "English";
  if (!text) return res.status(400).json({ error: "Enter text to translate." });
  if (text.length > 12000) return res.status(413).json({ error: "Text must be under 12,000 characters." });
  if (!targetLang) return res.status(400).json({ error: "Enter a target language." });
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "AI translation is not configured. Add OPENAI_API_KEY in Render Environment." });

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        max_output_tokens: 1800,
        instructions: "Translate the supplied text into the requested language. Preserve meaning, tone, names, numbers, and formatting. Return only the translation.",
        input: "Target language: " + targetLang + "\n\nText:\n" + text
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return res.status(502).json({ error: data.error?.message || "Translation provider request failed." });
    const translation = (data.output || []).flatMap(item => item.content || [])
      .filter(item => item.type === "output_text").map(item => item.text).join("\n").trim();
    return res.json({ original: text, translation });
  } catch (error) {
    console.error("Translation failed:", error.message);
    return res.status(502).json({ error: "Unable to reach the translation provider." });
  }
});

app.listen(port, "0.0.0.0", () => console.log("AI Dashboard Platform listening on " + port));
