import { useState, useEffect } from "react";
import apiCall from "@/lib/api-call";
import { ChapterGenerationProgress } from "@/components/ui/chapter-generator-loader";

export type GenerationProgressState = {
    isLoading: boolean;
    progress: ChapterGenerationProgress;
    error: string | null;
};

/**
 * Custom hook to poll and track chapter generation progress
 */
export default function useGenerationProgress(
    gameNid: string | undefined,
    isGenerating: boolean
): GenerationProgressState {
    const [state, setState] = useState<GenerationProgressState>({
        isLoading: false,
        progress: {
            isGenerating: false,
            currentStep: 0,
            message: "",
        },
        error: null,
    });

    useEffect(() => {
        if (!gameNid || !isGenerating) {
            setState((prev) => ({
                ...prev,
                progress: {
                    isGenerating: false,
                    currentStep: 0,
                    message: "",
                },
            }));
            return;
        }

        // Новый запуск — сбрасываем прошлую ошибку
        setState((prev) => ({ ...prev, isLoading: true, error: null }));

        const pollId = setInterval(async () => {
            try {
                const response = await apiCall<{
                    success: boolean;
                    progress?: {
                        step: number;
                        message: string;
                        error?: boolean;
                    } | null;
                    error?: string;
                }>(`generation-progress?gameNid=${encodeURIComponent(gameNid)}`);

                if (response.success && response.progress) {
                    if (response.progress.error) {
                        setState({
                            isLoading: false,
                            progress: {
                                isGenerating: false,
                                currentStep: response.progress.step,
                                message: response.progress.message,
                            },
                            error: response.progress.message,
                        });
                    } else {
                        setState({
                            isLoading: false,
                            progress: {
                                isGenerating: true,
                                currentStep: response.progress.step,
                                message: response.progress.message,
                            },
                            error: null,
                        });
                    }
                } else if (response.error) {
                    setState({
                        isLoading: false,
                        progress: {
                            isGenerating: false,
                            currentStep: 0,
                            message: "",
                        },
                        error: response.error,
                    });
                } else {
                    // Прогресса нет — генерация завершена или ещё не началась.
                    // Не сбрасываем currentStep в 0, чтобы лоадер не мигал.
                    setState((prev) => ({
                        ...prev,
                        isLoading: false,
                        progress: {
                            ...prev.progress,
                            isGenerating: false,
                        },
                        error: null,
                    }));
                }
            } catch (error) {
                console.error("Error fetching generation progress:", error);
                setState((prev) => ({
                    ...prev,
                    isLoading: false,
                    error: error instanceof Error ? error.message : "Unknown error",
                }));
            }
        }, 1000);

        return () => clearInterval(pollId);
    }, [gameNid, isGenerating]);

    return state;
}

/**
 * Custom hook to poll and track game creation progress
 */
export function useGameCreationProgress(
    gameNid: string | undefined,
    isGenerating: boolean
): GenerationProgressState {
    const [state, setState] = useState<GenerationProgressState>({
        isLoading: false,
        progress: {
            isGenerating: false,
            currentStep: 0,
            message: "",
        },
        error: null,
    });

    useEffect(() => {
        if (!gameNid || !isGenerating) {
            setState((prev) => ({
                ...prev,
                progress: {
                    isGenerating: false,
                    currentStep: 0,
                    message: "",
                },
            }));
            return;
        }

        setState((prev) => ({ ...prev, isLoading: true, error: null }));

        const pollId = setInterval(async () => {
            try {
                const response = await apiCall<{
                    success: boolean;
                    progress?: {
                        step: number;
                        message: string;
                        error?: boolean;
                    } | null;
                    error?: string;
                }>(`game-creation-progress?gameNid=${encodeURIComponent(gameNid)}`);

                if (response.success && response.progress) {
                    if (response.progress.error) {
                        setState({
                            isLoading: false,
                            progress: {
                                isGenerating: false,
                                currentStep: response.progress.step,
                                message: response.progress.message,
                            },
                            error: response.progress.message,
                        });
                    } else {
                        setState({
                            isLoading: false,
                            progress: {
                                isGenerating: true,
                                currentStep: response.progress.step,
                                message: response.progress.message,
                            },
                            error: null,
                        });
                    }
                } else if (response.error) {
                    setState({
                        isLoading: false,
                        progress: {
                            isGenerating: false,
                            currentStep: 0,
                            message: "",
                        },
                        error: response.error,
                    });
                } else {
                    setState((prev) => ({
                        ...prev,
                        isLoading: false,
                        progress: {
                            ...prev.progress,
                            isGenerating: false,
                        },
                        error: null,
                    }));
                }
            } catch (error) {
                console.error("Error fetching game creation progress:", error);
                setState((prev) => ({
                    ...prev,
                    isLoading: false,
                    error: error instanceof Error ? error.message : "Unknown error",
                }));
            }
        }, 1000);

        return () => clearInterval(pollId);
    }, [gameNid, isGenerating]);

    return state;
}