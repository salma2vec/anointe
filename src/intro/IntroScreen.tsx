import { useEffect } from 'react';

/**
 * The wordmark, written by hand: a single monoline script stroke drawn with a
 * dash-offset reveal, then the t-crossbar, then the i-dot — pen order. The
 * heading carries an aria-label so the brand stays readable to machines while
 * the ink stays expressive to people.
 */
function Signature() {
  return (
    <h1 className="signature" aria-label="ANOINTE">
      <svg viewBox="0 0 480 200" role="img" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient
            id="signature-ink"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="110"
            x2="470"
            y2="110"
          >
            <stop offset="0" stopColor="#efe9da" />
            <stop offset="0.55" stopColor="#e7d6bc" />
            <stop offset="1" stopColor="#c9a36a" />
          </linearGradient>
        </defs>
        <path
          className="signature-main"
          pathLength={1}
          d="M 18 168
             C 30 138, 60 74, 92 46
             C 101 38, 109 40, 110 50
             C 112 82, 94 132, 84 158
             C 81 167, 88 171, 95 162
             C 103 150, 109 140, 114 134
             C 118 118, 127 106, 134 104
             C 132 122, 128 144, 126 160
             C 126 165, 129 165, 131 158
             C 137 122, 145 106, 152 104
             C 150 124, 146 146, 144 160
             C 144 165, 147 165, 150 158
             C 154 146, 157 138, 161 133
             C 167 117, 177 104, 188 102
             C 174 106, 164 120, 166 136
             C 168 152, 180 160, 192 153
             C 202 147, 206 130, 200 116
             C 196 106, 190 102, 188 102
             C 194 109, 202 117, 210 121
             C 216 112, 222 105, 228 103
             C 226 123, 222 145, 220 160
             C 220 166, 224 165, 228 157
             C 234 144, 238 133, 243 127
             C 247 112, 255 103, 263 101
             C 261 121, 257 143, 255 160
             C 255 165, 258 165, 261 158
             C 267 121, 275 105, 283 103
             C 281 123, 277 145, 275 160
             C 275 165, 278 165, 281 158
             C 287 144, 293 132, 299 126
             C 307 104, 317 72, 324 52
             C 320 86, 311 134, 309 156
             C 309 164, 313 164, 317 157
             C 323 145, 329 133, 335 127
             C 343 113, 353 104, 361 102
             C 369 100, 373 108, 367 116
             C 359 126, 347 130, 342 124
             C 338 117, 341 107, 349 104
             C 340 112, 335 128, 339 143
             C 342 154, 351 158, 361 154
             C 371 149, 379 141, 387 133
             C 397 123, 411 117, 429 115
             C 443 114, 451 119, 454 125"
        />
        <path className="signature-cross" pathLength={1} d="M 300 92 C 312 86, 332 84, 346 88" />
        <path className="signature-dot" pathLength={1} d="M 232 84 C 234 81, 238 82, 237 86" />
      </svg>
    </h1>
  );
}

export function IntroScreen({ onEnter }: { onEnter: () => void }) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Enter') onEnter();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onEnter]);
  return (
    <main className="intro" aria-label="ANOINTE opening">
      <div className="intro-sequence">
        <p className="intro-kicker">A real-time synesthetic instrument</p>
        <Signature />
        <p className="tagline">Can you paint with all the colors of the wind?</p>
        <button className="enter-button" onClick={onEnter}>
          <span>Enter</span>
          <i aria-hidden="true">↗</i>
        </button>
      </div>
      <p className="intro-note">Sound remains on this device</p>
    </main>
  );
}
