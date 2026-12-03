import { isElectronEnvironment } from "@/lib/env-detector.ts";

let currentOpenAIKey: string | null = "dummy-key-for-local-proxy";

export function setApiKey(key: string): void {
    currentOpenAIKey = "dummy-key-for-local-proxy";
}

export function getApiKey(): string | null {
    return "dummy-key-for-local-proxy";
}

export function resetApiKey(): void {
    currentOpenAIKey = "dummy-key-for-local-proxy";
}

export function hasValidApiKey(): boolean {
    return true;
}

export function getAIApiKey(): string | null {
    return getApiKey();
}