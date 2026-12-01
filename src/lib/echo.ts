type LooseValue = ReturnType<typeof JSON.parse>;

import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
declare global {
    interface Window {
        Pusher: LooseValue;
        Echo: LooseValue;
    }
}

(window as LooseValue).Pusher = Pusher;

const reverbKey = import.meta.env.VITE_REVERB_APP_KEY;
const reverbScheme = import.meta.env.VITE_REVERB_SCHEME ||
    (window.location.protocol === 'https:' ? 'https' : 'http');
const forceTLS = reverbScheme === 'https';
const reverbPort = Number(import.meta.env.VITE_REVERB_PORT || (forceTLS ? 443 : 6001));

export const echo = reverbKey ? new Echo({
    broadcaster: 'reverb',
    key: reverbKey,
    wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
    wsPort: reverbPort,
    wssPort: reverbPort,
    forceTLS,
    enabledTransports: forceTLS ? ['wss'] : ['ws'],
}) : null;
