// Supabase Edge Function: analyze-incident
// Performs server-side Groq Qwen Vision analysis on uploaded incident evidence.
// Kept isolated from client browsers so GROQ_API_KEY and SUPABASE_SERVICE_ROLE_KEY remain secret.

// @ts-expect-error Deno global in Supabase Edge Runtime
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = `You are a cautious civic road-infrastructure vision analyst for ROADWATCH.
Analyze the submitted road image strictly using visible photographic evidence.
Rules:
1. Never assume the photo contains road damage. If blurry, dark, obstructed, or non-road, return damage_type "UNVERIFIABLE" and needs_human_review true.
2. Never fabricate observations or claim physical depth measurements or engineering compliance from a photo alone.
3. Always return strict JSON matching the requested schema.`;

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  // @ts-expect-error Deno env
  const groqApiKey = Deno.env.get("GROQ_API_KEY");
  // @ts-expect-error Deno env
  const model = Deno.env.get("GROQ_VISION_MODEL");

  if (!groqApiKey || !model) {
    return new Response(
      JSON.stringify({
        error: "GROQ_API_KEY or GROQ_VISION_MODEL is not configured on Edge Function.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await req.json();
    const { imageDataUrl, prompt } = body as { imageDataUrl?: string; prompt?: string };

    if (!imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
      return new Response(JSON.stringify({ error: "Valid imageDataUrl is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const res = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: prompt ?? "Analyze road damage and output strict JSON." },
              { type: "image_url", image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
    });

    const data = await res.json();
    return new Response(JSON.stringify({ model, data }), {
      status: res.ok ? 200 : res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Edge execution error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
