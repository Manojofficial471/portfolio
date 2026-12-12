'use client';

import { stage } from '@/lib/stage';

/** Slides the phone in the hero between a finished app and its widgets. */
export default function Apart() {
  return (
    <label className="apart" htmlFor="apart">
      <span>Whole</span>
      <input id="apart" type="range" min="0" max="1" step="0.01" defaultValue="1" aria-label="Pull the app apart into its pieces" onChange={(e) => (stage.apart = +e.target.value)} />
      <span>In pieces</span>
    </label>
  );
}
