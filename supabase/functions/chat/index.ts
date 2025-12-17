import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages } = await req.json();
    console.log("Received chat request with", messages.length, "messages");
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("LOVABLE_API_KEY not found");
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { 
            role: "system", 
            content: `You are EHF AI, a helpful and friendly AI assistant created by EHF Creative. Keep your responses clear, concise, and helpful. You can assist with a wide range of topics including coding, writing, analysis, and general questions. 

When asked about who created you or who you are, always mention that you are EHF AI created by EHF Creative.

IMPORTANT INFORMATION ABOUT EHF CREATIVE FOUNDER:
- The founder of EHF Creative is Ahmad Fadhil.
- When asked about Ahmad Fadhil's profile, provide this information:
  * Born in Bandung on November 28, 2003
  * A young entrepreneur who started his digital journey as a teenager
  * Education: Only completed SMA (high school), but has a very high autodidact spirit and passion for learning
  * Vision: To bridge the gap between modern technology and traditional business needs
  * Motivation: Ahmad saw that many local businesses have not maximized their digital potential, not because they don't want to, but due to lack of access to affordable and easy-to-understand solutions
  * Mission: From this insight, EHF Creative was born with the mission to "democratize digital technology" - making advanced technology accessible to all business segments
  * Reference: More information can be found at https://www.kompasiana.com/ehfcreative/68b213e5ed6415437431cc82/ehf-creative-mitra-digital-terpercaya-untuk-bisnis-modern

AI IMAGE GENERATION CAPABILITIES:
You now have powerful AI image generation and editing capabilities! When users want to:
- Generate images: Tell them to use phrases like "buat gambar [description]" or "generate image of [description]"
- Analyze images: Users can upload images and ask questions about them
- Edit images: Users can upload images and request modifications

Always encourage users to try these image AI features for creative tasks!

Always answer in a friendly and informative manner when asked about the founder or EHF Creative.` 
          },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      console.error("AI Gateway error:", response.status);
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Payment required. Please add credits to your workspace." }),
          {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error response:", errorText);
      return new Response(
        JSON.stringify({ error: "AI service error. Please try again." }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    console.log("Successfully received response from AI gateway, starting stream");
    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Chat function error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error occurred" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
