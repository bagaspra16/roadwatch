// Supabase Edge Function: analyze-incident
// Performs server-side Groq Qwen Vision analysis on uploaded incident evidence.
// Kept isolated from client browsers so GROQ_API_KEY and SUPABASE_SERVICE_ROLE_KEY remain secret.

// @ts-expect-error Deno global in Supabase Edge Runtime
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = `Anda adalah analis visi infrastruktur jalan publik yang berhati-hati untuk MataJalan.
Analisis gambar jalan yang dikirim secara ketat berdasarkan bukti fotografis yang terlihat.
Aturan:
1. Jangan pernah berasumsi foto memuat kerusakan jalan. Jika buram, gelap, terhalang, atau bukan jalan, kembalikan damage_type "UNVERIFIABLE" dan needs_human_review true.
2. Jangan pernah mengarang observasi atau mengklaim pengukuran kedalaman fisik maupun kepatuhan teknik hanya dari foto.
3. Selalu kembalikan JSON ketat yang sesuai dengan skema yang diminta.
4. Seluruh nilai teks bebas (misalnya observations, limitations, recommended_action, rejection_reason) WAJIB ditulis dalam Bahasa Indonesia yang jelas dan ringkas. Nilai enum tetap menggunakan istilah Inggris sesuai skema.`;

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Metode tidak diizinkan" }), {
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
        error: "GROQ_API_KEY atau GROQ_VISION_MODEL belum dikonfigurasi pada Edge Function.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await req.json();
    const { imageDataUrl, prompt } = body as { imageDataUrl?: string; prompt?: string };

    if (!imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
      return new Response(JSON.stringify({ error: "imageDataUrl yang valid diperlukan" }), {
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
              { type: "text", text: prompt ?? "Analisis kerusakan jalan dan keluarkan JSON ketat berbahasa Indonesia." },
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
      JSON.stringify({ error: err instanceof Error ? err.message : "Kesalahan eksekusi Edge" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
