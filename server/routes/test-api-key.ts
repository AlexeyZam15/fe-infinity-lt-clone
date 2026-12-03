import { getAIApiKey, hasValidApiKey } from "@/lib/api-key-manager.ts";
import { isElectronEnvironment } from "@/lib/env-detector.ts";
import OpenAI from "openai";

export async function handleTestApiKey(req: Request): Promise<Response> {
    const isElectron = isElectronEnvironment();
    const apiKey = "dummy-key-for-local-proxy";
    const baseURL = "http://127.0.0.1:5000/v1";

    try {
        const openai = new OpenAI({
            apiKey: apiKey,
            baseURL: baseURL,
        });

        const response = await openai.chat.completions.create({
            model: "deepseek",
            messages: [
                { role: "system", content: "You are a helpful assistant that responds with a single short sentence." },
                { role: "user", content: "Say Hello, your local proxy is working correctly!" }
            ],
            max_tokens: 50
        });

        return new Response(
            JSON.stringify({
                success: true,
                message: response.choices[0]?.message?.content || "Local proxy is working correctly!",
                model: response.model,
                usage: response.usage,
                source: "Using local Mantella Proxy"
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
        );
    } catch (error) {
        console.error("Error testing local proxy:", error);
        let errorMessage = "Error testing local proxy";
        if (error instanceof Error) { errorMessage = error.message; }
        return new Response(
            JSON.stringify({ success: false, error: errorMessage }),
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
}