import type { PageServerLoad } from './$types';

// Share the render time with the client so snapshot expiry is consistent during hydration.
export const load: PageServerLoad = () => ({ now: Date.now() });
