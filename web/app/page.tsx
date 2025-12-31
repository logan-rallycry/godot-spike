"use client";

import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

// Generate a device ID for guest sessions
function getDeviceId(): string {
  if (typeof window === "undefined") return "";

  let deviceId = localStorage.getItem("snake_device_id");
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem("snake_device_id", deviceId);
  }
  return deviceId;
}

export default function Home() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  // If already authenticated, redirect to game
  useEffect(() => {
    if (session) {
      router.push("/game");
    }
  }, [session, router]);

  const handleGuestPlay = async () => {
    setIsLoading(true);
    const deviceId = getDeviceId();
    await signIn("guest", {
      deviceId,
      callbackUrl: "/game",
    });
  };

  const handleDiscordLogin = async () => {
    setIsLoading(true);
    await signIn("discord", { callbackUrl: "/game" });
  };

  if (status === "loading") {
    return (
      <main className="min-h-screen snake-bg grid-overlay flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-snake-accent/30 border-t-snake-accent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-snake-accent/70 font-body">Loading...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen snake-bg grid-overlay flex flex-col items-center justify-center p-8">
      {/* Logo/Title */}
      <div className="text-center mb-12 animate-float">
        <h1 className="font-display text-6xl md:text-8xl font-bold text-glow text-snake-accent mb-4 tracking-wider">
          SPIKE-GODOT
        </h1>
        <p className="text-xl md:text-2xl text-gray-400 font-body tracking-wide">
          Multiplayer Snake Arena
        </p>
      </div>

      {/* Snake decoration */}
      <div className="relative w-64 h-32 mb-12">
        <svg viewBox="0 0 200 80" className="w-full h-full">
          {/* Snake body */}
          <path
            d="M10,40 Q30,20 50,40 T90,40 T130,40 T170,40 Q190,40 190,50"
            fill="none"
            stroke="url(#snakeGradient)"
            strokeWidth="12"
            strokeLinecap="round"
            className="animate-pulse"
          />
          {/* Snake head */}
          <circle cx="190" cy="50" r="10" fill="#4ade80" />
          <circle cx="193" cy="47" r="3" fill="#1a2f1d" />

          <defs>
            <linearGradient
              id="snakeGradient"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#166534" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#4ade80" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Auth buttons */}
      <div className="flex flex-col gap-4 w-full max-w-sm">
        <button
          onClick={handleGuestPlay}
          disabled={isLoading}
          className="btn-glow px-8 py-4 rounded-lg font-display text-lg tracking-wide text-snake-accent disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <div className="w-5 h-5 border-2 border-snake-accent/30 border-t-snake-accent rounded-full animate-spin" />
              Connecting...
            </span>
          ) : (
            "PLAY AS GUEST"
          )}
        </button>

        <div className="relative flex items-center gap-4 my-2">
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-snake-accent/30 to-transparent" />
          <span className="text-gray-500 text-sm font-body">or</span>
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-snake-accent/30 to-transparent" />
        </div>

        <button
          onClick={handleDiscordLogin}
          disabled={isLoading}
          className="btn-glow px-8 py-4 rounded-lg font-display text-lg tracking-wide text-white disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
          style={{
            background: "linear-gradient(135deg, #5865F2 0%, #4752c4 100%)",
          }}
        >
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
          </svg>
          LOGIN WITH DISCORD
        </button>
      </div>

      {/* Features */}
      <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl">
        <div className="text-center p-6">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-snake-accent/10 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-snake-accent"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
          </div>
          <h3 className="font-display text-lg text-snake-accent mb-2">
            MULTIPLAYER
          </h3>
          <p className="text-gray-500 text-sm">
            Battle players from around the world in real-time
          </p>
        </div>

        <div className="text-center p-6">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-snake-accent/10 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-snake-accent"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <h3 className="font-display text-lg text-snake-accent mb-2">BOOST</h3>
          <p className="text-gray-500 text-sm">
            Speed up to outmaneuver opponents
          </p>
        </div>

        <div className="text-center p-6">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-snake-accent/10 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-snake-accent"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
          </div>
          <h3 className="font-display text-lg text-snake-accent mb-2">GROW</h3>
          <p className="text-gray-500 text-sm">
            Eat food and fallen snakes to become massive
          </p>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-16 text-center text-gray-600 text-sm">
        <p>Built with Godot 4 + Next.js</p>
      </footer>
    </main>
  );
}
