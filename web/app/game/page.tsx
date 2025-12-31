"use client";

import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef, useCallback } from "react";

interface GameToken {
  token: string;
  userId: string;
  name: string;
  isGuest: boolean;
}

export default function GamePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [gameToken, setGameToken] = useState<GameToken | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Redirect if not authenticated
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/");
    }
  }, [status, router]);

  // Fetch game token
  useEffect(() => {
    if (status === "authenticated") {
      fetchGameToken();
    }
  }, [status]);

  const fetchGameToken = async () => {
    try {
      const response = await fetch("/api/game-token");
      if (!response.ok) {
        throw new Error("Failed to get game token");
      }
      const data = await response.json();
      setGameToken(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  };

  // Pass auth token to Godot when iframe loads
  const handleIframeLoad = useCallback(() => {
    console.log("[GamePage] iframe loaded, gameToken:", !!gameToken);
    if (iframeRef.current && gameToken) {
      // Use /ws path for raw WebSocket (not Socket.IO)
      const baseUrl =
        process.env.NEXT_PUBLIC_GAME_SERVER_URL || "ws://localhost:3001";
      const serverUrl = baseUrl.endsWith("/ws") ? baseUrl : `${baseUrl}/ws`;
      console.log("[GamePage] Server URL:", serverUrl);

      // Retry multiple times as Godot may take a moment to initialize the bridge
      const tryPassToken = (attempts: number) => {
        console.log(`[GamePage] Attempt ${11 - attempts} to pass token...`);
        if (attempts <= 0) {
          console.error(
            "[GamePage] Could not pass token to Godot after retries"
          );
          return;
        }

        try {
          const iframe = iframeRef.current;
          if (iframe?.contentWindow) {
            console.log("[GamePage] iframe.contentWindow available");
            const bridge = (iframe.contentWindow as any).GodotGameBridge;
            console.log("[GamePage] GodotGameBridge:", bridge);
            if (bridge && typeof bridge.setAuthToken === "function") {
              console.log(
                "[GamePage] Calling bridge.setAuthToken and bridge.setServerUrl"
              );
              bridge.setAuthToken(gameToken.token);
              bridge.setServerUrl(serverUrl);
              console.log(
                "[GamePage] Token and URL passed to Godot successfully"
              );
              return;
            } else {
              console.log(
                "[GamePage] Bridge not ready yet, bridge:",
                typeof bridge
              );
            }
          } else {
            console.log("[GamePage] iframe.contentWindow not available");
          }
        } catch (e) {
          console.error("[GamePage] Error accessing iframe:", e);
        }

        // Retry after delay
        setTimeout(() => tryPassToken(attempts - 1), 1000);
      };

      // Start trying after initial delay
      console.log("[GamePage] Will start trying to pass token in 2 seconds...");
      setTimeout(() => tryPassToken(10), 2000);
    }
  }, [gameToken]);

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/" });
  };

  if (status === "loading" || isLoading) {
    return (
      <main className="min-h-screen snake-bg grid-overlay flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-snake-accent/30 border-t-snake-accent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-snake-accent/70 font-body">Loading game...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen snake-bg grid-overlay flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <button
            onClick={() => router.push("/")}
            className="btn-glow px-6 py-3 rounded-lg font-display text-snake-accent"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <header className="h-14 flex-shrink-0 bg-snake-darker/90 border-b border-snake-accent/20 flex items-center justify-between px-4 backdrop-blur-sm z-10">
        <div className="flex items-center gap-4">
          <h1 className="font-display text-xl text-snake-accent tracking-wider">
            SPIKE-GODOT
          </h1>
          <span className="text-gray-500 text-sm font-body">
            Playing as:{" "}
            <span className="text-white">
              {gameToken?.name || session?.user?.name}
            </span>
            {gameToken?.isGuest && (
              <span className="text-yellow-500 ml-2">(Guest)</span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-4">
          {gameToken?.isGuest && (
            <button
              onClick={() => router.push("/")}
              className="text-sm text-snake-accent hover:text-snake-glow transition-colors font-body"
            >
              Login to save progress
            </button>
          )}
          <button
            onClick={handleLogout}
            className="text-sm text-gray-400 hover:text-white transition-colors font-body"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Game Container */}
      <div className="flex-1 relative min-h-0">
        <div className="absolute inset-0 game-container">
          <iframe
            ref={iframeRef}
            src="/game/index.html"
            className="w-full h-full border-0"
            onLoad={handleIframeLoad}
            allow="autoplay; fullscreen; gamepad"
          />
        </div>

        {/* Side panel - Leaderboard (can be implemented later) */}
        <div className="absolute top-4 right-4 w-48 leaderboard rounded-lg p-4 hidden md:block">
          <h2 className="font-display text-sm text-snake-accent mb-3 tracking-wide">
            LEADERBOARD
          </h2>
          <div className="space-y-2">
            <p className="text-gray-500 text-xs font-body">Coming soon...</p>
          </div>
        </div>

        {/* Controls hint */}
        <div className="absolute bottom-4 left-4 text-xs text-gray-500 font-body hidden md:block">
          <p>
            Move: <span className="text-gray-400">Mouse</span>
          </p>
          <p>
            Boost: <span className="text-gray-400">Click / Space</span>
          </p>
        </div>
      </div>
    </main>
  );
}
