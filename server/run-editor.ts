import {
    getLtMakerPath,
    getPathWithinLtMaker,
} from "./file-io/get-path-within-lt-maker.ts";
import { isElectronEnvironment } from "./lib/env-detector.ts";
import { sendEditorToElectron, gameRunner } from "./lib/game-runner.ts";
import { join } from "node:path";

export default async function runEditor(
    projectNameEndingInDotLtProj?: string
): Promise<void> {
    let normalizedProjectPath: string | undefined;

    if (projectNameEndingInDotLtProj) {
        // Ensure forward slashes for Wine compatibility
        normalizedProjectPath = projectNameEndingInDotLtProj.replace(/\\/g, "/");

        // If the project name doesn't end with .ltproj, add it
        if (!normalizedProjectPath.endsWith(".ltproj")) {
            normalizedProjectPath += ".ltproj";
        }

        // Verify project directory exists before trying to run the editor
        try {
            const projectDir = getPathWithinLtMaker(normalizedProjectPath);
            await Deno.stat(projectDir);
            console.log(`Found project directory at ${projectDir}`);
        } catch (err) {
            console.error(
                `Project directory not found for ${normalizedProjectPath}. Editor cannot open this project.`,
                err
            );
            throw new Error(
                `Editor cannot open project: directory not found for ${normalizedProjectPath}`
            );
        }
    }

    // In Electron environment, use sendEditorToElectron to communicate with the main process
    if (isElectronEnvironment()) {
        console.log(`Running editor in Electron environment${normalizedProjectPath ? `: ${normalizedProjectPath}` : ''}`);

        // Use the dedicated editor function that sends to the /run-editor endpoint
        const result = await sendEditorToElectron(normalizedProjectPath);

        if (!result.success) {
            throw new Error(`Failed to run editor: ${result.error || 'Unknown error'}`);
        }
        return;
    }

    // Outside of Electron, use direct approach
    const originalDir = Deno.cwd();
    try {
        const ltMakerPath = getLtMakerPath();
        Deno.chdir(ltMakerPath);

        // Determine the appropriate Python command and args based on platform
        let pythonCommand: string;
        let pythonArgs: string[];

        // Choose which Python script to run based on whether a project was specified
        const pythonScript = normalizedProjectPath
            ? "run_editor_for_project.py"
            : "run_editor.py";

        if (Deno.build.os === "windows") {
            // Windows - use embedded Python with our wrapper script
            // FIX: Updated path to match actual project structure (matches run-game.ts)
            // Old broken path was: ..\electron\bin\python\python_embed\python.exe
            // Correct path is: ..\electron\python_embed\python.exe
            pythonCommand = "..\\electron\\python_embed\\python.exe";

            // Optional safety check: verify file exists before spawning
            try {
                await Deno.stat(pythonCommand);
            } catch (_statErr) {
                // Fallback attempt: maybe it IS in bin/python? Check both common variants dynamically
                const altPaths = [
                    "..\\electron\\python_embed\\python.exe",
                    "..\\electron\\bin\\python\\python_embed\\python.exe"
                ];

                let foundPath = "";
                for (const p of altPaths) {
                    try {
                        await Deno.stat(p);
                        foundPath = p;
                        break;
                    } catch (_) {
                        continue;
                    }
                }

                if (!foundPath) {
                    throw new Error(
                        `Critical Error: Could not find Python executable in expected locations.\nChecked:\n${altPaths.join('\n')}\nPlease ensure electron dependencies are installed correctly.`
                    );
                }

                pythonCommand = foundPath;
            }

            pythonArgs = ["run_editor_with_embedded_python.py", pythonScript];
            if (normalizedProjectPath) {
                pythonArgs.push(normalizedProjectPath);
            }
        } else {
            // macOS/Linux - use local Python in dev environments
            console.log("Using local Python for development");
            pythonCommand = "python";
            pythonArgs = [pythonScript];
            if (normalizedProjectPath) {
                pythonArgs.push(normalizedProjectPath);
            }
        }

        console.log(
            `Running editor with command: ${pythonCommand} ${pythonArgs.join(" ")}`
        );

        const runCommand = new Deno.Command(pythonCommand, {
            args: pythonArgs,
            stdout: "inherit",
            stderr: "inherit",
        });

        // 🔧 FIX: Fire-and-forget pattern
        // Spawn the editor process without waiting for it to complete.
        // The editor runs in a separate window, so we return immediately to the client.
        // Previously: `await runCommand.output();` would block until the editor was closed,
        // causing the UI to show "Loading..." indefinitely.
        const child = runCommand.spawn();

        // Optional: log process exit asynchronously (doesn't block)
        child.status.then((status) => {
            if (!status.success) {
                console.warn(
                    `[run-editor] Process exited with code ${status.code} (signal: ${status.signal})`
                );
            } else {
                console.log(`[run-editor] Process exited successfully`);
            }
        }).catch((err) => {
            console.error(`[run-editor] Process error:`, err);
        });

        // Return immediately - editor is now running in its own window
    } finally {
        Deno.chdir(originalDir);
    }
}

if (import.meta.main) {
    // Example usage with optional project name
    const args = Deno.args;
    const projectName = args[0] || undefined;
    await runEditor(projectName);
}